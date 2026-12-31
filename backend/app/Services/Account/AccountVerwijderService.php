<?php

namespace App\Services\Account;

use App\Models\Evenement;
use App\Models\GekochtTicket;
use App\Models\Gebruiker;
use App\Models\Link;
use App\Models\MuntOverdracht;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Deleting an account. The gebruikers row stays (transacties, opwaarderingen, munten and tickets point to it and
 * have to be kept for the books), but everything that says who it was is wiped: name, email, wachtwoord, Google
 * account. What only mattered to the gebruiker (logins, sessions, kaarten, deelnames, open links) is removed.
 *
 * Every deletion is also appended to a log outside the database (LOG, git-ignored with the rest of storage/). After
 * restoring an older database backup, `php artisan gebruikers:verwijderingen-herhalen` deletes those accounts again.
 */
class AccountVerwijderService
{
    /** Relative to storage_path(). One line per deletion: "{gebruiker_id}\t{ISO 8601 time}". */
    public const LOG = 'app/private/verwijderde-gebruikers.log';

    /**
     * Refuses when the account can't be deleted yet: it organises an evenement. Leftover persoonlijke munten don't
     * stop it: they stay on the anonymised account and are lost.
     *
     * @throws ValidationException
     */
    public function controleer(Gebruiker $gebruiker): void
    {
        if (Evenement::where('gebruiker', $gebruiker->id)->exists()) {
            throw ValidationException::withMessages([
                'account' => ['Je organiseert nog evenementen. Neem contact met ons op om je account te verwijderen.'],
            ]);
        }
    }

    /**
     * Checks (controleer) and deletes the account, then logs it.
     *
     * @throws ValidationException
     */
    public function verwijder(Gebruiker $gebruiker): void
    {
        $this->controleer($gebruiker);

        DB::transaction(fn () => $this->anonimiseer($gebruiker));

        $this->schrijfLog($gebruiker->id);
    }

    /**
     * Deletes every logged account that is not deleted (any more) in the database, e.g. after restoring a backup.
     * No checks: the gebruiker already chose this. Returns the ids it deleted again.
     *
     * @return list<int>
     */
    public function herhaalVerwijderingen(): array
    {
        $ids = $this->gelogdeIds();
        $opnieuw = [];

        Gebruiker::whereIn('id', $ids)->whereNull('verwijderd_op')->each(function (Gebruiker $gebruiker) use (&$opnieuw) {
            DB::transaction(fn () => $this->anonimiseer($gebruiker));
            $opnieuw[] = $gebruiker->id;
        });

        return $opnieuw;
    }

    /** @return list<int> */
    public function gelogdeIds(): array
    {
        $pad = storage_path(self::LOG);

        if (! is_file($pad)) {
            return [];
        }

        $ids = [];
        foreach (file($pad, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $regel) {
            $id = (int) strtok($regel, "\t");
            if ($id > 0) {
                $ids[$id] = $id;
            }
        }

        return array_values($ids);
    }

    protected function anonimiseer(Gebruiker $gebruiker): void
    {
        $id = $gebruiker->id;
        $email = $gebruiker->email;

        // Open links would still hand over my tickets or munten after I'm gone.
        $openLinks = MuntOverdracht::where('van_gebruiker_id', $id)->actief()->pluck('link_id')
            ->merge(GekochtTicket::where('gebruiker_id', $id)->whereNotNull('deel_link_id')->pluck('deel_link_id'));
        Link::whereIn('id', $openLinks)->actief()->update(['ingetrokken_op' => now()]);

        $gebruiker->tokens()->delete();
        DB::table('sessions')->where('user_id', $id)->delete();
        DB::table('password_reset_tokens')->where('email', $email)->delete();
        DB::table('bekeken_evenementen')->where('gebruiker_id', $id)->delete();
        DB::table('wachtrij_plekken')->where('gebruiker_id', $id)->delete();
        DB::table('kaart_koppelingen')->where('gebruiker_id', $id)->delete();
        DB::table('terminals')->where('user_id', $id)->delete();
        DB::table('gebruiker_groep')->where('gebruiker_id', $id)->delete();
        DB::table('gebruiker_evenement')->where('gebruiker_id', $id)->delete();

        // email stays unique (and can't receive mail: .invalid is a reserved domain), so the address is free again.
        $gebruiker->forceFill([
            'voornaam'       => 'Verwijderde',
            'tussenvoegsels' => null,
            'achternaam'     => 'gebruiker',
            'email'          => "verwijderd-{$id}@lagapay.invalid",
            'wachtwoord'     => null,
            'google_id'      => null,
            'remember_token' => null,
            'verwijderd_op'  => now(),
        ])->save();
    }

    protected function schrijfLog(int $gebruikerId): void
    {
        $pad = storage_path(self::LOG);

        if (! is_dir(dirname($pad))) {
            mkdir(dirname($pad), 0755, true);
        }

        file_put_contents($pad, $gebruikerId . "\t" . now()->toIso8601String() . PHP_EOL, FILE_APPEND | LOCK_EX);
    }
}
