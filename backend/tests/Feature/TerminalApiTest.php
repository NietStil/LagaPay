<?php

namespace Tests\Feature;

use App\Models\Evenement;
use App\Models\Gebruiker;
use App\Models\Groep;
use App\Models\Kaart;
use App\Models\Link;
use App\Models\KaartKoppeling;
use App\Models\Munt;
use App\Models\MuntOverdracht;
use App\Models\ProductCategorie;
use App\Models\Terminal;
use App\Models\Transactie;
use App\Services\Evenementen\DeelnemersService;
use App\Services\Evenementen\EvenementService;
use App\Services\Evenementen\TransactieService;
use App\Services\Mobiel\PortemonneeService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/** Bar terminal endpoints (/terminals/*). Run like MobielApiTest (sqlite or a test database). */
class TerminalApiTest extends TestCase
{
    use RefreshDatabase;

    protected function beforeRefreshingDatabase(): void
    {
        $verbinding = config('database.default');
        $database = (string) config("database.connections.{$verbinding}.database");

        if (config("database.connections.{$verbinding}.driver") !== 'sqlite' && ! str_contains($database, 'test')) {
            $this->markTestSkipped("RefreshDatabase zou database [{$database}] leegmaken; gebruik sqlite of een testdatabase.");
        }
    }

    public function test_nieuw_evenement_krijgt_een_terminal_code(): void
    {
        $organisator = Gebruiker::factory()->create();
        $evenement = app(EvenementService::class)->createEvenement($organisator->id, [
            'naam' => 'Feest', 'start_datum' => now(), 'eind_datum' => now()->addDay(), 'telefoon_betaling' => true,
            'munten_terugstorten' => false, 'munt_prijs' => 2,
        ]);

        $this->assertSame(15, strlen($evenement->terminal_code));
        $this->assertNotSame($evenement->code, $evenement->terminal_code);
    }

    public function test_koppelen_verlaten_en_opnieuw_koppelen_houdt_een_rij(): void
    {
        $ik = $this->inloggen();
        $evenement = $this->evenement();

        $this->postJson($this->url('/terminals/koppelen'), ['code' => 'onbekend1234567'])->assertNotFound();
        $this->postJson($this->url('/terminals/koppelen'), ['code' => $evenement->code])->assertNotFound();
        $this->getJson($this->url("/terminals/{$evenement->id}"))->assertNotFound();

        $this->postJson($this->url('/terminals/koppelen'), ['code' => $evenement->terminal_code])
            ->assertOk()
            ->assertJsonPath('evenement.id', $evenement->id);
        $this->assertDatabaseHas('terminals', ['evenement_id' => $evenement->id, 'user_id' => $ik->id, 'actief' => 1]);
        $this->getJson($this->url('/terminals'))->assertOk()->assertJsonPath('terminals.0.id', $evenement->id);

        $this->postJson($this->url("/terminals/{$evenement->id}/verlaten"))->assertOk();
        $this->assertDatabaseHas('terminals', ['evenement_id' => $evenement->id, 'user_id' => $ik->id, 'actief' => 0]);
        $this->getJson($this->url("/terminals/{$evenement->id}"))->assertNotFound();
        $this->getJson($this->url('/terminals'))->assertExactJson(['terminals' => []]);

        $this->postJson($this->url('/terminals/koppelen'), ['code' => $evenement->terminal_code])->assertOk();
        $this->assertSame(1, Terminal::count());
        $this->assertTrue(Terminal::first()->actief);

        // Blocking from the dashboard stops the terminal, and koppelen is refused while blocked.
        app(DeelnemersService::class)->deelnemerVerwijderen($evenement->id, $ik->id);
        $this->assertFalse(Terminal::first()->actief);
        $this->postJson($this->url('/terminals/koppelen'), ['code' => $evenement->terminal_code])->assertForbidden();

        $gesloten = $this->evenement(['open' => false]);
        $this->postJson($this->url('/terminals/koppelen'), ['code' => $gesloten->terminal_code])->assertForbidden();
    }

