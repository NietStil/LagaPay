<?php

use App\Services\Account\AccountVerwijderService;
use App\Services\Betalen\BetaalControleService;
use App\Services\Betalen\MollieService;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// After restoring a database backup: deletes again every account in the deletion log (storage/app/private/verwijderde-gebruikers.log).
Artisan::command('gebruikers:verwijderingen-herhalen', function (AccountVerwijderService $service) {
    $ids = $service->herhaalVerwijderingen();

    $this->info($ids === []
        ? 'Alle verwijderde accounts waren al verwijderd.'
        : count($ids) . ' account(s) opnieuw verwijderd: ' . implode(', ', $ids));
})->purpose('Verwijdert na het terugzetten van een backup de accounts uit het verwijderlog opnieuw');

Artisan::command('betalingen:controleren', function (BetaalControleService $controle) {
    $this->info($controle->controleerOpenstaande() . ' openstaande opwaardering(en) nagekeken bij Mollie.');
})->purpose('Vraagt Mollie naar openstaande opwaarderingen, voor als een webhook niet is aangekomen');

Artisan::command('munten:controleren', function (BetaalControleService $controle) {
    $fout = $controle->controleerSaldi();
    $fout ? $this->error("{$fout} saldo('s) kloppen niet, zie de log.") : $this->info("Alle saldo's kloppen.");

    return $fout ? 1 : 0;
})->purpose('Vergelijkt de saldo\'s van open evenementen met hun transacties');

// Run by the scheduler container (compose.yaml), or by one cron line on a server: * * * * * php artisan schedule:run
Schedule::command('betalingen:controleren')->everyFiveMinutes()->withoutOverlapping(10)->when(fn () => app(MollieService::class)->beschikbaar());
Schedule::command('munten:controleren')->everyFiveMinutes()->withoutOverlapping(10);
