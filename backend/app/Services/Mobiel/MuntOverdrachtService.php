<?php

namespace App\Services\Mobiel;

use App\Models\Evenement;
use App\Models\Gebruiker;
use App\Models\Link;
use App\Models\MuntOverdracht;
use App\Services\Mobiel\Exceptions\MuntOverdrachtFout;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Support\Facades\DB;

/**
 * Sharing munten with a friend. I pick an amount (1 up to my persoonlijke saldo) and get a link
 * ({link_url}/m/{code}) to send, valid for MuntOverdracht::GELDIG_MINUTEN. Opening it in the app claims it straight
 * away (accepteer): the munten move from my persoonlijke wallet to theirs, logged as an `overdracht_uit` transactie
 * on me and `overdracht_in` on them. Only a (non-blocked) deelnemer of the evenement can claim, and only once.
 * Nothing leaves my saldo until then, but while the link is active its munten are reserved: I can't spend them at the
 * bar or share them again (MuntOverdracht::gereserveerd()). After the 10 minutes they're mine to spend again.
 */
class MuntOverdrachtService {
    public function __construct(
        protected Weergave $weergave,
        protected PortemonneeService $portemonnee,
        protected EvenementOverzichtService $overzicht,
        protected ToegangService $toegang,
    ) {}

    /**
     * A new link for $hoeveelheid of my persoonlijke munten.
     *
     * @throws MuntOverdrachtFout 422 gesloten, or more than my saldo
     */
    public function maak(Gebruiker $ik, Evenement $evenement, int $hoeveelheid): array {
        if (! $evenement->open) {
            throw new MuntOverdrachtFout('Dit evenement is gesloten.', 422, ['reden' => 'gesloten']);
        }

        return DB::transaction(function () use ($ik, $evenement, $hoeveelheid) {
            // Locked before checking what is left, so two links (or a link and a payment at the bar) made at the same
            // time can't both use the same munten.
            $this->portemonnee->vergrendel($ik, $evenement, null);

            if ($hoeveelheid > $this->beschikbaar($ik->id, $evenement->id)) {
                throw new MuntOverdrachtFout('Je hebt niet genoeg munten.', 422, ['reden' => 'niet_genoeg']);
            }

            // Only the hash of the code is stored: the link below is the only time it exists in plain text (it goes in the message).
            [$link, $code] = Link::geheim(Link::MUNTEN, 20, MuntOverdracht::GELDIG_MINUTEN);

            $overdracht = MuntOverdracht::create([
                'link_id'          => $link->id,
                'evenement_id'     => $evenement->id,
                'van_gebruiker_id' => $ik->id,
                'hoeveelheid'      => $hoeveelheid,
            ]);

            return [
                'link'           => Link::url(Link::MUNTEN, $code),
                'hoeveelheid'    => $overdracht->hoeveelheid,
                'verloopt_op'    => $this->weergave->datum($link->verloopt_op),
                'geldig_minuten' => MuntOverdracht::GELDIG_MINUTEN,
            ];
        }, attempts: 3);
    }

    /** My persoonlijke saldo minus the munten reserved in my active links: what I can spend or share. */
    public function beschikbaar(int $gebruikerId, int $evenementId): int {
        return $this->overzicht->saldo($gebruikerId, $evenementId) - MuntOverdracht::gereserveerd($gebruikerId, $evenementId);
    }

