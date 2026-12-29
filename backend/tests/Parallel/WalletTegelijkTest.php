<?php

namespace Tests\Parallel;

use App\Models\Evenement;
use App\Models\Gebruiker;
use App\Models\Kaart;
use App\Models\MuntOverdracht;
use App\Models\ProductCategorie;
use App\Models\Transactie;
use App\Services\Mobiel\MuntOverdrachtService;
use App\Services\Mobiel\TerminalService;

/** Paying at the bar and sharing munten while everything happens at once. */
class WalletTegelijkTest extends ParallelTestCase
{
    public function test_twintig_terminals_en_saldo_voor_een_bestelling(): void
    {
        $evenement = $this->evenement();
        $klant = $this->deelnemer($evenement, munten: 10);

        $resultaat = $this->tegelijk(array_fill(0, 20, $this->afrekenen($evenement, $klant, 8)));

        $this->assertCount(1, $resultaat['gelukt']);
        $this->assertCount(19, $resultaat['fouten']);
        foreach ($resultaat['fouten'] as $fout) {
            $this->assertStringContainsString('Niet genoeg munten', $fout);
        }
        $this->assertSaldo(2, $klant, $evenement);
        $this->assertDatabaseCount('transactie_producten', 1);
    }

    public function test_links_beloven_niet_meer_dan_het_saldo(): void
    {
        $evenement = $this->evenement();
        $ik = $this->deelnemer($evenement, munten: 100);

        $resultaat = $this->tegelijk(array_fill(0, 10, fn () => $this->deel($ik, $evenement, 30)));

        $this->assertCount(3, $resultaat['gelukt']);
        $this->assertSame(90, MuntOverdracht::gereserveerd($ik->id, $evenement->id));
    }

    public function test_link_maken_en_afrekenen_met_dezelfde_munten(): void
    {
        $evenement = $this->evenement();
        $ik = $this->deelnemer($evenement, munten: 10);

        $this->tegelijk([
            ...array_fill(0, 5, fn () => $this->deel($ik, $evenement, 8)),
            ...array_fill(0, 5, $this->afrekenen($evenement, $ik, 8)),
        ]);

        // Either one link or one sale got them, never both.
        $uitgegeven = 10 - (int) $ik->munten()->sole()->hoeveelheid;
        $this->assertSame(8, $uitgegeven + MuntOverdracht::gereserveerd($ik->id, $evenement->id));
    }

    public function test_vrienden_openen_dezelfde_link(): void
    {
        $evenement = $this->evenement();
        $ik = $this->deelnemer($evenement, munten: 50);
        $code = $this->deel($ik, $evenement, 20);
        $vrienden = [$this->deelnemer($evenement), $this->deelnemer($evenement), $this->deelnemer($evenement), $this->deelnemer($evenement)];

        $resultaat = $this->tegelijk(array_map(fn (Gebruiker $vriend) => $this->ophalen($vriend, $code), $vrienden));

        $this->assertCount(1, $resultaat['gelukt']);
        $this->assertSaldo(30, $ik, $evenement);
        $this->assertSame(20, (int) \App\Models\Munt::whereIn('gebruiker_id', array_column($vrienden, 'id'))->sum('hoeveelheid'));
    }

    public function test_over_en_weer_delen_en_afrekenen(): void
    {
        $evenement = $this->evenement();
        [$anna, $bram] = [$this->deelnemer($evenement, munten: 100), $this->deelnemer($evenement, munten: 100)];
        $jobs = array_fill(0, 4, $this->afrekenen($evenement, $anna, 3));
        for ($i = 0; $i < 5; $i++) {
            $jobs[] = $this->ophalen($bram, $this->deel($anna, $evenement, 5));
            $jobs[] = $this->ophalen($anna, $this->deel($bram, $evenement, 5));
        }

        $resultaat = $this->tegelijk($jobs);

        $this->assertSame([], $resultaat['fouten']);
        $this->assertSaldo(100 - 4 * 3, $anna, $evenement);
        $this->assertSaldo(100, $bram, $evenement);
    }

    public function test_terminals_betalen_dezelfde_bestelling_terug(): void
    {
        foreach ([true, false] as $vangnet) {
            $evenement = $this->evenement();
            $klant = $this->deelnemer($evenement, munten: 100);
            $terminal = Gebruiker::factory()->create();
            $afrekenen = $this->afrekenen($evenement, $klant, 8);
            $afrekenen();
            $verkoop = Transactie::where('gebruiker_id', $klant->id)->where('type', 'uitgave')->sole();

            // Ten times the same refund, while the klant also orders elsewhere.
            $resultaat = $this->tegelijk([
                ...array_fill(0, 10, fn () => app(TerminalService::class)->terugbetalen($evenement, $terminal, $verkoop->id)['transactie']['id']),
                ...array_fill(0, 4, $afrekenen),
            ], $vangnet);

            $this->assertCount(5, $resultaat['gelukt']);
            $this->assertCount(9, $resultaat['fouten']);
            foreach ($resultaat['fouten'] as $fout) {
                $this->assertStringContainsString('al terugbetaald', $fout);
            }
            $this->assertSame(1, Transactie::where('terugbetaling_van', $verkoop->id)->count());
            $this->assertSaldo(100 - 4 * 8, $klant, $evenement);
        }
    }

    /** A sale of one product of this prijs, paid with the kaart of $klant. */
    private function afrekenen(Evenement $evenement, Gebruiker $klant, int $prijs): callable
    {
        $product = ProductCategorie::create(['evenement_id' => $evenement->id, 'naam' => 'Bar'])->producten()->create(['naam' => 'Rondje', 'prijs' => $prijs]);
        $uid = "KAART{$klant->id}";
        Kaart::factory()->tijdelijkVoor($evenement)->create(['gebruiker_id' => $klant->id, 'uid' => $uid]);

        return fn () => app(TerminalService::class)->afrekenen($evenement, $uid, [$product->id => 1])['saldo'];
    }

    /** Makes a link and returns its code. */
    private function deel(Gebruiker $gever, Evenement $evenement, int $munten): string
    {
        return basename(app(MuntOverdrachtService::class)->maak($gever, $evenement, $munten)['link']);
    }

    private function ophalen(Gebruiker $wie, string $code): callable
    {
        return fn () => app(MuntOverdrachtService::class)->accepteer($wie, $code)['resultaat'];
    }
}
