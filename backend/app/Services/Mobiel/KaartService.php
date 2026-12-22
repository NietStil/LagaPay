<?php

namespace App\Services\Mobiel;

use App\Models\Evenement;
use App\Models\Gebruiker;
use App\Models\Kaart;
use App\Models\KaartKoppeling;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;

class KaartService {
    private const AL_GEREGISTREERD = 'Deze kaart is al geregistreerd en kan niet opnieuw gebruikt worden.';

    public function __construct(
        protected Weergave $weergave,
    ) {}

    /** Profiel: my permanente kaart and my tijdelijke kaarten that are linked to an evenement (newest first). */
    public function profielKaarten(Gebruiker $gebruiker): array {
        $tijdelijk = Kaart::with('koppelingen.evenement:id,naam,open')
            ->where('gebruiker_id', $gebruiker->id)
            ->where('type', Kaart::TYPE_TIJDELIJK)
            ->whereHas('koppelingen')
            ->orderByDesc('id')
            ->get();

        return [
            'permanente_kaart'   => $this->weergave->kaart($this->permanenteKaart($gebruiker->id)),
            'tijdelijke_kaarten' => $tijdelijk->map(fn (Kaart $kaart) => $this->weergave->kaart($kaart))->all(),
        ];
    }

    /** Kaart koppelen: my kaart in this evenement plus all my persoonlijke kaarten (newest first) to pick from. */
    public function evenementKaarten(Gebruiker $gebruiker, Evenement $evenement): array {
        return [
            'kaart'                => $this->evenementKaart($gebruiker->id, $evenement->id),
            'persoonlijke_kaarten' => $this->persoonlijkeKaarten($gebruiker->id)
                ->map(fn (Kaart $kaart) => $this->weergave->kaart($kaart))
                ->all(),
        ];
    }

    /** My one kaart in this evenement (Weergave::kaart), or null when no kaart is linked. */
    public function evenementKaart(int $gebruikerId, int $evenementId): ?array {
        $koppeling = KaartKoppeling::with(['kaart', 'evenement:id,naam,open'])
            ->where('gebruiker_id', $gebruikerId)
            ->where('evenement_id', $evenementId)
            ->first();

        return $this->weergave->kaart($koppeling?->kaart, $koppeling);
    }

    /**
     * Links one of my persoonlijke kaarten as my kaart in this evenement, replacing the previous one. A new kaart
     * starts actief here; linking the kaart that is already linked keeps its actief (a deactivation stays).
     *
     * @throws \DomainException evenement gesloten
     * @throws ModelNotFoundException not one of my persoonlijke kaarten
     */
    public function koppelPersoonlijk(Gebruiker $gebruiker, Evenement $evenement, int $kaartId): array {
        if (! $evenement->open) {
            throw new \DomainException('Dit evenement is gesloten.');
        }

        $kaart = $this->persoonlijkeKaarten($gebruiker->id)->firstWhere('id', $kaartId);

        if (! $kaart) {
            throw new ModelNotFoundException('Deze persoonlijke kaart is niet gevonden.');
        }

        $koppeling = KaartKoppeling::firstOrNew(['gebruiker_id' => $gebruiker->id, 'evenement_id' => $evenement->id]);

        if ((int) $koppeling->kaart_id !== $kaart->id) {
            $koppeling->fill(['kaart_id' => $kaart->id, 'actief' => true])->save();
        }

        return $this->evenementKaarten($gebruiker, $evenement);
    }

    /**
     * Registers the kaart with this NFC UID (scanned in the app) as a new tijdelijke kaart of mine and links it as my
     * kaart in this evenement, replacing the previous one. Only the UID is used, nothing stored on the kaart itself.
     * A kaart can be registered once: a UID that is already in kaarten (anyone's, mine included) is refused.
     *
     * @param string $uid normalized, see normaliseerUid()
     * @throws \DomainException evenement gesloten (403) or kaart already registered (409), code = HTTP status
     */
    public function koppelGescand(Gebruiker $gebruiker, Evenement $evenement, string $uid): array {
        if (! $evenement->open) {
            throw new \DomainException('Dit evenement is gesloten.', 403);
        }

        if (Kaart::where('uid', $uid)->exists()) {
            throw new \DomainException(self::AL_GEREGISTREERD, 409);
        }

        try {
            DB::transaction(function () use ($gebruiker, $evenement, $uid) {
                $kaart = Kaart::create([
                    'uid'          => $uid,
                    'type'         => Kaart::TYPE_TIJDELIJK,
                    'gebruiker_id' => $gebruiker->id,
                ]);

                KaartKoppeling::updateOrCreate(
                    ['gebruiker_id' => $gebruiker->id, 'evenement_id' => $evenement->id],
                    ['kaart_id' => $kaart->id, 'actief' => true],
                );
            });
        } catch (UniqueConstraintViolationException) {
            // The same kaart scanned at the same moment by someone else: the unique uid index stops the second one.
            throw new \DomainException(self::AL_GEREGISTREERD, 409);
        }

        return $this->evenementKaarten($gebruiker, $evenement);
    }

    /**
     * The UID as stored: uppercase hex without separators ("04:a2:b3…" → "04A2B3…"), or null when it isn't an NFC
     * UID of 4, 7 or 10 bytes (ISO 14443-3A).
     */
    public static function normaliseerUid(string $uid): ?string {
        $hex = strtoupper(preg_replace('/[^0-9a-fA-F]/', '', $uid) ?? '');

        return in_array(strlen($hex), [8, 14, 20], true) ? $hex : null;
    }

    /** The permanente kaart (profiel): my most recent kaart of type persoonlijk. */
    public function permanenteKaart(int $gebruikerId): ?Kaart {
        return $this->persoonlijkeKaarten($gebruikerId)->first();
    }

    /** All my kaarten of type persoonlijk, newest first. */
    public function persoonlijkeKaarten(int $gebruikerId): Collection {
        return Kaart::where('gebruiker_id', $gebruikerId)
            ->where('type', Kaart::TYPE_PERSOONLIJK)
            ->orderByDesc('id')
            ->get();
    }
}
