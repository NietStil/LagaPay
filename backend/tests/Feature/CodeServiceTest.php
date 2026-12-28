<?php

namespace Tests\Feature;

use App\Models\Link;
use App\Services\CodeService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** The codes in links and tickets. Run like MobielApiTest (sqlite or a test database). */
class CodeServiceTest extends TestCase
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

    /** With the same seed mt_rand repeats itself, so a code made with it would too. */
    public function test_codes_zijn_niet_te_voorspellen(): void
    {
        mt_srand(1);
        $eerste = CodeService::uniekeCode(Link::class, 20);
        mt_srand(1);
        $tweede = CodeService::uniekeCode(Link::class, 20);
        mt_srand();

        $this->assertMatchesRegularExpression('/^[A-Za-z0-9_-]{20}$/', $eerste);
        $this->assertNotSame($eerste, $tweede);
    }
}