    public function test_een_terminal_tegelijk_en_sluiten_logt_uit(): void
    {
        $this->inloggen();
        $eerste = $this->terminalVan();
        $tweede = $this->terminalVan();

        // Joining the second left the first.
        $this->getJson($this->url('/terminals'))->assertJsonCount(1, 'terminals')->assertJsonPath('terminals.0.id', $tweede->id);
        $this->getJson($this->url("/terminals/{$eerste->id}"))->assertNotFound();

        // Closing the evenement (Eloquent) logs its terminals out.
        $tweede->update(['open' => false]);
        $this->assertFalse(Terminal::where('evenement_id', $tweede->id)->first()->actief);
        $this->getJson($this->url('/terminals'))->assertExactJson(['terminals' => []]);
        $this->getJson($this->url("/terminals/{$tweede->id}"))->assertNotFound();

        // Closed straight in the database: the next check logs out too.
        $derde = $this->terminalVan();
        DB::table('evenementen')->where('id', $derde->id)->update(['open' => false]);
        $this->getJson($this->url('/terminals'))->assertExactJson(['terminals' => []]);
        $this->assertFalse(Terminal::where('evenement_id', $derde->id)->first()->actief);
    }

    public function test_overzicht_met_producten_en_categorieen(): void
    {
        $this->inloggen();
        $evenement = $this->terminalVan();
        $bier = ProductCategorie::create(['evenement_id' => $evenement->id, 'naam' => '18+']);
        $fris = ProductCategorie::create(['evenement_id' => $evenement->id, 'naam' => 'Fris']);
        $bier->producten()->create(['naam' => 'Pils', 'prijs' => 3]);
        $chips = $fris->producten()->create(['naam' => 'Chips', 'prijs' => 1]);
        $fris->producten()->create(['naam' => 'Cola', 'prijs' => 2]);
        $this->categorie($this->evenement())->producten()->create(['naam' => 'Ander', 'prijs' => 1]);

        $this->getJson($this->url("/terminals/{$evenement->id}"))
            ->assertOk()
            ->assertJsonPath('categorieen', [['id' => $bier->id, 'naam' => '18+'], ['id' => $fris->id, 'naam' => 'Fris']])
            ->assertJsonCount(3, 'producten')
            ->assertJsonPath('producten.0', ['id' => $chips->id, 'naam' => 'Chips', 'prijs' => 1, 'categorie_id' => $fris->id]);
    }

    public function test_afrekenen_met_persoonlijke_kaart(): void
    {
        $this->inloggen();
        $evenement = $this->terminalVan();
        $pils = $this->categorie($evenement)->producten()->create(['naam' => 'Pils', 'prijs' => 3]);
        $cola = $this->categorie($evenement)->producten()->create(['naam' => 'Cola', 'prijs' => 2]);
        $ander = $this->categorie($this->evenement())->producten()->create(['naam' => 'Ander', 'prijs' => 1]);

        $klant = Gebruiker::factory()->create(['voornaam' => 'Sanne', 'achternaam' => 'Vries']);
        $this->deelnemer($klant, $evenement);
        Kaart::factory()->tijdelijkVoor($evenement)->create(['gebruiker_id' => $klant->id, 'uid' => 'AA11']);
        Munt::factory()->create(['gebruiker_id' => $klant->id, 'evenement_id' => $evenement->id, 'groep_id' => null, 'hoeveelheid' => 10]);

        $url = $this->url("/terminals/{$evenement->id}/afrekenen");
        $bestelling = ['kaart_uid' => 'AA11', 'producten' => [['id' => $pils->id, 'aantal' => 2], ['id' => $cola->id, 'aantal' => 1]]];

        $this->postJson($url, ['kaart_uid' => 'ONBEKEND'] + $bestelling)->assertNotFound()->assertJsonPath('message', 'Kaart niet gevonden, probeer opnieuw.');
        $this->postJson($url, ['producten' => [['id' => 9999, 'aantal' => 1]]] + $bestelling)->assertNotFound();
        // A product of another evenement.
        $this->postJson($url, ['producten' => [['id' => $ander->id, 'aantal' => 1]]] + $bestelling)->assertNotFound();

        $this->postJson($url, $bestelling)
            ->assertOk()
            ->assertJsonPath('saldo', 2)
            ->assertJsonPath('transactie.totaal', 8)
            ->assertJsonPath('transactie.naam', 'Sanne Vries')
            ->assertJsonPath('transactie.producten.0', ['naam' => 'Pils', 'aantal' => 2, 'prijs' => 3]);

        $this->assertDatabaseHas('transacties', ['gebruiker_id' => $klant->id, 'type' => 'uitgave', 'hoeveelheid' => -8, 'groep_id' => null]);
        // Stored negative, but the organisator reads it without a minus.
        $activiteit = app(TransactieService::class)->evenementGebruikerTransacties($evenement->id, [$klant]);
        $this->assertSame('Je hebt 8 munten uitgegeven', $activiteit[0]['transacties'][0]['bericht']);
        $this->assertSame(2, DB::table('transactie_producten')->count());
        $this->assertDatabaseHas('transactie_producten', ['product' => $pils->id, 'aantal' => 2]);
        $this->assertSame(2, (int) Munt::where('gebruiker_id', $klant->id)->sum('hoeveelheid'));

        // Not enough munten left: nothing is booked.
        $this->postJson($url, $bestelling)->assertUnprocessable();
        $this->assertSame(2, DB::table('transactie_producten')->count());

        $this->getJson($this->url("/terminals/{$evenement->id}/transacties"))
            ->assertOk()
            ->assertJsonCount(1, 'transacties')
            ->assertJsonPath('transacties.0.totaal', 8);
    }

