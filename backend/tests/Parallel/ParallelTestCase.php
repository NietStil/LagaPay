<?php

namespace Tests\Parallel;

use App\Models\Evenement;
use App\Models\Gebruiker;
use App\Models\Munt;
use App\Models\Opwaardering;
use App\Services\Mobiel\PortemonneeService;
use Illuminate\Foundation\Testing\DatabaseTruncation;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/**
 * Tests where several requests come in at the same moment, each in its own process with its own database connection.
 * Only on MariaDB (make test-parallel): SQLite ignores row locks, so there they are skipped.
 */
abstract class ParallelTestCase extends TestCase
{
    use DatabaseTruncation;

    /** Runs before anything is emptied: only ever touches a test database. */
    protected function beforeTruncatingDatabase(): void
    {
        if (! in_array(DB::getDriverName(), ['mysql', 'mariadb'], true) || ! extension_loaded('pcntl')) {
            $this->markTestSkipped('Heeft MariaDB nodig: make test-parallel.');
        }
        if (! str_contains(DB::getDatabaseName(), 'test')) {
            $this->markTestSkipped('Zou database [' . DB::getDatabaseName() . '] leegmaken; gebruik een testdatabase.');
        }
    }

    /**
     * Runs every job in its own process, all starting at the same moment.
     *
     * $vangnet = false turns off innodb_snapshot_isolation, with which MariaDB (11.6.2 and up) refuses to change a row that
     * someone else changed after we read it. That can hide a missing lock; older versions and MySQL don't have it.
     *
     * @param  array<callable(): mixed>  $jobs
     * @return array{gelukt: array, fouten: array<string>} what the jobs returned, and the errors of the ones that failed
     */
    protected function tegelijk(array $jobs, bool $vangnet = true): array
    {
        $map = sys_get_temp_dir() . '/parallel-' . uniqid();
        mkdir($map);
        $start = microtime(true) + 0.5;
        // A process can't share its database connection with another.
        DB::disconnect();

        $processen = [];
        foreach (array_values($jobs) as $nummer => $job) {
            $proces = pcntl_fork();

            if ($proces === 0) {
                try {
                    DB::reconnect();
                    DB::statement('SET SESSION innodb_snapshot_isolation = ' . ($vangnet ? 'ON' : 'OFF'));
                    usleep((int) max(0, ($start - microtime(true)) * 1_000_000));
                    $uitkomst = ['gelukt' => $job()];
                } catch (\Throwable $e) {
                    $uitkomst = ['fout' => class_basename($e) . ': ' . $e->getMessage()];
                }
                file_put_contents("{$map}/{$nummer}", json_encode($uitkomst, JSON_INVALID_UTF8_SUBSTITUTE));
                // Not exit: that would let PHPUnit finish the test run in this process too.
                posix_kill(getmypid(), SIGKILL);
            }
            $processen[] = $proces;
        }
        foreach ($processen as $proces) {
            pcntl_waitpid($proces, $status);
        }

        $resultaat = ['gelukt' => [], 'fouten' => []];
        foreach (array_keys($processen) as $nummer) {
            $uitkomst = json_decode((string) @file_get_contents("{$map}/{$nummer}"), true) ?? ['fout' => 'Proces gaf geen antwoord.'];
            array_key_exists('gelukt', $uitkomst) ? $resultaat['gelukt'][] = $uitkomst['gelukt'] : $resultaat['fouten'][] = $uitkomst['fout'];
            @unlink("{$map}/{$nummer}");
        }
        rmdir($map);

        return $resultaat;
    }

    /** The wallet has one row, this saldo, and its transacties add up to it. */
    protected function assertSaldo(int $saldo, Gebruiker $gebruiker, Evenement $evenement): void
    {
        $rijen = Munt::where('gebruiker_id', $gebruiker->id)->where('evenement_id', $evenement->id)->get();

        $this->assertCount(1, $rijen, 'Een wallet hoort precies een rij te hebben.');
        $this->assertSame($saldo, $rijen[0]->hoeveelheid);
        $this->assertSame($saldo, app(PortemonneeService::class)->somTransacties($rijen[0]));
    }

    protected function evenement(): Evenement
    {
        return Evenement::factory()->create(['open' => true, 'heeft_tickets' => false, 'munt_prijs' => 1]);
    }

    protected function deelnemer(Evenement $evenement, int $munten = 0): Gebruiker
    {
        $gebruiker = Gebruiker::factory()->create();
        $evenement->deelnemers()->attach($gebruiker->id);

        if ($munten > 0) {
            app(PortemonneeService::class)->boek($gebruiker, $evenement, null, 'opwaardering', $munten);
        }

        return $gebruiker;
    }

    protected function opwaardering(Gebruiker $gebruiker, Evenement $evenement, string $mollieId, int $munten = 10): Opwaardering
    {
        return Opwaardering::factory()->create([
            'gebruiker_id' => $gebruiker->id, 'evenement_id' => $evenement->id, 'mollie_id' => $mollieId,
            'status' => 'open', 'munten' => $munten, 'amount' => $munten, 'created_at' => now()->subMinutes(5),
        ]);
    }

    /** Mollie gives this status for every payment of 10 euros. */
    protected function mollieZegt(string $status): void
    {
        Http::fake(['api.mollie.com/v2/payments/*' => fn ($request) => Http::response([
            'id' => basename($request->url()), 'status' => $status, 'method' => 'ideal', 'amount' => ['currency' => 'EUR', 'value' => '10.00'],
        ])]);
    }
}
