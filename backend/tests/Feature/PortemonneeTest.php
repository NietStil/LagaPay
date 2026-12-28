<?php

namespace Tests\Feature;

use App\Models\Evenement;
use App\Models\Gebruiker;
use App\Models\Groep;
use App\Models\Munt;
use App\Models\Transactie;
use App\Services\Mobiel\PortemonneeService;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Log;
use Tests\TestCase;

/** The wallets (munten). Run like MobielApiTest (sqlite or a test database). */
class PortemonneeTest extends TestCase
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

    public function test_een_rij_per_persoonlijke_wallet(): void
    {
        $lisa = Gebruiker::factory()->create();
        [$feest, $ander] = Evenement::factory()->count(2)->create();

        Munt::factory()->create(['gebruiker_id' => $lisa->id, 'evenement_id' => $feest->id]);
        // Another evenement is another wallet.
        Munt::factory()->create(['gebruiker_id' => $lisa->id, 'evenement_id' => $ander->id]);

        $this->expectException(UniqueConstraintViolationException::class);
        Munt::factory()->create(['gebruiker_id' => $lisa->id, 'evenement_id' => $feest->id]);
    }

    public function test_een_rij_per_groep_wallet(): void
    {
        $groep = Groep::factory()->create();
        $wallet = ['gebruiker_id' => null, 'groep_id' => $groep->id, 'evenement_id' => $groep->evenement_id];

        Munt::factory()->create($wallet);

        $this->expectException(UniqueConstraintViolationException::class);
        Munt::factory()->create($wallet);
    }

    public function test_boeken_maakt_de_wallet_en_telt_op(): void
    {
        Log::spy();
        $lisa = Gebruiker::factory()->create();
        $groep = Groep::factory()->create();
        $evenement = $groep->evenement;

        $this->boek($lisa, $evenement, null, 'opwaardering', 10);
        $uitgave = $this->boek($lisa, $evenement, null, 'uitgave', 4);
        $this->boek($lisa, $evenement, $groep, 'opwaardering', 25);

        $this->assertDatabaseCount('munten', 2);
        $this->assertDatabaseHas('munten', ['gebruiker_id' => $lisa->id, 'groep_id' => null, 'hoeveelheid' => 6, 'laatste_transactie' => $uitgave->id]);
        $this->assertDatabaseHas('munten', ['gebruiker_id' => null, 'groep_id' => $groep->id, 'hoeveelheid' => 25]);
        $this->assertSame(6, app(PortemonneeService::class)->somTransacties(Munt::where('gebruiker_id', $lisa->id)->sole()));
        $this->assertSame(25, app(PortemonneeService::class)->somTransacties(Munt::where('groep_id', $groep->id)->sole()));
        Log::shouldNotHaveReceived('critical');
    }

    public function test_verkeerd_saldo_wordt_gemeld_maar_de_boeking_gaat_door(): void
    {
        Log::spy();
        $lisa = Gebruiker::factory()->create();
        $evenement = Evenement::factory()->create();
        $this->boek($lisa, $evenement, null, 'opwaardering', 10);

        // Someone changes the saldo straight in the database.
        Munt::where('gebruiker_id', $lisa->id)->update(['hoeveelheid' => 50]);
        $this->boek($lisa, $evenement, null, 'uitgave', 4);

        $this->assertDatabaseHas('munten', ['gebruiker_id' => $lisa->id, 'hoeveelheid' => 46]);
        Log::shouldHaveReceived('critical')->once()->withArgs(
            fn (string $melding, array $context) => $context['saldo'] === 46 && $context['som'] === 6,
        );
    }

    private function boek(Gebruiker $gebruiker, Evenement $evenement, ?Groep $groep, string $type, int $munten): Transactie
    {
        return app(PortemonneeService::class)->boek($gebruiker, $evenement, $groep, $type, $munten);
    }
}
