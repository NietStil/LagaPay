<?php

namespace Tests\Feature;

use App\Models\Evenement;
use App\Models\Gebruiker;
use App\Models\Groep;
use App\Models\Opwaardering;
use App\Models\Terminal;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

/**
 * The beheer pages on organisator.*\/beheer (routes/organisator.php, Beheer\BeheerController, AlleenAdmin middleware).
 */
class BeheerPaginasTest extends TestCase
{
    use RefreshDatabase;

    private const PAGINAS = ['statistieken', 'gebruikers', 'groepen', 'evenementen', 'instellingen'];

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

    public function test_gasten_moeten_eerst_inloggen(): void
    {
        $this->get($this->url('/beheer/statistieken'))->assertRedirect($this->url('/login'));
    }

    public function test_alleen_admins_komen_binnen(): void
    {
        $gebruiker = $this->gebruiker('gebruiker');
        $organisator = $this->gebruiker('organizator');

        foreach (self::PAGINAS as $pagina) {
            // A normal account has no dashboard at all (HeeftWebToegang), an organisator no beheer pages.
            $this->actingAs($gebruiker)->get($this->url("/beheer/{$pagina}"))->assertStatus(401);
            $this->actingAs($organisator)->get($this->url("/beheer/{$pagina}"))->assertForbidden();
        }

        $evenement = Evenement::factory()->create(['open' => true]);
        $this->actingAs($organisator)->put($this->url("/beheer/evenementen/{$evenement->id}/open"), ['open' => false])->assertForbidden();
        $this->actingAs($organisator)->put($this->url("/beheer/gebruikers/{$gebruiker->id}/rol"), ['rol' => 'admin'])->assertForbidden();
        $this->actingAs($organisator)->post($this->url('/beheer/rollen'), ['email' => $organisator->email, 'rol' => 'admin'])->assertForbidden();

        $this->assertTrue($evenement->fresh()->open);
        $this->assertSame('gebruiker', $gebruiker->fresh()->rol);
        $this->assertSame('organizator', $organisator->fresh()->rol);
    }

    public function test_admin_ziet_elke_pagina(): void
    {
        $admin = $this->gebruiker('admin');

        $this->actingAs($admin)->get($this->url('/beheer'))->assertRedirect('/beheer/statistieken');

        $componenten = [
            'statistieken' => 'Beheer/Statistieken',
            'gebruikers'   => 'Beheer/Gebruikers',
            'groepen'      => 'Beheer/Groepen',
            'evenementen'  => 'Beheer/Evenementen',
            'instellingen' => 'Beheer/Instellingen',
        ];

        foreach ($componenten as $pagina => $component) {
            $this->actingAs($admin)->get($this->url("/beheer/{$pagina}"))
                ->assertOk()
                ->assertInertia(fn (Assert $page) => $page->component($component));
        }
    }

