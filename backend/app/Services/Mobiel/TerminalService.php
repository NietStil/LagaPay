<?php

namespace App\Services\Mobiel;

use App\Models\Evenement;
use App\Models\Gebruiker;
use App\Models\Groep;
use App\Models\Kaart;
use App\Models\KaartKoppeling;
use App\Models\MuntOverdracht;
use App\Models\Product;
use App\Models\ProductCategorie;
use App\Models\Terminal;
use App\Models\Transactie;
use App\Models\TransactieProduct;
use App\Services\Mobiel\Exceptions\TerminalFout;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Support\Facades\DB;

/**
 * Bar terminals. A gebruiker's device becomes the terminal of an evenement with the evenement's terminal_code
 * (QR code or typed). Afrekenen takes the munten of a sale from the wallet of the scanned kaart and records
 * every product of the sale as a transactie_producten row.
 */
class TerminalService {
    /** What verkoop() shows of a sale. */
    protected const VERKOOP_RELATIES = ['gebruiker', 'groep', 'producten.productModel', 'terugbetaling'];

    public function __construct(
        protected Weergave $weergave,
        protected ToegangService $toegang,
        protected PortemonneeService $portemonnee,
    ) {}

    /**
     * The evenement where this account is the actieve terminal (at most one, see koppel). The app stays locked in
     * that terminal until it leaves, and polls this to notice a closed evenement.
     */
    public function mijnTerminals(Gebruiker $gebruiker): array {
        $this->sluitGeslotenAf($gebruiker->id);

        return Terminal::with('evenement')
            ->where('user_id', $gebruiker->id)
            ->where('actief', true)
            ->orderByDesc('updated_at')
            ->get()
            ->filter(fn (Terminal $terminal) => $terminal->evenement !== null)
            ->map(fn (Terminal $terminal) => $this->weergave->evenementBasis($terminal->evenement))
            ->values()
            ->all();
    }

    /**
     * Becomes (again) the terminal of the evenement with this terminal_code. The first time adds the row,
     * later times set it actief again.
     *
     * @throws ModelNotFoundException unknown code
     * @throws \DomainException evenement gesloten, or blocked for this evenement
     */
    public function koppel(Gebruiker $gebruiker, string $code): Evenement {
        $evenement = Evenement::metTerminalCode($code)->first();

        if (! $evenement) {
            throw (new ModelNotFoundException())->setModel(Evenement::class);
        }
        if (! $evenement->open) {
            throw new \DomainException('Dit evenement is gesloten.');
        }
        if ($this->geblokkeerd($gebruiker->id, $evenement->id)) {
            throw new \DomainException('Je bent geblokkeerd voor dit evenement.');
        }

        DB::transaction(function () use ($gebruiker, $evenement) {
            // One terminal at a time: becoming this one leaves any other.
            Terminal::where('user_id', $gebruiker->id)
                ->where('evenement_id', '!=', $evenement->id)
                ->update(['actief' => false]);

            Terminal::updateOrCreate(
                ['evenement_id' => $evenement->id, 'user_id' => $gebruiker->id],
                ['actief' => true],
            );
        });

        return $evenement;
    }

    public function verlaat(Gebruiker $gebruiker, Evenement $evenement): void {
        Terminal::where('evenement_id', $evenement->id)
            ->where('user_id', $gebruiker->id)
            ->update(['actief' => false]);
    }

    /** The evenement when the gebruiker is its actieve terminal, not blocked and it's open, otherwise null. */
    public function terminalEvenement(Gebruiker $gebruiker, int $evenementId): ?Evenement {
        $this->sluitGeslotenAf($gebruiker->id);

        $actief = Terminal::where('evenement_id', $evenementId)
            ->where('user_id', $gebruiker->id)
            ->where('actief', true)
            ->exists();

        if (! $actief || $this->geblokkeerd($gebruiker->id, $evenementId)) {
            return null;
        }

        return Evenement::find($evenementId);
    }

    /**
     * Terminal home: the evenement, its product categorieën (the tabs, in the order they were made) and every
     * product (by naam) with its categorie_id.
     */
    public function overzicht(Evenement $evenement): array {
        $categorieen = ProductCategorie::where('evenement_id', $evenement->id)->orderBy('id')->get();
        $producten = $this->producten($evenement)->orderBy('naam')->orderBy('id')->get();

        return [
            'evenement'   => $this->weergave->evenementBasis($evenement),
            'categorieen' => $categorieen->map(fn (ProductCategorie $categorie) => [
                'id'   => $categorie->id,
                'naam' => $categorie->naam,
            ])->all(),
            'producten'   => $producten->map(fn (Product $product) => [
                'id'           => $product->id,
                'naam'         => $product->naam,
                'prijs'        => (int) $product->prijs,
                'categorie_id' => (int) $product->categorie_id,
            ])->all(),
        ];
    }

