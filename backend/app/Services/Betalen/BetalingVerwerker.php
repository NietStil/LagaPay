<?php

namespace App\Services\Betalen;

use App\Enums\OpwaarderingStatus;
use App\Models\Opwaardering;
use App\Services\Mobiel\PortemonneeService;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

/**
 * Brings an opwaardering up to date with its payment at Mollie and, when it is paid, adds the munten: once. Used by the
 * webhook, the scheduled check and the app's status request, and safe to run as often as you like, also at the same time.
 */
class BetalingVerwerker
{
    public function __construct(
        protected MollieService $mollie,
        protected PortemonneeService $portemonnee,
    ) {}

    /**
     * $mollieId may come from anyone (the webhook is public), so nothing about it is trusted: the status, amount and
     * opwaardering all come from Mollie's own answer.
     *
     * @throws MollieFout Mollie unreachable: try again later
     */
    public function verwerk(string $mollieId): void
    {
        // 1. Ask Mollie, before the database transaction: it can take seconds.
        $betaling = $this->mollie->haalBetaling($mollieId);

        if (! $betaling) {
            return;
        }

        $nieuw = OpwaarderingStatus::tryFrom((string) data_get($betaling, 'status'));
        $gevonden = $this->vind($mollieId, $betaling);

        if (! $gevonden) {
            // Not ours, or its evenement was deleted. Only a problem when somebody paid for it.
            if ($nieuw === OpwaarderingStatus::Paid) {
                Log::critical('Betaald, maar er is geen opwaardering voor deze betaling.', ['mollie_id' => $mollieId]);
            }

            return;
        }

        $this->meldTerugbetaling($gevonden, $betaling);

        // A status we do nothing with (authorized).
        if (! $nieuw) {
            return;
        }

        // Loaded here, because in the transaction no normal read may come before the wallet's lock (see vergrendel()).
        $gebruiker = $gevonden->gebruiker;
        $evenement = $gevonden->evenement;
        $groep = $gevonden->groep;

        DB::transaction(function () use ($gevonden, $nieuw, $betaling, $mollieId, $gebruiker, $evenement, $groep) {
            // 2. Lock it and read it again: a second webhook waits here, and then sees what the first one did.
            $opwaardering = Opwaardering::lockForUpdate()->findOrFail($gevonden->id);

            // 3. The same status again is normal (Mollie repeats itself).
            if ($opwaardering->status === $nieuw) {
                return;
            }

            if (! $opwaardering->status->magNaar($nieuw)) {
                Log::log($nieuw === OpwaarderingStatus::Paid ? 'critical' : 'warning', 'Statuswijziging van een betaling genegeerd.', [
                    'opwaardering_id' => $opwaardering->id, 'van' => $opwaardering->status->value, 'naar' => $nieuw->value,
                ]);

                return;
            }

            // Can't happen unless something is very wrong, so don't hand out munten for it.
            if ($nieuw === OpwaarderingStatus::Paid && data_get($betaling, 'amount') != ['currency' => 'EUR', 'value' => $opwaardering->amount]) {
                Log::critical('Betaald bedrag klopt niet, geen munten bijgeschreven.', [
                    'opwaardering_id' => $opwaardering->id, 'verwacht' => $opwaardering->amount, 'betaald' => data_get($betaling, 'amount'),
                ]);

                return;
            }

            $opwaardering->update([
                'status'    => $nieuw,
                'mollie_id' => $mollieId,
                'method'    => data_get($betaling, 'method'),
            ]);

            // 4. Paid: the munten, in the same transaction as the status. Also when the evenement has closed meanwhile.
            if ($nieuw === OpwaarderingStatus::Paid) {
                $this->portemonnee->boek($gebruiker, $evenement, $groep, 'opwaardering', $opwaardering->munten, $opwaardering->id);
                $opwaardering->update(['bijgeschreven_op' => now()]);
            }
        }, attempts: 3);
    }

    /**
     * The opwaardering with its latest status, for the app while it waits. Doesn't wait for the webhook but asks Mollie
     * itself, at most once every 5 seconds. When that fails, the status we have is still the answer.
     */
    public function werkBij(Opwaardering $opwaardering): Opwaardering
    {
        if ($opwaardering->status->isDefinitief() || ! $opwaardering->mollie_id
            || ! Cache::add("opwaardering-nagekeken:{$opwaardering->id}", true, 5)) {
            return $opwaardering;
        }

        rescue(fn () => $this->verwerk($opwaardering->mollie_id), report: fn (\Throwable $e) => ! $e instanceof MollieFout);

        return $opwaardering->refresh();
    }

    /**
     * The opwaardering of this payment. When we crashed between creating the payment and saving its mollie_id, it is
     * found through the metadata we gave Mollie. With the idempotency_key: ids start again after a reseed.
     */
    private function vind(string $mollieId, array $betaling): ?Opwaardering
    {
        return Opwaardering::where('mollie_id', $mollieId)->first()
            ?? Opwaardering::whereNull('mollie_id')
                ->whereNotNull('idempotency_key')
                ->where('id', data_get($betaling, 'metadata.opwaardering_id'))
                ->where('idempotency_key', data_get($betaling, 'metadata.idempotency_key'))
                ->first();
    }

    /** Money that went back (refund, chargeback) leaves the status on paid. The munten aren't taken back: someone has to look. */
    private function meldTerugbetaling(Opwaardering $opwaardering, array $betaling): void
    {
        $terug = (float) data_get($betaling, 'amountRefunded.value') + (float) data_get($betaling, 'amountChargedBack.value');

        if ($terug > 0) {
            Log::critical('Geld van een opwaardering is terugbetaald; de munten staan er nog.', [
                'opwaardering_id' => $opwaardering->id, 'bedrag' => $terug,
            ]);
        }
    }
}
