<?php

namespace Tests\Feature;

use App\Models\Evenement;
use App\Models\Gebruiker;
use App\Models\Kaart;
use App\Models\Link;
use App\Models\Munt;
use App\Models\MuntOverdracht;
use App\Models\Transactie;
use App\Services\Account\AccountVerwijderService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Tests\TestCase;

/**
 * Deleting an account (DELETE /profiel), see AccountVerwijderService.
 *
 * Inside the docker container pass the sqlite connection explicitly (see MobielApiTest):
 *   docker exec -e DB_CONNECTION=sqlite -e DB_DATABASE=:memory: laravel-app php artisan test --filter=AccountVerwijderenTest
 */
class AccountVerwijderenTest extends TestCase
{
    use RefreshDatabase;

    private string $opslag;

    protected function setUp(): void
    {
        parent::setUp();

        // The deletion log goes to a temporary storage folder, never the real one.
        $this->opslag = sys_get_temp_dir() . '/lagapay-test-' . uniqid();
        File::ensureDirectoryExists($this->opslag . '/app/private');
        $this->app->useStoragePath($this->opslag);
    }

    protected function tearDown(): void
    {
        File::deleteDirectory($this->opslag);

        parent::tearDown();
    }

    /** Refuses to wipe a database that is not clearly meant for tests. */
    protected function beforeRefreshingDatabase(): void
    {
        $verbinding = config('database.default');
        $database = (string) config("database.connections.{$verbinding}.database");

        if (config("database.connections.{$verbinding}.driver") !== 'sqlite' && ! str_contains($database, 'test')) {
            $this->markTestSkipped("RefreshDatabase zou database [{$database}] leegmaken; gebruik sqlite of een testdatabase.");
        }
    }

    public function test_verwijderen_anonimiseert_en_ruimt_op(): void
    {
        $lisa = Gebruiker::factory()->create(['voornaam' => 'Lisa', 'email' => 'lisa@example.com', 'google_id' => 'g-123']);
        $token = $lisa->createToken('app')->plainTextToken;
        $evenement = $this->evenement();
        $this->deelnemer($lisa, $evenement);
        Kaart::factory()->tijdelijkVoor($evenement)->create(['gebruiker_id' => $lisa->id]);
        $transactie = Transactie::factory()->create(['gebruiker_id' => $lisa->id, 'evenement_id' => $evenement->id]);
        [$link] = Link::geheim(Link::MUNTEN, 20, 10);
        MuntOverdracht::create(['link_id' => $link->id, 'evenement_id' => $evenement->id, 'van_gebruiker_id' => $lisa->id, 'hoeveelheid' => 5]);

        $this->withToken($token)->deleteJson($this->url('/profiel'), ['wachtwoord' => 'password'])
            ->assertOk()
            ->assertJsonPath('message', 'Je account is verwijderd.');

        $lisa->refresh();
        $this->assertSame('Verwijderde', $lisa->voornaam);
        $this->assertSame("verwijderd-{$lisa->id}@lagapay.invalid", $lisa->email);
        $this->assertNull($lisa->wachtwoord);
        $this->assertNull($lisa->google_id);
        $this->assertNotNull($lisa->verwijderd_op);

        $this->assertSame(0, $lisa->tokens()->count());
        $this->assertDatabaseMissing('kaart_koppelingen', ['gebruiker_id' => $lisa->id]);
        $this->assertDatabaseMissing('gebruiker_evenement', ['gebruiker_id' => $lisa->id]);
        $this->assertNotNull($link->refresh()->ingetrokken_op);
        // The books stay.
        $this->assertDatabaseHas('transacties', ['id' => $transactie->id, 'gebruiker_id' => $lisa->id]);
        // The email address is free for a new account.
        $this->assertFalse(Gebruiker::where('email', 'lisa@example.com')->exists());

        $this->assertSame([$lisa->id], app(AccountVerwijderService::class)->gelogdeIds());
    }

    public function test_wachtwoord_is_verplicht_en_moet_kloppen(): void
    {
        $lisa = Gebruiker::factory()->create();
        $token = $lisa->createToken('app')->plainTextToken;

        $this->withToken($token)->deleteJson($this->url('/profiel'))
            ->assertUnprocessable()->assertJsonPath('errors.wachtwoord.0', 'Vul je wachtwoord in.');
        $this->withToken($token)->deleteJson($this->url('/profiel'), ['wachtwoord' => 'fout'])
            ->assertUnprocessable()->assertJsonPath('errors.wachtwoord.0', 'Het wachtwoord is onjuist.');

        $this->assertNull($lisa->refresh()->verwijderd_op);
        $this->assertSame([], app(AccountVerwijderService::class)->gelogdeIds());
    }

