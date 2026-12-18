<?php

namespace Tests\Feature;

use App\Models\Evenement;
use App\Models\Gebruiker;
use App\Models\Opwaardering;
use App\Models\Transactie;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

/**
 * organisator.* has one login and two sides: organisatoren get the commercial side (Overzicht, Mijn evenementen,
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

    public function test_overzicht_telt_alleen_eigen_evenementen(): void
    {
        $organisator = $this->gebruiker('organizator');
        $eigen = Evenement::factory()->create(['gebruiker' => $organisator->id, 'open' => true, 'start_datum' => now()->subDay()]);
        Evenement::factory()->create(['gebruiker' => $organisator->id, 'open' => true, 'start_datum' => now()->addWeek()]);
        Evenement::factory()->create(['gebruiker' => $organisator->id, 'open' => false]);
        $anders = Evenement::factory()->create(['open' => true]);

        $eigen->deelnemers()->attach($this->gebruiker('gebruiker')->id);
        Opwaardering::factory()->create(['evenement_id' => $eigen->id, 'status' => 'paid', 'amount' => 12.5]);
        Opwaardering::factory()->create(['evenement_id' => $eigen->id, 'status' => 'failed', 'amount' => 40]);
        Opwaardering::factory()->create(['evenement_id' => $anders->id, 'status' => 'paid', 'amount' => 99]);
        Transactie::factory()->create(['evenement_id' => $eigen->id, 'type' => 'uitgave', 'hoeveelheid' => 7]);
        Transactie::factory()->create(['evenement_id' => $anders->id, 'type' => 'uitgave', 'hoeveelheid' => 50]);

        $this->actingAs($organisator)->get($this->url('/dashboard'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard/Overzicht')
                ->where('totalen.evenementen', 3)
                // Open but not started yet counts as gepland.
                ->where('totalen.evenementen_open', 1)
                ->where('totalen.evenementen_gepland', 1)
                ->where('totalen.deelnemers', 1)
                ->where('totalen.opgewaardeerd', 12.5)
                ->where('totalen.uitgegeven', 7)
                ->has('evenementen', 3)
            );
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