    /**
     * Claims the munten of this link: they move from the giver's persoonlijke wallet to mine.
     * Answers with `resultaat`: ontvangen, or (nothing changed) eigen_link.
     *
     * @throws ModelNotFoundException unknown link
     * @throws MuntOverdrachtFout 403 gesloten / geen_toegang, 409 opgehaald / niet_genoeg, 410 verlopen
     */
    public function accepteer(Gebruiker $ik, string $code): array {
        $link = Link::vind(Link::MUNTEN, $code) ?? throw (new ModelNotFoundException())->setModel(MuntOverdracht::class);
        $overdracht = MuntOverdracht::with(['evenement', 'van'])->where('link_id', $link->id)->firstOrFail();
        $evenement = $overdracht->evenement;
        $gever = $overdracht->van;

        // Checked before locking, so a link that can't be claimed doesn't lock (or make) any wallet.
        $status = $gever ? $this->status($ik, $overdracht, $link, $evenement) : 'niet_genoeg';

        $resultaat = $status !== 'beschikbaar' ? $status : DB::transaction(function () use ($ik, $overdracht, $evenement, $gever) {
            // Both wallets are locked, so a payment at the bar can't spend the same munten meanwhile. Before any normal
            // read: MariaDB refuses to lock a row that changed after this transaction's first read. Lowest id first:
            // when two friends share with each other at once, they don't wait for each other forever.
            $wallets = collect([$gever, $ik])->sortBy('id')
                ->mapWithKeys(fn (Gebruiker $van) => [$van->id => $this->portemonnee->vergrendel($van, $evenement, null)]);

            // Locked and read again, so two friends opening the link at once can't both get the munten.
            $vergrendeld = MuntOverdracht::lockForUpdate()->findOrFail($overdracht->id);
            $link = Link::lockForUpdate()->findOrFail($vergrendeld->link_id);
            $status = $this->status($ik, $vergrendeld, $link, $evenement);

            if ($status !== 'beschikbaar') {
                return $status;
            }

            if ($wallets[$gever->id]->hoeveelheid < $vergrendeld->hoeveelheid) {
                return 'niet_genoeg';
            }

            $uit = $this->portemonnee->boek($gever, $evenement, null, 'overdracht_uit', $vergrendeld->hoeveelheid);
            $in = $this->portemonnee->boek($ik, $evenement, null, 'overdracht_in', $vergrendeld->hoeveelheid);

            $vergrendeld->update([
                'naar_gebruiker_id' => $ik->id,
                'uit_transactie_id' => $uit->id,
                'in_transactie_id'  => $in->id,
            ]);
            $link->update(['gebruikt_op' => now()]);

            return 'ontvangen';
        }, attempts: 3);

        $fout = fn (string $melding, int $status) => new MuntOverdrachtFout($melding, $status, ['reden' => $resultaat, 'evenement_id' => $evenement->id]);

        match ($resultaat) {
            'opgehaald'    => throw $fout('Deze munten zijn al opgehaald.', 409),
            'verlopen'     => throw $fout('Deze link is verlopen. Vraag om een nieuwe link.', 410),
            'gesloten'     => throw $fout('Dit evenement is gesloten.', 403),
            'geen_toegang' => throw $fout('Je hebt geen toegang tot dit evenement.', 403),
            'niet_genoeg'  => throw $fout(($gever?->voornaam ?? 'De gever') . ' heeft niet genoeg munten meer om dit te delen.', 409),
            default        => null,
        };

        return [
            'resultaat'   => $resultaat,
            'hoeveelheid' => $overdracht->hoeveelheid,
            'evenement'   => $this->weergave->evenementBasis($evenement),
            'van'         => $gever?->voornaam,
        ];
    }

    /** beschikbaar, or why not: eigen_link, opgehaald, verlopen, gesloten, geen_toegang (not a deelnemer, or blocked). */
    protected function status(Gebruiker $ik, MuntOverdracht $overdracht, Link $link, Evenement $evenement): string {
        if ((int) $overdracht->van_gebruiker_id === $ik->id) {
            return 'eigen_link';
        }
        if ($link->gebruikt_op !== null || $link->ingetrokken_op !== null) {
            return 'opgehaald';
        }
        if ($link->isVerlopen()) {
            return 'verlopen';
        }
        if (! $evenement->open) {
            return 'gesloten';
        }

        return $this->toegang->deelnemerEvenement($ik, $evenement->id) ? 'beschikbaar' : 'geen_toegang';
    }
}