    public function test_gedeelde_munten_kunnen_tien_minuten_niet_worden_uitgegeven(): void
    {
        $this->inloggen();
        $evenement = $this->terminalVan();
        $pils = $this->categorie($evenement)->producten()->create(['naam' => 'Pils', 'prijs' => 2]);

        $klant = Gebruiker::factory()->create();
        $this->deelnemer($klant, $evenement);
        Kaart::factory()->tijdelijkVoor($evenement)->create(['gebruiker_id' => $klant->id, 'uid' => 'AA11']);
        Munt::factory()->create(['gebruiker_id' => $klant->id, 'evenement_id' => $evenement->id, 'groep_id' => null, 'hoeveelheid' => 10]);
        // 7 of the 10 munten are in an active munten link (shared, not claimed yet).
        [$link] = Link::geheim(Link::MUNTEN, 20, MuntOverdracht::GELDIG_MINUTEN);
        MuntOverdracht::create(['link_id' => $link->id, 'evenement_id' => $evenement->id, 'van_gebruiker_id' => $klant->id, 'hoeveelheid' => 7]);

        $url = $this->url("/terminals/{$evenement->id}/afrekenen");
        $bestel = fn (int $aantal) => $this->postJson($url, ['kaart_uid' => 'AA11', 'producten' => [['id' => $pils->id, 'aantal' => $aantal]]]);

        // 4 munten: more than the 3 that aren't shared.
        $bestel(2)
            ->assertUnprocessable()
            ->assertJsonPath('message', 'Niet genoeg munten.');
        $this->assertSame(0, DB::table('transactie_producten')->count());

        $bestel(1)->assertOk()->assertJsonPath('saldo', 8);

        // After 10 minutes the link has expired and the munten can be spent again.
        $this->travel(10)->minutes();
        $bestel(2)->assertOk()->assertJsonPath('saldo', 4);
    }

