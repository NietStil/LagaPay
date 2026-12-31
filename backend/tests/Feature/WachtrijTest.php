<?php

namespace Tests\Feature;

use App\Models\Evenement;
use App\Models\Gebruiker;
use App\Models\GekochtTicket;
use App\Models\Ticket;
use App\Models\WachtrijPlek;
use App\Services\Evenementen\TicketService;
use App\Services\Mobiel\BetaalService;
use App\Services\Mobiel\Exceptions\BestellingGeweigerd;
use App\Services\Mobiel\TicketOverzichtService;
use App\Services\Mobiel\WachtrijService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/** The queue for tickets: who gets their turn, and that nobody can buy a ticket that isn't there. */
class WachtrijTest extends TestCase
{
    use RefreshDatabase;

    private Evenement $evenement;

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
        config(['lagapay.is_local' => true]);
        $this->travelTo('2027-05-01 12:00:00');
        $this->evenement = Evenement::factory()->create(['open' => true, 'start_datum' => '2027-06-01 20:00', 'eind_datum' => '2027-06-02 02:00']);
    }

    public function test_het_krapste_ticket_bepaalt_hoeveel_mensen_tegelijk_kiezen(): void
    {
        // 20 / 5 = 4 people, 100 / 10 = 10 people: so 4.
        $een = $this->ticket(20, 5);
        $twee = $this->ticket(100, 10);
        $mensen = $this->sluitAan(6);

        $this->assertSame(['kiest', 'kiest', 'kiest', 'kiest', 'wacht', 'wacht'], $this->statussen($mensen));
        $this->assertSame([['id' => $een->id, 'max' => 5], ['id' => $twee->id, 'max' => 10]], $this->mijn($mensen[0])['tickets']);
        $this->assertSame([1, 2], [$this->mijn($mensen[4])['plaats'], $this->mijn($mensen[5])['plaats']]);

        // One buys 1 of the first type: 4 are free again, so the next gets those 4 and nobody else comes in.
        $this->koop($mensen[0], [$een->id => 1]);
        $this->assertSame([null, 'kiest', 'kiest', 'kiest', 'kiest', 'wacht'], $this->statussen($mensen));
        $this->assertSame(4, $this->mijn($mensen[4])['tickets'][0]['max']);
        $this->assertSame(10, $this->mijn($mensen[4])['tickets'][1]['max']);
    }

    public function test_minder_over_dan_het_maximum_gaat_naar_de_volgende(): void
    {
        $een = $this->ticket(23, 5);
        $this->ticket(100, 10);
        $mensen = $this->sluitAan(6);

        $this->assertSame(['kiest', 'kiest', 'kiest', 'kiest', 'kiest', 'wacht'], $this->statussen($mensen));
        $this->assertSame(3, $this->mijn($mensen[4])['tickets'][0]['max']);
        $this->assertGeweigerd('Je kunt nu maximaal 3 van ' . $een->naam . ' kopen.', fn () => $this->koop($mensen[4], [$een->id => 4]));
        $this->koop($mensen[4], [$een->id => 3]);
        $this->assertSame('wacht', $this->mijn($mensen[5])['status']);
    }

    public function test_uitverkocht_telt_niet_meer_mee_en_dan_is_het_volgende_ticket_krapst(): void
    {
        $een = $this->ticket(5, 5);
        $twee = $this->ticket(30, 10);
        $mensen = $this->sluitAan(6);
        $this->assertSame(['kiest', 'wacht', 'wacht', 'wacht', 'wacht', 'wacht'], $this->statussen($mensen));

        // All of the first type held, but not sold: the rest waits. Sold: 30 / 10 = 3 people.
        $this->koop($mensen[0], [$een->id => 5]);
        $this->assertSame([null, 'kiest', 'kiest', 'kiest', 'wacht', 'wacht'], $this->statussen($mensen));
        $this->assertSame([['id' => $twee->id, 'max' => 10]], $this->mijn($mensen[1])['tickets']);

        // Everything sold: whoever waits is out, and nobody can join.
        foreach ([1, 2, 3] as $i) {
            $this->koop($mensen[$i], [$twee->id => 10]);
        }
        $this->assertSame(array_fill(0, 6, null), $this->statussen($mensen));
        $this->expectExceptionMessage('Alle tickets zijn uitverkocht.');
        $this->wachtrij()->sluitAan($mensen[5], $this->evenement);
    }

    public function test_hoeveel_er_over_zijn_zie_je_alleen_bij_de_laatste_en_als_je_aan_de_beurt_bent(): void
    {
        $een = $this->ticket(8, 5);
        $overzicht = fn (Gebruiker $ik) => app(TicketOverzichtService::class)->evenementTickets($ik, $this->evenement)['tickets'][0];
        $kijker = Gebruiker::factory()->create();

        [$eerste, $tweede, $wachtend] = $this->sluitAan(3)->all();

        // Exactly the maximum held: nothing about how many there are. Fewer: the last 3.
        $this->assertSame([5, null], [$overzicht($eerste)['max'], $overzicht($eerste)['over']]);
        $this->assertSame([3, 3], [$overzicht($tweede)['max'], $overzicht($tweede)['over']]);

        // Waiting, or not in the queue: never, only whether it's sold out.
        foreach ([$wachtend, $kijker] as $ik) {
            $this->assertSame([null, null, false], [$overzicht($ik)['max'], $overzicht($ik)['over'], $overzicht($ik)['uitverkocht']]);
        }
        $this->koop($eerste, [$een->id => 5]);
        $this->koop($tweede, [$een->id => 3]);
        $this->assertSame([null, true], [$overzicht($kijker)['over'], $overzicht($kijker)['uitverkocht']]);
    }

    public function test_onbeperkte_tickets_houden_niemand_tegen(): void
    {
        $this->ticket(null, 10);
        $mensen = $this->sluitAan(30);
        $this->assertSame(array_fill(0, 30, 'kiest'), $this->statussen($mensen));
    }

    public function test_na_tien_minuten_is_de_beurt_voorbij_en_mag_de_volgende(): void
    {
        $een = $this->ticket(5, 5);
        [$ik, $volgende] = $this->sluitAan(2)->all();
        $this->assertSame(600, $this->mijn($ik)['seconden_over']);

        // The time doesn't start again when I look or join again; what I chose doesn't matter until I pay.
        $this->travelTo('2027-05-01 12:09:59');
        $this->assertSame(1, $this->wachtrij()->sluitAan($ik, $this->evenement)['seconden_over']);
        $this->assertSame('wacht', $this->mijn($volgende)['status']);

        $this->travelTo('2027-05-01 12:10:00');
        $this->assertGeweigerd('Je bent niet aan de beurt', fn () => $this->koop($ik, [$een->id => 1]));
        // Everyone who waits shares one look at the tickets for 2 seconds.
        $this->travelTo('2027-05-01 12:10:02');
        $this->assertSame('kiest', $this->mijn($volgende)['status']);
        $this->assertNull($this->mijn($ik));

        // Again: at the back.
        $this->assertSame(['status' => 'wacht', 'plaats' => 1, 'vraag_over' => 5], $this->wachtrij()->sluitAan($ik, $this->evenement));
        $this->koop($volgende, [$een->id => 5]);
        $this->assertSame(5, GekochtTicket::count());
    }

    public function test_wie_weg_is_wordt_overgeslagen_en_verliest_na_tien_minuten_zijn_plek(): void
    {
        $een = $this->ticket(2, 2);
        [$koper, $weg, $terug, $blijver] = $this->sluitAan(4)->all();

        // 30 seconds later only the last one is still there: the two before are skipped.
        $this->travelTo('2027-05-01 12:00:30');
        $this->wachtrij()->verlaat($koper, $this->evenement);
        $this->assertSame('kiest', $this->mijn($blijver)['status']);

        // Back within ten minutes: still in front of whoever joined later. After ten minutes: gone.
        $nieuw = $this->sluitAan(1)[0];
        $this->travelTo('2027-05-01 12:09:59');
        $this->assertSame(['status' => 'wacht', 'plaats' => 2, 'vraag_over' => 5], $this->mijn($terug));
        $this->travelTo('2027-05-01 12:10:00');
        $this->assertNull($this->mijn($weg));
        $this->assertSame(['status' => 'wacht', 'plaats' => 1, 'vraag_over' => 5], $this->mijn($terug));
        $this->assertSame(['status' => 'wacht', 'plaats' => 2, 'vraag_over' => 5], $this->mijn($nieuw));

        $this->koop($blijver, [$een->id => 1]);
        $this->assertSame('kiest', $this->mijn($terug)['status']);
        $this->assertSame('wacht', $this->mijn($nieuw)['status']);
    }

    public function test_verder_achteraan_vraag_je_minder_vaak_en_word_je_niet_te_vroeg_overgeslagen(): void
    {
        $this->ticket(1, 1);
        $mensen = $this->sluitAan(53);
        $koper = $mensen->shift();

        // Place 50 and 51.
        $this->assertSame(['status' => 'wacht', 'plaats' => 50, 'vraag_over' => 5], $this->mijn($mensen[49]));
        $this->assertSame(['status' => 'wacht', 'plaats' => 51, 'vraag_over' => 15], $this->mijn($mensen[50]));

        // 25 seconds later: too late for whoever asks every 5 seconds, not for whoever asks every 15.
        $this->travel(25)->seconds();
        $this->wachtrij()->verlaat($koper, $this->evenement);
        $this->mijn($mensen[51]);
        $this->assertSame([$mensen[50]->id], WachtrijPlek::whereNotNull('kiest_tot')->pluck('gebruiker_id')->all());
    }

    public function test_wie_wacht_deelt_een_blik_op_de_tickets(): void
    {
        $een = $this->ticket(5, 5);
        $mensen = $this->sluitAan(4);
        $this->mijn($mensen[1]);

        $tellingen = 0;
        DB::listen(function ($query) use (&$tellingen) {
            $tellingen += str_contains($query->sql, 'from "gebruiker_ticket"') ? 1 : 0;
        });
        $this->mijn($mensen[2]);
        $this->mijn($mensen[3]);
        $this->assertSame(0, $tellingen);

        // More tickets, or less held: seen straight away.
        app(TicketService::class)->wijzigVerkoop($this->evenement->id, $een->id, 10, null, 5);
        $this->assertSame('kiest', $this->mijn($mensen[1])['status']);
        $this->wachtrij()->verlaat($mensen[0], $this->evenement);
        $this->assertSame('kiest', $this->mijn($mensen[2])['status']);
    }

    public function test_een_account_heeft_een_plek_per_evenement(): void
    {
        $this->ticket(2, 2);
        $mensen = $this->sluitAan(2);
        $this->wachtrij()->sluitAan($mensen[1], $this->evenement);
        $this->assertSame(2, WachtrijPlek::count());

        // Another evenement has a queue of its own.
        $ander = Evenement::factory()->create(['open' => true, 'eind_datum' => '2027-06-02 02:00']);
        Ticket::factory()->create(['evenement_id' => $ander->id, 'capaciteit' => 2]);
        $this->assertSame('kiest', $this->wachtrij()->sluitAan($mensen[1], $ander->fresh())['status']);
        $this->assertSame('wacht', $this->mijn($mensen[1])['status']);
    }

    public function test_gesloten_evenement_sluit_de_wachtrij(): void
    {
        $een = $this->ticket(2, 2);
        $mensen = $this->sluitAan(2);
        $this->evenement->update(['open' => false]);

        try {
            $this->koop($mensen[0], [$een->id => 1]);
            $this->fail('Gekocht bij een gesloten evenement.');
        } catch (\DomainException $e) {
            $this->assertSame('Dit evenement is gesloten.', $e->getMessage());
        }
        $this->assertSame([null, null], $this->statussen($mensen));
        $this->assertSame(0, WachtrijPlek::count());
    }

    public function test_organisator_kan_niet_onder_wat_verkocht_of_gereserveerd_is(): void
    {
        $een = $this->ticket(20, 5);
        $service = app(TicketService::class);
        [$ik, $ander] = $this->sluitAan(2)->all();
        $this->koop($ik, [$een->id => 2]);

        foreach ([
            'Er zijn er al 2 verkocht en 5 gereserveerd voor mensen die nu kopen.' => fn () => $service->wijzigVerkoop($this->evenement->id, $een->id, 6, null, 5),
            'zijn al tickets verkocht' => fn () => $service->removeTicket($this->evenement->id, $een->id),
        ] as $melding => $actie) {
            $this->assertGeweigerd($melding, $actie, \DomainException::class);
        }

        // Exactly that many is fine. A lower maximum per bestelling is for whoever comes in next.
        $service->wijzigVerkoop($this->evenement->id, $een->id, 7, null, 1);
        $this->assertSame(5, $this->mijn($ander)['tickets'][0]['max']);
        $this->wachtrij()->verlaat($ander, $this->evenement);
        $this->assertSame(1, $this->wachtrij()->sluitAan($ander, $this->evenement)['tickets'][0]['max']);

        // Held but not sold: can't be deleted either, until it's free.
        $vrij = $this->ticket(5, 5);
        $this->wachtrij()->verlaat($ander, $this->evenement);
        $this->wachtrij()->sluitAan($ander, $this->evenement);
        $this->assertGeweigerd('Iemand is nu tickets aan het kopen', fn () => $service->removeTicket($this->evenement->id, $vrij->id), \DomainException::class);
        $this->wachtrij()->verlaat($ander, $this->evenement);
        $service->removeTicket($this->evenement->id, $vrij->id);
        $this->assertModelMissing($vrij);
        $this->assertSame(2, GekochtTicket::count());
    }

    private function assertGeweigerd(string $melding, callable $actie, string $soort = BestellingGeweigerd::class): void
    {
        try {
            $actie();
        } catch (\DomainException $e) {
            $this->assertInstanceOf($soort, $e);
            $this->assertStringContainsString($melding, $e->getMessage());

            return;
        }
        $this->fail("Niet geweigerd: {$melding}");
    }

    private function wachtrij(): WachtrijService
    {
        return app(WachtrijService::class);
    }

    private function ticket(?int $capaciteit, int $maxPerBestelling): Ticket
    {
        $ticket = Ticket::factory()->create([
            'evenement_id' => $this->evenement->id, 'capaciteit' => $capaciteit, 'max_per_bestelling' => $maxPerBestelling,
        ]);
        $this->evenement->refresh();

        return $ticket;
    }

    /** @return Collection<int, Gebruiker> in the order they joined */
    private function sluitAan(int $aantal): Collection
    {
        return Gebruiker::factory()->count($aantal)->create()
            ->each(fn (Gebruiker $gebruiker) => $this->wachtrij()->sluitAan($gebruiker, $this->evenement));
    }

    private function mijn(Gebruiker $gebruiker): ?array
    {
        return $this->wachtrij()->status($gebruiker, $this->evenement);
    }

    private function statussen(Collection $mensen): array
    {
        return $mensen->map(fn (Gebruiker $gebruiker) => $this->mijn($gebruiker)['status'] ?? null)->all();
    }

    private function koop(Gebruiker $gebruiker, array $aantallen): void
    {
        app(BetaalService::class)->koopTickets($gebruiker, $this->evenement, array_map(fn (int $aantal) => ['aantal' => $aantal], $aantallen));
    }
}