    /**
     * Afrekenen: takes the total of $bestelling ([product id => aantal]) from the wallet of the kaart with this
     * uid, as an uitgave by the kaart's owner, with one transactie_producten row per product.
     *
     * @throws ModelNotFoundException a product that isn't of this evenement
     * @throws TerminalFout unknown or unlinked kaart (404), refused (403), saldo te laag (422)
     */
    public function afrekenen(Evenement $evenement, string $kaartUid, array $bestelling): array {
        if (! $evenement->open) {
            throw new TerminalFout('Dit evenement is gesloten.', 403);
        }

        $totaal = $this->totaal($evenement, $bestelling);
        [$gebruiker, $groep] = $this->portemonneeVanKaart($evenement, $kaartUid);

        return $this->boekVerkoop($evenement, $bestelling, $totaal, $gebruiker, $groep);
    }

    /**
     * Development only (config lagapay.is_local): books the sale as if the logged-in account scanned its own kaart.
     * It pays from its betaalbron, like a real scan: the groep's wallet when Groep is selected, otherwise the
     * persoonlijk wallet, and only when the saldo is enough. Nothing is booked when the account isn't a
     * (non-blocked) deelnemer of this evenement.
     *
     * @throws ModelNotFoundException a product that isn't of this evenement
     * @throws TerminalFout evenement gesloten, or the account isn't a deelnemer (403), saldo te laag (422)
     */
    public function devAfrekenen(Evenement $evenement, Gebruiker $gebruiker, array $bestelling): array {
        if (! $evenement->open) {
            throw new TerminalFout('Dit evenement is gesloten.', 403);
        }

        $totaal = $this->totaal($evenement, $bestelling);

        if (! $this->toegang->deelnemerEvenement($gebruiker, $evenement->id)) {
            throw new TerminalFout('Je bent geen deelnemer van dit evenement, dus er is niets afgeschreven.', 403);
        }

        $groep = $this->toegang->betaalGroep($gebruiker->id, $evenement->id);

        return $this->boekVerkoop($evenement, $bestelling, $totaal, $gebruiker, $groep);
    }

    /** The uitgave on the wallet plus one transactie_producten row per product, in one database transaction. */
    protected function boekVerkoop(
        Evenement $evenement,
        array $bestelling,
        int $totaal,
        Gebruiker $gebruiker,
        ?Groep $groep,
    ): array {
        return DB::transaction(function () use ($evenement, $bestelling, $totaal, $gebruiker, $groep) {
            // Locked before the saldo is checked, so two terminals can't both spend the same munten.
            $saldo = $this->portemonnee->vergrendel($gebruiker, $evenement, $groep)->hoeveelheid;

            // Persoonlijke munten in an active munten link (shared, not claimed yet, under 10 minutes) can't be spent.
            $gereserveerd = $groep ? 0 : MuntOverdracht::gereserveerd($gebruiker->id, $evenement->id);

            if ($saldo - $gereserveerd < $totaal) {
                throw new TerminalFout('Niet genoeg munten.', 422);
            }

            $transactie = $this->portemonnee->boek($gebruiker, $evenement, $groep, 'uitgave', $totaal);

            foreach ($bestelling as $productId => $aantal) {
                TransactieProduct::create([
                    'transactie' => $transactie->id,
                    'product'    => $productId,
                    'aantal'     => $aantal,
                ]);
            }

            return [
                'transactie' => $this->verkoop($transactie->load(self::VERKOOP_RELATIES)),
                'saldo'      => $saldo - $totaal,
            ];
        }, attempts: 3);
    }

    /**
     * Pays a whole sale back, because the order went wrong: a new transactie (terugbetaling) puts the munten back on
     * the wallet that paid, also when the klant chose another betaalbron since. The sale itself never changes.
     * $terminal is the account that does it, kept in geboekt_door.
     *
     * @throws TerminalFout evenement gesloten (403), not a sale of this evenement (404), already paid back (409)
     */
    public function terugbetalen(Evenement $evenement, Gebruiker $terminal, int $transactieId): array {
        if (! $evenement->open) {
            throw new TerminalFout('Dit evenement is gesloten.', 403);
        }

        // Read before the transaction: inside it, MariaDB wants the locks before any normal read. Safe, because a sale
        // never changes.
        $verkoop = Transactie::with(['gebruiker', 'groep'])
            ->where('evenement_id', $evenement->id)
            ->where('type', 'uitgave')
            ->whereHas('producten')
            ->find($transactieId);

        if (! $verkoop) {
            throw new TerminalFout('Bestelling niet gevonden.', 404);
        }

        return DB::transaction(function () use ($evenement, $terminal, $verkoop) {
            // First the sale, so two terminals can't both pay it back, then the wallet.
            Transactie::lockForUpdate()->findOrFail($verkoop->id);
            $this->portemonnee->vergrendel($verkoop->gebruiker, $evenement, $verkoop->groep);

            if ($verkoop->terugbetaling()->exists()) {
                throw new TerminalFout('Deze bestelling is al terugbetaald.', 409);
            }

            $this->portemonnee->boek(
                $verkoop->gebruiker,
                $evenement,
                $verkoop->groep,
                'terugbetaling',
                abs($verkoop->hoeveelheid),
                terugbetalingVan: $verkoop->id,
                geboektDoor: $terminal->id,
            );

            return ['transactie' => $this->verkoop($verkoop->load(self::VERKOOP_RELATIES))];
        }, attempts: 3);
    }