    public function test_kaart_betaalt_uit_de_betaalbron(): void
    {
        $this->inloggen();
        $evenement = $this->terminalVan();
        $pils = $this->categorie($evenement)->producten()->create(['naam' => 'Pils', 'prijs' => 3]);
        $url = $this->url("/terminals/{$evenement->id}/afrekenen");
        $bestelling = ['kaart_uid' => 'GR01', 'producten' => [['id' => $pils->id, 'aantal' => 1]]];

        $klant = Gebruiker::factory()->create();
        $this->deelnemer($klant, $evenement);
        $groep = Groep::factory()->create(['evenement_id' => $evenement->id]);
        $groep->gebruikers()->attach($klant->id);
        $kaart = Kaart::factory()->create(['gebruiker_id' => $klant->id, 'uid' => 'GR01']);
        KaartKoppeling::create(['kaart_id' => $kaart->id, 'gebruiker_id' => $klant->id, 'evenement_id' => $evenement->id]);
        Munt::factory()->create(['gebruiker_id' => null, 'evenement_id' => $evenement->id, 'groep_id' => $groep->id, 'hoeveelheid' => 9]);
        Munt::factory()->create(['gebruiker_id' => $klant->id, 'evenement_id' => $evenement->id, 'groep_id' => null, 'hoeveelheid' => 5]);
        $betaalbron = fn (?int $groepId) => DB::table('gebruiker_evenement')
            ->where('gebruiker_id', $klant->id)->where('evenement_id', $evenement->id)->update(['betaalbron' => $groepId]);

        // Betaalbron = the groep: the same kaart pays from the groep's wallet.
        $betaalbron($groep->id);
        $this->postJson($url, $bestelling)
            ->assertOk()
            ->assertJsonPath('saldo', 6)
            ->assertJsonPath('transactie.groep.id', $groep->id);
        $this->assertDatabaseHas('transacties', ['gebruiker_id' => $klant->id, 'groep_id' => $groep->id, 'type' => 'uitgave', 'hoeveelheid' => -3]);

        // Switched back to Persoonlijk: the same kaart pays from the persoonlijk wallet.
        $betaalbron(null);
        $this->postJson($url, $bestelling)
            ->assertOk()
            ->assertJsonPath('saldo', 2)
            ->assertJsonPath('transactie.groep', null);

        // Betaalbron points at a groep I left: persoonlijk again (2 munten left there, the groep still has 6).
        $betaalbron($groep->id);
        $groep->gebruikers()->detach($klant->id);
        $this->postJson($url, $bestelling)
            ->assertStatus(422)
            ->assertJsonPath('message', 'Niet genoeg munten.');
    }

    public function test_permanente_kaart_vervangt_tijdelijke_en_deactiveren_geldt_per_evenement(): void
    {
        $this->inloggen();
        $evenement = $this->terminalVan();
        $pils = $this->categorie($evenement)->producten()->create(['naam' => 'Pils', 'prijs' => 1]);
        $url = $this->url("/terminals/{$evenement->id}/afrekenen");
        $betaal = fn (string $uid) => $this->postJson($url, ['kaart_uid' => $uid, 'producten' => [['id' => $pils->id, 'aantal' => 1]]]);

        $klant = Gebruiker::factory()->create();
        $this->deelnemer($klant, $evenement);
        Kaart::factory()->tijdelijkVoor($evenement)->create(['gebruiker_id' => $klant->id, 'uid' => 'TIJD']);
        $permanent = Kaart::factory()->create(['gebruiker_id' => $klant->id, 'uid' => 'PERM']);
        Munt::factory()->create(['gebruiker_id' => $klant->id, 'evenement_id' => $evenement->id, 'groep_id' => null, 'hoeveelheid' => 5]);

        $betaal('TIJD')->assertOk();
        $betaal('PERM')->assertNotFound();

        // Linking the permanente kaart replaces the tijdelijke one (one kaart per gebruiker per evenement).
        KaartKoppeling::where('gebruiker_id', $klant->id)->where('evenement_id', $evenement->id)->update(['kaart_id' => $permanent->id]);

        $betaal('PERM')->assertOk()->assertJsonPath('saldo', 3);
        $betaal('TIJD')->assertNotFound();

        // The dashboard deactivates the kaart at this evenement only.
        $ander = Evenement::factory()->create(['open' => true]);
        $this->deelnemer($klant, $ander);
        KaartKoppeling::create(['kaart_id' => $permanent->id, 'gebruiker_id' => $klant->id, 'evenement_id' => $ander->id]);

        app(DeelnemersService::class)->kaartenDeactiveren($evenement->id, $klant->id);

        $betaal('PERM')->assertForbidden()->assertJsonPath('message', 'Deze kaart is gedeactiveerd voor dit evenement.');
        $this->assertDatabaseHas('kaarten', ['id' => $permanent->id]);
        $this->assertDatabaseHas('kaart_koppelingen', ['kaart_id' => $permanent->id, 'evenement_id' => $ander->id, 'actief' => true]);
    }

    public function test_omgeving_zegt_of_de_dev_knoppen_werken(): void
    {
        // Public: the app asks before login too.
        config(['lagapay.is_local' => true]);
        $this->getJson($this->url('/omgeving'))->assertOk()->assertExactJson(['is_local' => true]);

        config(['lagapay.is_local' => false]);
        $this->getJson($this->url('/omgeving'))->assertOk()->assertExactJson(['is_local' => false]);
    }

