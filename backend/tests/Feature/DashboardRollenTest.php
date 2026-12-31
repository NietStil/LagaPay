<?php

namespace Tests\Feature;

use App\Models\Evenement;
use App\Models\Gebruiker;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

/**
 * organisator.* has one login and two sides: organisatoren get the commercial side (Mijn evenementen as lijst or kalender,
 * Account, AlleenOrganisator), admins get Beheer (/beheer, AlleenAdmin). See routes/organisator.php.
 */
class DashboardRollenTest extends TestCase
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

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        // Inertia's default is js/pages; this project uses js/Pages (case matters on Linux).
        config(['inertia.pages.paths' => [resource_path('js/Pages')]]);
    }

    public function test_dezelfde_login_stuurt_elke_rol_naar_zijn_eigen_kant(): void
    {
        $organisator = $this->gebruiker('organizator', ['email' => 'org@example.com']);
        $admin = $this->gebruiker('admin', ['email' => 'admin@example.com']);

        $this->post($this->url('/login'), ['email' => 'org@example.com', 'wachtwoord' => 'password'])->assertRedirect($this->url('/dashboard'));
        $this->post($this->url('/logout'));

        $this->post($this->url('/login'), ['email' => 'admin@example.com', 'wachtwoord' => 'password'])->assertRedirect($this->url('/beheer'));

        // The organisator.* home sends a logged-in user to their own start page too.
        $this->actingAs($organisator)->get($this->url('/'))->assertRedirect('/dashboard');
        $this->actingAs($admin)->get($this->url('/'))->assertRedirect('/beheer');
    }

    public function test_admins_zien_de_commerciele_kant_niet(): void
    {
        $admin = $this->gebruiker('admin');

        foreach (['/dashboard', '/dashboard/evenementen', '/dashboard/account'] as $pad) {
            $this->actingAs($admin)->get($this->url($pad))->assertRedirect($this->url('/beheer'));
        }

        $this->actingAs($admin)->post($this->url('/dashboard/evenementen'), ['naam' => 'Eigen feest'])->assertForbidden();
        $this->actingAs($admin)->put($this->url('/dashboard/account'), ['voornaam' => 'X'])->assertForbidden();
        $this->assertSame(0, Evenement::count());

        // Nor anyone's evenement: an admin only opens or closes it from Beheer, without seeing or changing its data.
        $evenement = Evenement::factory()->create(['open' => true]);
        $this->actingAs($admin)->get($this->url("/dashboard/evenementen/{$evenement->id}"))->assertNotFound();
        $this->actingAs($admin)->delete($this->url("/dashboard/evenementen/{$evenement->id}"))->assertNotFound();
        $this->actingAs($admin)->post($this->url("/dashboard/evenementen/{$evenement->id}/tickets"), ['naam' => 'Gratis', 'prijs' => 0])->assertNotFound();
        $this->actingAs($admin)->post($this->url("/dashboard/evenementen/{$evenement->id}/categorieen"), ['naam' => 'Bier'])->assertNotFound();
        $this->assertNotNull($evenement->fresh());
        $this->assertSame(0, $evenement->tickets()->count());

        $this->actingAs($admin)->put($this->url("/beheer/evenementen/{$evenement->id}/open"), ['open' => false])->assertSessionHasNoErrors();
        $this->assertFalse($evenement->fresh()->open);
    }

    public function test_organisatoren_zien_beheer_niet(): void
    {
        $organisator = $this->gebruiker('organizator');

        $this->actingAs($organisator)->get($this->url('/beheer/statistieken'))->assertForbidden();
        $this->actingAs($organisator)->get($this->url('/dashboard/evenementen'))->assertOk();

        // Their own evenement opens, someone else's doesn't.
        $eigen = Evenement::factory()->create(['gebruiker' => $organisator->id]);
        $anders = Evenement::factory()->create();
        $this->actingAs($organisator)->get($this->url("/dashboard/evenementen/{$eigen->id}"))->assertOk();
        $this->actingAs($organisator)->get($this->url("/dashboard/evenementen/{$anders->id}"))->assertNotFound();
    }

    public function test_dashboard_gaat_naar_mijn_evenementen_met_alleen_eigen_evenementen(): void
    {
        $organisator = $this->gebruiker('organizator');
        Evenement::factory()->count(2)->create(['gebruiker' => $organisator->id]);
        // Someone else's evenement isn't in my lijst or kalender.
        Evenement::factory()->create();

        // The Overzicht became the kalender view of Mijn evenementen.
        $this->actingAs($organisator)->get($this->url('/dashboard'))->assertRedirect(route('evenementen'));

        $this->actingAs($organisator)->get($this->url('/dashboard/evenementen'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/Evenementen/index')
                ->has('evenementen', 2)
                ->has('evenementen.0', fn (Assert $e) => $e->hasAll(['id', 'naam', 'open', 'start_datum', 'eind_datum', 'code'])->etc())
            );
    }

    public function test_een_evenement_eindigt_later_dan_het_begint(): void
    {
        $organisator = $this->gebruiker('organizator');
        $maak = fn (string $eind) => $this->actingAs($organisator)->post($this->url('/dashboard/evenementen'), [
            'naam' => 'Feest', 'start_datum' => '2027-06-05T20:00', 'eind_datum' => $eind,
            'telefoon_betaling' => false, 'munten_terugstorten' => false, 'munt_prijs' => 1,
        ]);

        // An earlier day, an earlier time on the same day, and exactly the start.
        foreach (['2027-06-04T23:00', '2027-06-05T19:59', '2027-06-05T20:00'] as $eind) {
            $maak($eind)->assertSessionHasErrors(['eind_datum' => 'Het einde moet later zijn dan de start.']);
        }
        $this->assertSame(0, Evenement::count());

        $maak('2027-06-05T20:01')->assertSessionHasNoErrors();
        $this->assertSame(1, Evenement::count());
    }

    public function test_maximum_en_start_van_de_ticketverkoop_instellen_en_aanpassen(): void
    {
        $organisator = $this->gebruiker('organizator');
        $evenement = Evenement::factory()->create(['gebruiker' => $organisator->id, 'start_datum' => '2027-06-05 20:00']);
        $url = $this->url("/dashboard/evenementen/{$evenement->id}/tickets");
        $this->actingAs($organisator);

        $this->post($url, ['naam' => 'Dag', 'prijs' => 10, 'munten' => 0, 'max_per_bestelling' => 4, 'capaciteit' => 5, 'verkoop_start' => '2027-05-02T20:00'])->assertSessionHasNoErrors();
        $ticket = $evenement->tickets()->sole();
        $this->assertSame([5, '2027-05-02 20:00'], [$ticket->capaciteit, $ticket->verkoop_start->format('Y-m-d H:i')]);

        $this->put("{$url}/{$ticket->id}", ['max_per_bestelling' => 6, 'capaciteit' => 0, 'verkoop_start' => 'morgenavond?'])->assertSessionHasErrors([
            'capaciteit'    => 'Het maximum is minstens 1. Laat het leeg voor onbeperkt.',
            'verkoop_start' => 'Vul een geldige datum en tijd in voor de start van de verkoop.',
        ]);
        $this->put("{$url}/{$ticket->id}", ['max_per_bestelling' => 6, 'capaciteit' => 8])->assertSessionHasErrors('verkoop_start');
        $this->put("{$url}/{$ticket->id}", ['max_per_bestelling' => 6, 'capaciteit' => null, 'verkoop_start' => null])->assertSessionHasNoErrors();
        $this->assertSame([null, null], [$ticket->fresh()->capaciteit, $ticket->fresh()->verkoop_start]);

        // The sales start at the latest together with the evenement, when making and when changing a ticket type.
        $teLaat = ['verkoop_start' => 'De verkoop kan niet later starten dan het evenement.'];
        $this->post($url, ['naam' => 'Laat', 'prijs' => 10, 'munten' => 0, 'max_per_bestelling' => 4, 'verkoop_start' => '2027-06-05T20:01'])->assertSessionHasErrors($teLaat);
        $this->assertSame(1, $evenement->tickets()->count());
        $this->put("{$url}/{$ticket->id}", ['max_per_bestelling' => 6, 'capaciteit' => null, 'verkoop_start' => '2027-06-05T20:01'])->assertSessionHasErrors($teLaat);
        $this->put("{$url}/{$ticket->id}", ['max_per_bestelling' => 6, 'capaciteit' => null, 'verkoop_start' => '2027-06-05T20:00'])->assertSessionHasNoErrors();

        $ticket->gebruikers()->attach([$organisator->id, $this->gebruiker('gebruiker')->id]);
        $this->put("{$url}/{$ticket->id}", ['max_per_bestelling' => 6, 'capaciteit' => 1, 'verkoop_start' => null])
            ->assertSessionHasErrors(['capaciteit' => 'Er zijn er al 2 verkocht. Het maximum kan niet lager zijn.']);

        // Someone else's evenement.
        $this->actingAs($this->gebruiker('organizator'))->put("{$url}/{$ticket->id}", ['max_per_bestelling' => 6, 'capaciteit' => 8, 'verkoop_start' => null])->assertNotFound();
        $this->assertNull($ticket->fresh()->capaciteit);
    }

    public function test_een_organisator_verwijdert_alleen_eigen_ticket_types(): void
    {
        $organisator = $this->gebruiker('organizator');
        $eigen = Evenement::factory()->create(['gebruiker' => $organisator->id]);
        $eigenTicket = $eigen->tickets()->create(['naam' => 'Dag', 'prijs' => 10]);
        $anderTicket = Evenement::factory()->create()->tickets()->create(['naam' => 'VIP', 'prijs' => 50]);
        $this->actingAs($organisator);

        // Someone else's ticket type, through my own evenement.
        $this->delete($this->url("/dashboard/evenementen/{$eigen->id}/tickets/{$anderTicket->id}"))->assertNotFound();
        $this->assertNotNull($anderTicket->fresh());

        $this->delete($this->url("/dashboard/evenementen/{$eigen->id}/tickets/{$eigenTicket->id}"))->assertSessionHasNoErrors()->assertRedirect();
        $this->assertNull($eigenTicket->fresh());
    }

    public function test_account_gegevens_en_wachtwoord_wijzigen(): void
    {
        $organisator = $this->gebruiker('organizator', ['email' => 'org@example.com']);
        $this->gebruiker('gebruiker', ['email' => 'bezet@example.com']);

        $this->actingAs($organisator)->get($this->url('/dashboard/account'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/Account')
                ->where('gegevens.email', 'org@example.com')
                ->where('heeftWachtwoord', true)
                ->missing('gegevens.wachtwoord')
            );

        $this->actingAs($organisator)->put($this->url('/dashboard/account'), [
            'voornaam' => 'Sanne', 'tussenvoegsels' => 'de', 'achternaam' => 'Vries', 'email' => ' Sanne@Example.com ',
        ])->assertSessionHasNoErrors();
        $this->assertSame('sanne@example.com', $organisator->fresh()->email);

        $this->actingAs($organisator)->put($this->url('/dashboard/account'), [
            'voornaam' => 'Sanne', 'achternaam' => 'Vries', 'email' => 'bezet@example.com',
        ])->assertSessionHasErrors('email');

        $this->actingAs($organisator)->put($this->url('/dashboard/account/wachtwoord'), [
            'huidig_wachtwoord' => 'fout', 'wachtwoord' => 'nieuwwachtwoord', 'wachtwoord_confirmation' => 'nieuwwachtwoord',
        ])->assertSessionHasErrors('huidig_wachtwoord');

        $this->actingAs($organisator)->put($this->url('/dashboard/account/wachtwoord'), [
            'huidig_wachtwoord' => 'password', 'wachtwoord' => 'nieuwwachtwoord', 'wachtwoord_confirmation' => 'nieuwwachtwoord',
        ])->assertSessionHasNoErrors();
        $this->assertTrue(Hash::check('nieuwwachtwoord', $organisator->fresh()->wachtwoord));
    }

    private function gebruiker(string $rol, array $velden = []): Gebruiker
    {
        $gebruiker = Gebruiker::factory()->create($velden);
        $gebruiker->forceFill(['rol' => $rol])->save();

        return $gebruiker->fresh();
    }

    private function url(string $pad): string
    {
        // The organisator.* route group in routes/organisator.php.
        return 'http://organisator.' . parse_url(config('app.url'), PHP_URL_HOST) . $pad;
    }
}