    public function test_statistieken_tellen_gebruikers_evenementen_en_geld(): void
    {
        $admin = $this->gebruiker('admin');
        $organisator = $this->gebruiker('organizator');
        $this->gebruiker('gebruiker', ['verwijderd_op' => now()]);

        $open = Evenement::factory()->create(['open' => true, 'gebruiker' => $organisator->id, 'start_datum' => now()->subDay()]);
        $gepland = Evenement::factory()->create(['open' => true, 'gebruiker' => $organisator->id, 'start_datum' => now()->addWeek()]);
        Evenement::factory()->create(['open' => false, 'gebruiker' => $organisator->id]);
        Groep::factory()->create(['evenement_id' => $open->id]);

        Opwaardering::factory()->create(['evenement_id' => $open->id, 'status' => 'paid', 'amount' => 20]);
        Opwaardering::factory()->create(['evenement_id' => $open->id, 'status' => 'paid', 'amount' => 5.5]);
        Opwaardering::factory()->create(['evenement_id' => $open->id, 'status' => 'failed', 'amount' => 100]);

        $this->actingAs($admin)->get($this->url('/beheer/statistieken'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Beheer/Statistieken')
                ->where('totalen.admins', 1)
                ->where('totalen.organisatoren', 1)
                ->where('totalen.verwijderd', 1)
                ->where('totalen.evenementen', 3)
                // Open but not started yet counts as gepland, not open.
                ->where('totalen.evenementen_open', 1)
                ->where('totalen.evenementen_gepland', 1)
                ->where('totalen.groepen', 1)
                ->where('totalen.opwaarderingen', 2)
                ->where('totalen.opgewaardeerd_euro', 25.5)
                // New accounts get created_at (Gebruiker::booted), so they count as recent.
                ->where('recent.gebruikers_7', fn ($aantal) => $aantal >= 3)
                ->has('perEvenement', 3)
                // Open first, then gepland, then gesloten.
                ->where('perEvenement.0.id', $open->id)
                ->where('perEvenement.1.id', $gepland->id)
                ->where('perEvenement.0.organisator.id', $organisator->id)
                ->where('perEvenement.0.groepen_count', 1)
            );
    }

    public function test_gebruikers_zoeken_en_verwijderde_accounts_markeren(): void
    {
        $admin = $this->gebruiker('admin');
        $this->gebruiker('gebruiker', ['voornaam' => 'Lisa', 'email' => 'lisa@example.com']);
        $verwijderd = $this->gebruiker('gebruiker', [
            'voornaam' => 'Verwijderde', 'achternaam' => 'gebruiker', 'email' => 'verwijderd-9@lagapay.invalid', 'verwijderd_op' => now(),
        ]);

        $this->actingAs($admin)->get($this->url('/beheer/gebruikers?zoek=lisa'))
            ->assertInertia(fn (Assert $page) => $page
                ->has('gebruikers.data', 1)
                ->where('gebruikers.data.0.email', 'lisa@example.com')
                ->where('gebruikers.data.0.verwijderd_op', null)
            );

        $this->actingAs($admin)->get($this->url('/beheer/gebruikers?status=verwijderd'))
            ->assertInertia(fn (Assert $page) => $page
                ->has('gebruikers.data', 1)
                ->where('gebruikers.data.0.id', $verwijderd->id)
                ->where('gebruikers.data.0.verwijderd_op', fn ($op) => $op !== null)
            );

        $this->actingAs($admin)->get($this->url('/beheer/gebruikers?rol=admin'))
            ->assertInertia(fn (Assert $page) => $page->has('gebruikers.data', 1)->where('gebruikers.data.0.id', $admin->id));
    }

    public function test_groepen_en_evenementen_van_iedereen(): void
    {
        $admin = $this->gebruiker('admin');
        $evenement = Evenement::factory()->create(['naam' => 'Zomerfeest']);
        Evenement::factory()->create(['naam' => 'Winterjam']);
        $groep = Groep::factory()->create(['naam' => 'De Vrienden', 'evenement_id' => $evenement->id]);
        $groep->gebruikers()->attach($this->gebruiker('gebruiker')->id);

        $this->actingAs($admin)->get($this->url('/beheer/evenementen'))
            ->assertInertia(fn (Assert $page) => $page->has('evenementen', 2));

        $this->actingAs($admin)->get($this->url('/beheer/evenementen?zoek=zomer'))
            ->assertInertia(fn (Assert $page) => $page->has('evenementen', 1)->where('evenementen.0.naam', 'Zomerfeest'));

        $this->actingAs($admin)->get($this->url('/beheer/groepen?zoek=zomer'))
            ->assertInertia(fn (Assert $page) => $page
                ->has('groepen.data', 1)
                ->where('groepen.data.0.naam', 'De Vrienden')
                ->where('groepen.data.0.evenement.naam', 'Zomerfeest')
                ->where('groepen.data.0.gebruikers_count', 1)
            );
    }

    public function test_admin_wijzigt_rollen(): void
    {
        $admin = $this->gebruiker('admin');
        $lisa = $this->gebruiker('gebruiker', ['email' => 'lisa@example.com']);
        $tom = $this->gebruiker('organizator');

        $this->actingAs($admin)->put($this->url("/beheer/gebruikers/{$tom->id}/rol"), ['rol' => 'gebruiker'])->assertSessionHasNoErrors();
        $this->assertSame('gebruiker', $tom->fresh()->rol);

        $this->actingAs($admin)->post($this->url('/beheer/rollen'), ['email' => 'lisa@example.com', 'rol' => 'organizator'])->assertSessionHasNoErrors();
        $this->assertSame('organizator', $lisa->fresh()->rol);

        $this->actingAs($admin)->post($this->url('/beheer/rollen'), ['email' => 'niemand@example.com', 'rol' => 'admin'])->assertSessionHasErrors('email');
        $this->actingAs($admin)->put($this->url("/beheer/gebruikers/{$lisa->id}/rol"), ['rol' => 'baas'])->assertSessionHasErrors('rol');
    }

    public function test_eigen_rol_en_verwijderde_accounts_staan_vast(): void
    {
        $admin = $this->gebruiker('admin');
        $verwijderd = $this->gebruiker('gebruiker', ['verwijderd_op' => now()]);

        $this->actingAs($admin)->put($this->url("/beheer/gebruikers/{$admin->id}/rol"), ['rol' => 'gebruiker'])->assertSessionHasErrors('rol');
        $this->actingAs($admin)->put($this->url("/beheer/gebruikers/{$verwijderd->id}/rol"), ['rol' => 'admin'])->assertSessionHasErrors('rol');
        $this->actingAs($admin)->post($this->url('/beheer/rollen'), ['email' => $verwijderd->email, 'rol' => 'admin'])->assertSessionHasErrors('email');

        $this->assertSame('admin', $admin->fresh()->rol);
        $this->assertSame('gebruiker', $verwijderd->fresh()->rol);
    }

    public function test_admin_opent_en_sluit_elk_evenement(): void
    {
        $admin = $this->gebruiker('admin');
        $evenement = Evenement::factory()->create(['open' => true]);
        $terminal = Terminal::create(['evenement_id' => $evenement->id, 'user_id' => $this->gebruiker('gebruiker')->id, 'actief' => true]);

        $this->actingAs($admin)->put($this->url("/beheer/evenementen/{$evenement->id}/open"), ['open' => false])->assertSessionHasNoErrors();
        $this->assertFalse($evenement->fresh()->open);
        // Closing logs the terminals out (Evenement::booted).
        $this->assertFalse((bool) $terminal->fresh()->actief);

        $this->actingAs($admin)->put($this->url("/beheer/evenementen/{$evenement->id}/open"), ['open' => true])->assertSessionHasNoErrors();
        $this->assertTrue($evenement->fresh()->open);
    }

    private function gebruiker(string $rol, array $velden = []): Gebruiker
    {
        $gebruiker = Gebruiker::factory()->create(array_intersect_key($velden, array_flip(['voornaam', 'achternaam', 'email'])));
        $gebruiker->forceFill(['rol' => $rol] + array_diff_key($velden, array_flip(['voornaam', 'achternaam', 'email'])))->save();

        return $gebruiker->fresh();
    }

    private function url(string $pad): string
    {
        // The organisator.* route group in routes/organisator.php.
        return 'http://organisator.' . parse_url(config('app.url'), PHP_URL_HOST) . $pad;
    }
}