    /** Terminal Transacties: the sales (uitgaven with producten) of this evenement, newest first. */
    public function transacties(Evenement $evenement): array {
        return Transactie::with(self::VERKOOP_RELATIES)
            ->where('evenement_id', $evenement->id)
            ->where('type', 'uitgave')
            ->whereHas('producten')
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit(200)
            ->get()
            ->map(fn (Transactie $transactie) => $this->verkoop($transactie))
            ->all();
    }

    /** Expects VERKOOP_RELATIES to be loaded. */
    protected function verkoop(Transactie $transactie): array {
        $gebruiker = $transactie->gebruiker;

        return [
            'id'        => $transactie->id,
            'naam'      => $gebruiker ? trim($gebruiker->voornaam . ' ' . $gebruiker->achternaam) : 'Onbekend',
            'groep'     => $this->weergave->groepKort($transactie->groep),
            'totaal'    => abs((int) $transactie->hoeveelheid),
            'datum'     => $this->weergave->datum($transactie->created_at),
            // Set when the sale was paid back (see terugbetalen).
            'terugbetaald_op' => $this->weergave->datum($transactie->terugbetaling?->created_at),
            'producten' => $transactie->producten->map(fn (TransactieProduct $regel) => [
                'naam'   => $regel->productModel?->naam ?? 'Verwijderd product',
                'aantal' => (int) $regel->aantal,
                // Current price: the product row only keeps the latest one.
                'prijs'  => $regel->productModel ? (int) $regel->productModel->prijs : null,
            ])->all(),
        ];
    }

    /**
     * Who pays for a scanned kaart: [owner, groep or null]. The kaart must be the owner's kaart of this evenement
     * (kaart_koppelingen) and actief at this evenement. It pays from the owner's betaalbron: the
     * groep's wallet when that is the owner's groep, otherwise the persoonlijk wallet.
     *
     * @throws TerminalFout
     */
    protected function portemonneeVanKaart(Evenement $evenement, string $kaartUid): array {
        $kaartIds = Kaart::where('uid', $kaartUid)->pluck('id');

        if ($kaartIds->isEmpty()) {
            throw new TerminalFout('Kaart niet gevonden, probeer opnieuw.', 404);
        }

        $koppeling = KaartKoppeling::with('gebruiker')
            ->whereIn('kaart_id', $kaartIds)
            ->where('evenement_id', $evenement->id)
            ->orderByDesc('actief')
            ->first();

        if (! $koppeling) {
            throw new TerminalFout('Kaart niet gevonden, probeer opnieuw.', 404);
        }

        if (! $koppeling->actief) {
            throw new TerminalFout('Deze kaart is gedeactiveerd voor dit evenement.', 403);
        }

        $gebruiker = $koppeling->gebruiker;

        if ($gebruiker?->isGeblokkeerd()) {
            throw new TerminalFout('Het account van deze kaart is geblokkeerd.', 403);
        }

        if (! $gebruiker || ! $this->toegang->deelnemerEvenement($gebruiker, $evenement->id)) {
            throw new TerminalFout('De eigenaar van deze kaart is geen deelnemer van dit evenement.', 403);
        }

        return [$gebruiker, $this->toegang->betaalGroep($gebruiker->id, $evenement->id)];
    }

    /**
     * Total in munten of $bestelling ([product id => aantal]).
     *
     * @throws ModelNotFoundException a product that isn't of this evenement
     */
    protected function totaal(Evenement $evenement, array $bestelling): int {
        $producten = $this->producten($evenement)->whereIn('producten.id', array_keys($bestelling))->get()->keyBy('id');

        if ($producten->count() !== count($bestelling)) {
            throw (new ModelNotFoundException())->setModel(Product::class);
        }

        $totaal = 0;
        foreach ($bestelling as $productId => $aantal) {
            $totaal += (int) $producten[$productId]->prijs * $aantal;
        }

        return $totaal;
    }

    /** Producten of this evenement (they belong to it through their categorie). */
    protected function producten(Evenement $evenement) {
        return Product::whereRelation('categorie', 'evenement_id', $evenement->id);
    }

    /**
     * Deactivates this gebruiker's terminals of evenementen that are closed (Evenement::booted does this when an
     * evenement is closed through the app; this also covers closing it straight in the database).
     */
    protected function sluitGeslotenAf(int $gebruikerId): void {
        Terminal::where('user_id', $gebruikerId)
            ->where('actief', true)
            ->whereIn('evenement_id', Evenement::where('open', false)->select('id'))
            ->update(['actief' => false]);
    }

    protected function geblokkeerd(int $gebruikerId, int $evenementId): bool {
        return (bool) DB::table('gebruiker_evenement')
            ->where('gebruiker_id', $gebruikerId)
            ->where('evenement_id', $evenementId)
            ->value('geblokkeerd');
    }
}
