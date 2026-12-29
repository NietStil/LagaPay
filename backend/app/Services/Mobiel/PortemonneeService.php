<?php

namespace App\Services\Mobiel;

use App\Models\Evenement;
use App\Models\Gebruiker;
use App\Models\Groep;
use App\Models\Munt;
use App\Models\Transactie;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

/**
 * Books munten on a wallet (persoonlijk, or a groep's) together with the matching transactie. Every change of a saldo
 * goes through boek(), which locks the wallet first: two bookings on the same wallet take turns.
 */
class PortemonneeService {
    public function __construct(
        protected Weergave $weergave,
    ) {}

    /**
     * Locks the wallet and returns its munten row; a wallet that doesn't exist yet is made with saldo 0. Others who
     * want this wallet wait until the surrounding database transaction ends, so call it inside one, before any normal
     * read. Check the saldo on the returned row: one read before the lock can be out of date.
     *
     * Locking two wallets? Always the lowest gebruiker id first, so two transfers can't wait for each other.
     */
    public function vergrendel(Gebruiker $gebruiker, Evenement $evenement, ?Groep $groep): Munt {
        $wallet = [
            'gebruiker_id' => $groep ? null : $gebruiker->id,
            'evenement_id' => $evenement->id,
            'groep_id'     => $groep?->id,
        ];

        // Makes the row, or changes nothing when it is already there (hoeveelheid = hoeveelheid). In one statement,
        // so two first bookings at the same time can't both make it.
        Munt::upsert(
            [[...$wallet, 'hoeveelheid' => 0]],
            [$groep ? 'groep_id' : 'gebruiker_id', 'evenement_id'],
            ['hoeveelheid' => DB::raw('munten.hoeveelheid')],
        );

        return Munt::where($wallet)->lockForUpdate()->firstOrFail();
    }

    /**
     * A transactie plus the matching change of the wallet (persoonlijk, or the groep's when $groep is set).
     * $munten is always positive: this is the one place that makes it negative for the types that take munten out
     * (Weergave::NEGATIEVE_TYPES). The transactie and the wallet get the same signed amount.
     */
    public function boek(
        Gebruiker $gebruiker,
        Evenement $evenement,
        ?Groep $groep,
        string $type,
        int $munten,
        ?int $opwaarderingId = null,
        ?int $terugbetalingVan = null,
        ?int $geboektDoor = null,
    ): Transactie {
        $munten = $this->weergave->bedrag($type, $munten);

        return DB::transaction(function () use ($gebruiker, $evenement, $groep, $type, $munten, $opwaarderingId, $terugbetalingVan, $geboektDoor) {
            $wallet = $this->vergrendel($gebruiker, $evenement, $groep);

            $transactie = Transactie::create([
                'gebruiker_id'      => $gebruiker->id,
                'evenement_id'      => $evenement->id,
                'groep_id'          => $groep?->id,
                'opwaardering_id'   => $opwaarderingId,
                'terugbetaling_van' => $terugbetalingVan,
                'geboekt_door'      => $geboektDoor,
                'hoeveelheid'       => $munten,
                'type'              => $type,
            ]);

            $wallet->update([
                'hoeveelheid'        => $wallet->hoeveelheid + $munten,
                'laatste_transactie' => $transactie->id,
            ]);

            $this->controleerSaldo($wallet);

            return $transactie;
        }, attempts: 3);
    }

    /**
     * Compares the saldo with the sum of the wallet's transacties; true when it is right. Call it while the wallet is
     * locked, or in a database transaction where it was just read. A difference means a bug (or a change made straight in the database). It is only logged: the booking itself is right, and
     * refusing it would stop someone who already paid, or a whole bar.
     */
    public function controleerSaldo(Munt $wallet): bool {
        $som = $this->somTransacties($wallet);

        if ($som !== $wallet->hoeveelheid) {
            Log::critical('Saldo klopt niet met de transacties.', [
                'munten_id'    => $wallet->id,
                'gebruiker_id' => $wallet->gebruiker_id,
                'groep_id'     => $wallet->groep_id,
                'evenement_id' => $wallet->evenement_id,
                'saldo'        => $wallet->hoeveelheid,
                'som'          => $som,
                'transactie'   => $wallet->laatste_transactie,
            ]);
        }

        return $som === $wallet->hoeveelheid;
    }

    /** What the saldo of this wallet should be: all its transacties added up (uitgaven are negative). */
    public function somTransacties(Munt $wallet): int {
        return (int) Transactie::where('evenement_id', $wallet->evenement_id)
            ->when(
                $wallet->groep_id,
                fn ($query) => $query->where('groep_id', $wallet->groep_id),
                fn ($query) => $query->where('gebruiker_id', $wallet->gebruiker_id)->whereNull('groep_id'),
            )
            ->sum('hoeveelheid');
    }
}