    public function test_dev_afrekenen_schrijft_af_van_het_ingelogde_account(): void
    {
        $ik = $this->inloggen();
        $evenement = $this->terminalVan();
        $pils = $this->categorie($evenement)->producten()->create(['naam' => 'Pils', 'prijs' => 3]);
        $url = $this->url("/terminals/{$evenement->id}/dev-afrekenen");
        $bestelling = ['producten' => [['id' => $pils->id, 'aantal' => 2]]];

        config(['lagapay.is_local' => false]);
        $this->postJson($url, $bestelling)->assertNotFound();
        config(['lagapay.is_local' => true]);

        // Not a deelnemer: nothing is booked, even though other deelnemers have a linked kaart.
        $klant = Gebruiker::factory()->create();
        $this->deelnemer($klant, $evenement);
        Kaart::factory()->tijdelijkVoor($evenement)->create(['gebruiker_id' => $klant->id]);

        $this->postJson($url, $bestelling)
            ->assertForbidden()
            ->assertJsonPath('message', 'Je bent geen deelnemer van dit evenement, dus er is niets afgeschreven.');
        $this->assertDatabaseCount('transacties', 0);

        // Deelnemer without (enough) munten: refused, so the saldo never goes below 0.
        $this->deelnemer($ik, $evenement);
        $this->postJson($url, $bestelling)
            ->assertUnprocessable()
            ->assertJsonPath('message', 'Niet genoeg munten.');
        $wallet = Munt::factory()->create(['gebruiker_id' => $ik->id, 'evenement_id' => $evenement->id, 'groep_id' => null, 'hoeveelheid' => 5]);
        $this->postJson($url, $bestelling)->assertUnprocessable();
        $this->assertDatabaseCount('transacties', 0);
        $this->assertSame(5, (int) $wallet->refresh()->hoeveelheid);

        // Exactly enough, with Persoonlijk selected: my persoonlijk wallet pays.
        $wallet->update(['hoeveelheid' => 6]);
        $this->postJson($url, $bestelling)
            ->assertOk()
            ->assertJsonPath('transactie.totaal', 6)
            ->assertJsonPath('transactie.groep', null)
            ->assertJsonPath('saldo', 0);
        $this->assertDatabaseHas('transacties', ['gebruiker_id' => $ik->id, 'groep_id' => null, 'type' => 'uitgave', 'hoeveelheid' => -6]);

        // Groep selected: my groep's wallet pays.
        $groep = Groep::factory()->create(['evenement_id' => $evenement->id]);
        $groep->gebruikers()->attach($ik->id);
        Munt::factory()->create(['gebruiker_id' => null, 'evenement_id' => $evenement->id, 'groep_id' => $groep->id, 'hoeveelheid' => 10]);
        $this->putJson($this->url("/evenementen/{$evenement->id}/betaalbron"), ['soort' => 'groep'])->assertOk();

        $this->postJson($url, $bestelling)
            ->assertOk()
            ->assertJsonPath('transactie.groep.id', $groep->id)
            ->assertJsonPath('saldo', 4);
        $this->assertDatabaseHas('transacties', ['gebruiker_id' => $ik->id, 'groep_id' => $groep->id, 'type' => 'uitgave', 'hoeveelheid' => -6]);

        // The klant's kaart never paid.
        $this->assertDatabaseMissing('transacties', ['gebruiker_id' => $klant->id]);
        $this->assertSame(2, DB::table('transactie_producten')->count());
        $this->getJson($this->url("/terminals/{$evenement->id}/transacties"))->assertJsonCount(2, 'transacties');
    }

