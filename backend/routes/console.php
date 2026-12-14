<?php

use App\Services\Account\AccountVerwijderService;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;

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
