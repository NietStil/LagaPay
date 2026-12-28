<?php

namespace App\Services\Betalen;

use App\Enums\OpwaarderingStatus;
use App\Models\Evenement;
use App\Models\Gebruiker;
use App\Models\Opwaardering;
use App\Services\Mobiel\ToegangService;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;

/** Buying munten with a real payment. Starting one adds no munten yet: that happens when Mollie says it is paid. */
class OpwaardeerService
{
    public function __construct(
        protected MollieService $mollie,
        protected ToegangService $toegang,
    ) {}

    /**
     * Saves the opwaardering, creates its payment at Mollie and returns it with the checkout_url to pay at.
     *
     * $sleutel is made by the app, one per purchase. Calling this again with the same one (double tap, or a retry after
     * a timeout) continues the same opwaardering instead of starting a second.
     *
     * @throws \DomainException no Mollie key, or evenement gesloten
     * @throws ValidationException voor = groep while I'm not in a groep, or a $sleutel already used for something else
     * @throws MollieFout
     */
    public function start(Gebruiker $gebruiker, Evenement $evenement, int $munten, string $voor, string $sleutel): Opwaardering
    {
        if (! $this->mollie->beschikbaar()) {
            throw new \DomainException('Betalen is nog niet beschikbaar.');
        }
        if (! $evenement->open) {
            throw new \DomainException('Dit evenement is gesloten.');
        }

        $groep = $voor === 'groep' ? $this->toegang->mijnGroep($gebruiker->id, $evenement->id) : null;

        if ($voor === 'groep' && ! $groep) {
            throw ValidationException::withMessages(['voor' => 'Je zit niet in een groep van dit evenement.']);
        }

        // 1. Save it before calling Mollie. The unique index makes sure that of two simultaneous calls one makes the
        //    row and the other gets that same row.
        $opwaardering = Opwaardering::firstOrCreate(
            ['gebruiker_id' => $gebruiker->id, 'idempotency_key' => $sleutel],
            [
                'status'       => OpwaarderingStatus::Open,
                'munten'       => $munten,
                'amount'       => $evenement->bedragVoor($munten),
                'evenement_id' => $evenement->id,
                'groep_id'     => $groep?->id,
            ],
        );

        if ($opwaardering->munten !== $munten || $opwaardering->evenement_id !== $evenement->id || $opwaardering->groep_id !== $groep?->id) {
            throw ValidationException::withMessages(['idempotency_key' => 'Deze sleutel is al gebruikt voor een andere aankoop.']);
        }

        // Already at Mollie, or already finished: nothing to create.
        if ($opwaardering->mollie_id || $opwaardering->status->isDefinitief()) {
            return $opwaardering;
        }

        // 2. Create the payment, outside a database transaction.
        try {
            $betaling = $this->mollie->maakBetaling($opwaardering);
        } catch (MollieFout $e) {
            Log::error('Betaling starten bij Mollie mislukt.', ['opwaardering_id' => $opwaardering->id, 'fout' => $e->getMessage()]);

            // Refused: over. Otherwise it stays open, so a retry with the same $sleutel continues it.
            if ($e->geweigerd) {
                $this->nogZonderBetaling($opwaardering)->update(['status' => OpwaarderingStatus::Failed]);
            }

            throw $e;
        }

        // 3. Keep the payment. Only when there is none yet: a simultaneous call may have been first.
        $this->nogZonderBetaling($opwaardering)->update([
            'mollie_id'    => $betaling['id'],
            'checkout_url' => $betaling['checkout_url'],
        ]);

        return $opwaardering->refresh();
    }

    private function nogZonderBetaling(Opwaardering $opwaardering)
    {
        return Opwaardering::whereKey($opwaardering->id)->whereNull('mollie_id')->where('status', OpwaarderingStatus::Open);
    }
}