    public function test_na_aanmaken_of_joinen_van_een_groep_betaalt_de_groep(): void
    {
        config(['lagapay.is_local' => true]);
        $ik = $this->inloggen();
        $evenement = $this->terminalVan();
        $this->deelnemer($ik, $evenement);
        $pils = $this->categorie($evenement)->producten()->create(['naam' => 'Pils', 'prijs' => 3]);
        $portemonnee = app(PortemonneeService::class);
        $portemonnee->boek($ik, $evenement, null, 'opwaardering', 10);
        $betaalbron = $this->url("/evenementen/{$evenement->id}/betaalbron");
        $betaal = fn () => $this->postJson($this->url("/terminals/{$evenement->id}/dev-afrekenen"), ['producten' => [['id' => $pils->id, 'aantal' => 1]]]);

        // On the Groep page before there is a groep: nothing to store yet. Then I make one there.
        $this->putJson($betaalbron, ['soort' => 'groep'])->assertExactJson(['betaalbron' => null]);
        $this->postJson($this->url("/evenementen/{$evenement->id}/groepen"), ['naam' => 'De Vrienden'])->assertCreated();
        $groep = Groep::where('naam', 'De Vrienden')->sole();
        $portemonnee->boek($ik, $evenement, $groep, 'opwaardering', 10);
        $betaal()->assertOk()->assertJsonPath('transactie.groep.id', $groep->id)->assertJsonPath('saldo', 7);

        // Until I switch.
        $this->putJson($betaalbron, ['soort' => 'persoonlijk'])->assertOk();
        $betaal()->assertOk()->assertJsonPath('transactie.groep', null)->assertJsonPath('saldo', 7);

        // Someone else joins with the link, and pays from the groep right away; opening the link again does the same.
        $vriend = $this->inloggen();
        $this->postJson($this->url('/terminals/koppelen'), ['code' => $evenement->terminal_code])->assertOk();
        foreach ([4, 1] as $over) {
            $this->postJson($this->url('/groepen/join'), ['code' => $groep->code])->assertOk();
            $betaal()->assertOk()->assertJsonPath('transactie.groep.id', $groep->id)->assertJsonPath('saldo', $over);
            $this->putJson($betaalbron, ['soort' => 'persoonlijk'])->assertOk();
        }
        $this->assertDatabaseMissing('transacties', ['gebruiker_id' => $vriend->id, 'groep_id' => null]);
    }

    public function test_bestelling_terugbetalen_een_keer_naar_de_wallet_die_betaalde(): void
    {
        config(['lagapay.is_local' => true]);
        $ik = $this->inloggen();
        $evenement = $this->terminalVan();
        $this->deelnemer($ik, $evenement);
        $pils = $this->categorie($evenement)->producten()->create(['naam' => 'Pils', 'prijs' => 3]);
        app(PortemonneeService::class)->boek($ik, $evenement, null, 'opwaardering', 10);

        $verkoop = $this->postJson($this->url("/terminals/{$evenement->id}/dev-afrekenen"), ['producten' => [['id' => $pils->id, 'aantal' => 2]]])
            ->assertOk()->assertJsonPath('saldo', 4)->assertJsonPath('transactie.terugbetaald_op', null)->json('transactie.id');
        $terug = $this->url("/terminals/{$evenement->id}/transacties/{$verkoop}/terugbetalen");

        // Since then the price changed and the klant pays with a groep: the paid amount still goes back to the old wallet.
        $pils->update(['prijs' => 5]);
        $groep = Groep::factory()->create(['evenement_id' => $evenement->id]);
        $groep->gebruikers()->attach($ik->id);
        $this->putJson($this->url("/evenementen/{$evenement->id}/betaalbron"), ['soort' => 'groep'])->assertOk();

        $this->assertNotNull($this->postJson($terug)->assertOk()->assertJsonPath('transactie.totaal', 6)->json('transactie.terugbetaald_op'));
        $this->assertDatabaseHas('transacties', [
            'type' => 'terugbetaling', 'hoeveelheid' => 6, 'gebruiker_id' => $ik->id, 'groep_id' => null,
            'terugbetaling_van' => $verkoop, 'geboekt_door' => $ik->id,
        ]);
        // The sale itself is untouched.
        $this->assertDatabaseHas('transacties', ['id' => $verkoop, 'type' => 'uitgave', 'hoeveelheid' => -6]);

        $this->postJson($terug)->assertConflict()->assertJsonPath('message', 'Deze bestelling is al terugbetaald.');
        $wallet = Munt::where('gebruiker_id', $ik->id)->sole();
        $this->assertSame(10, $wallet->hoeveelheid);
        $this->assertSame(10, app(PortemonneeService::class)->somTransacties($wallet));

        // Terminal: still one sale, marked as paid back. App: a plus.
        $lijst = $this->getJson($this->url("/terminals/{$evenement->id}/transacties"))->assertOk()->assertJsonCount(1, 'transacties');
        $this->assertNotNull($lijst->json('transacties.0.terugbetaald_op'));
        $this->getJson($this->url("/evenementen/{$evenement->id}/transacties"))
            ->assertOk()
            ->assertJsonPath('transacties.0.label', 'Terugbetaling')
            ->assertJsonPath('transacties.0.bedrag', 6);
    }