    public function test_google_account_zonder_wachtwoord(): void
    {
        $lisa = Gebruiker::factory()->create(['wachtwoord' => null, 'google_id' => 'g-1']);

        $this->withToken($lisa->createToken('app')->plainTextToken)->deleteJson($this->url('/profiel'))->assertOk();

        $this->assertNotNull($lisa->refresh()->verwijderd_op);
    }

    public function test_ook_met_munten_over(): void
    {
        $lisa = Gebruiker::factory()->create();
        $evenement = $this->evenement();
        Munt::factory()->create(['gebruiker_id' => $lisa->id, 'evenement_id' => $evenement->id, 'groep_id' => null, 'hoeveelheid' => 3]);

        $this->withToken($lisa->createToken('app')->plainTextToken)->deleteJson($this->url('/profiel'), ['wachtwoord' => 'password'])
            ->assertOk();

        $this->assertNotNull($lisa->refresh()->verwijderd_op);
    }

    public function test_niet_als_organisator(): void
    {
        $lisa = Gebruiker::factory()->create();
        $this->evenement(['gebruiker' => $lisa->id]);

        $this->withToken($lisa->createToken('app')->plainTextToken)->deleteJson($this->url('/profiel'), ['wachtwoord' => 'password'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('account');

        $this->assertNull($lisa->refresh()->verwijderd_op);
    }

    public function test_herhalen_na_backup(): void
    {
        $lisa = Gebruiker::factory()->create(['voornaam' => 'Lisa', 'email' => 'lisa@example.com']);
        $bram = Gebruiker::factory()->create(['voornaam' => 'Bram']);
        app(AccountVerwijderService::class)->verwijder($lisa);

        // An older backup is restored: Lisa is back as she was.
        DB::table('gebruikers')->where('id', $lisa->id)->update(['voornaam' => 'Lisa', 'email' => 'lisa@example.com', 'verwijderd_op' => null]);

        $this->artisan('gebruikers:verwijderingen-herhalen')
            ->expectsOutput("1 account(s) opnieuw verwijderd: {$lisa->id}")
            ->assertSuccessful();

        $this->assertSame('Verwijderde', $lisa->refresh()->voornaam);
        $this->assertSame('Bram', $bram->refresh()->voornaam);

        $this->artisan('gebruikers:verwijderingen-herhalen')
            ->expectsOutput('Alle verwijderde accounts waren al verwijderd.')
            ->assertSuccessful();
    }

    public function test_verwijderen_op_de_website(): void
    {
        $lisa = Gebruiker::factory()->create();
        $web = fn (string $pad) => 'http://' . parse_url(config('app.url'), PHP_URL_HOST) . $pad;

        $this->actingAs($lisa)->delete($web('/account'), ['wachtwoord' => 'fout'])
            ->assertSessionHasErrors(['wachtwoord' => 'Het wachtwoord is onjuist.']);
        $this->assertNull($lisa->refresh()->verwijderd_op);

        $this->actingAs($lisa)->delete($web('/account'), ['wachtwoord' => 'password'])
            ->assertRedirect(route('web.login'))
            ->assertSessionHas('status', 'Je account is verwijderd.');

        $this->assertNotNull($lisa->refresh()->verwijderd_op);
        $this->assertGuest();
    }

    private function url(string $pad): string
    {
        return 'http://api.' . parse_url(env('APP_URL', 'localhost'), PHP_URL_HOST) . $pad;
    }

    private function evenement(array $attributen = []): Evenement
    {
        return Evenement::factory()->create($attributen + ['open' => true, 'heeft_tickets' => false, 'munt_prijs' => 2.25]);
    }

    private function deelnemer(Gebruiker $gebruiker, Evenement $evenement): void
    {
        DB::table('gebruiker_evenement')->insert([
            'gebruiker_id' => $gebruiker->id,
            'evenement_id' => $evenement->id,
            'geblokkeerd'  => false,
            'created_at'   => now(),
            'updated_at'   => now(),
        ]);
    }
}