    public function test_terugbetalen_van_een_groep_en_wat_niet_mag(): void
    {
        $terminal = $this->inloggen();
        $evenement = $this->terminalVan();
        $klant = Gebruiker::factory()->create();
        $groep = Groep::factory()->create(['evenement_id' => $evenement->id]);
        $portemonnee = app(PortemonneeService::class);
        $pils = $this->categorie($evenement)->producten()->create(['naam' => 'Pils', 'prijs' => 3]);
        $url = fn (Evenement $waar, int $transactie) => $this->url("/terminals/{$waar->id}/transacties/{$transactie}/terugbetalen");

        $opwaardering = $portemonnee->boek($klant, $evenement, $groep, 'opwaardering', 10);
        $verkoop = $portemonnee->boek($klant, $evenement, $groep, 'uitgave', 3);
        $verkoop->producten()->create(['product' => $pils->id, 'aantal' => 1]);

        $this->postJson($url($evenement, $verkoop->id))->assertOk()->assertJsonPath('transactie.groep.id', $groep->id);
        $this->assertSame(10, (int) Munt::where('groep_id', $groep->id)->sole()->hoeveelheid);
        $terugbetaling = $verkoop->terugbetaling()->sole();
        $this->assertSame($terminal->id, (int) $terugbetaling->geboekt_door);

        // Only sales of this evenement: not an opwaardering, a terugbetaling, something unknown or another evenement's sale.
        $ander = $this->evenement();
        $verkoopElders = $portemonnee->boek($klant, $ander, null, 'uitgave', 3);
        $verkoopElders->producten()->create(['product' => $pils->id, 'aantal' => 1]);
        foreach ([$opwaardering->id, $terugbetaling->id, 999999, $verkoopElders->id] as $id) {
            $this->postJson($url($evenement, $id))->assertNotFound()->assertJsonPath('message', 'Bestelling niet gevonden.');
        }
        // And only as the actieve terminal there.
        $this->postJson($url($ander, $verkoopElders->id))->assertNotFound();
        $evenement->update(['open' => false]);
        $this->postJson($url($evenement, $verkoop->id))->assertNotFound();

        $this->assertSame(1, Transactie::where('type', 'terugbetaling')->count());

        // An evenement with a terugbetaling can still be deleted.
        app(EvenementService::class)->deleteEvenement($evenement->id);
        $this->assertDatabaseMissing('transacties', ['evenement_id' => $evenement->id]);
    }

    private function url(string $pad): string
    {
        return 'http://api.' . parse_url(env('APP_URL', 'localhost'), PHP_URL_HOST) . $pad;
    }

    private function inloggen(): Gebruiker
    {
        $gebruiker = Gebruiker::factory()->create();
        Sanctum::actingAs($gebruiker);

        return $gebruiker;
    }

    private function evenement(array $attributen = []): Evenement
    {
        return Evenement::factory()->create($attributen + ['open' => true, 'heeft_tickets' => false, 'start_datum' => now()->subDay()]);
    }

    /** A new evenement with the logged in gebruiker as its actieve terminal. */
    private function terminalVan(): Evenement
    {
        $evenement = $this->evenement();
        $this->postJson($this->url('/terminals/koppelen'), ['code' => $evenement->terminal_code])->assertOk();

        return $evenement;
    }

    private function categorie(Evenement $evenement): ProductCategorie
    {
        return ProductCategorie::create(['evenement_id' => $evenement->id, 'naam' => 'Algemeen']);
    }

    private function deelnemer(Gebruiker $gebruiker, Evenement $evenement): void
    {
        DB::table('gebruiker_evenement')->insert([
            'gebruiker_id' => $gebruiker->id, 'evenement_id' => $evenement->id, 'geblokkeerd' => false,
            'created_at' => now(), 'updated_at' => now(),
        ]);
    }
}
