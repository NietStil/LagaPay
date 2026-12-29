<?php

namespace Database\Seeders;

use App\Enums\OpwaarderingStatus;
use App\Models\Evenement;
use App\Models\Gebruiker;
use App\Models\Groep;
use App\Models\Opwaardering;
use App\Models\Ticket;
use App\Services\Mobiel\PortemonneeService;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * Transacties for the seeded gebruikers. Every one is booked with PortemonneeService, like in the app, so each
 * wallet's saldo is the sum of its transacties.
 */
class TransactieSeeder extends Seeder
{
    /** @var array<string, int> saldo per wallet so far, so an uitgave never takes it below 0 */
    private array $saldi = [];

    public function __construct(
        private PortemonneeService $portemonnee,
    ) {}

    public function run(): void
    {
        DB::transaction(function () {
            // 1. 5 transacties per evenement for every deelnemer, from their groep's wallet when they have one
            foreach (Gebruiker::with('evenementen')->get() as $gebruiker) {
                foreach ($gebruiker->evenementen as $evenement) {
                    $groep = $this->groep($gebruiker, $evenement);

                    for ($i = 0; $i < 5; $i++) {
                        $this->transactie($gebruiker, $evenement, $groep);
                    }
                }
            }

            // 2. 200 losse persoonlijke transacties
            $deelnemers = Gebruiker::whereHas('evenementen')->with('evenementen')->get();

            for ($i = 0; $i < 200 && $deelnemers->isNotEmpty(); $i++) {
                $gebruiker = $deelnemers->random();
                $this->transactie($gebruiker, $gebruiker->evenementen->random(), null);
            }

            // 3. About 10 for everyone with a ticket for an evenement of the admin, half of them from the groep's wallet
            $admin = Gebruiker::where('rol', 'admin')->first();

            foreach (Evenement::where('gebruiker', $admin?->id)->get() as $evenement) {
                $ticketIds = Ticket::where('evenement_id', $evenement->id)->pluck('id');

                foreach (Gebruiker::whereHas('tickets', fn ($query) => $query->whereIn('ticket_id', $ticketIds))->get() as $gebruiker) {
                    $groep = $this->groep($gebruiker, $evenement);

                    for ($i = rand(9, 11); $i > 0; $i--) {
                        $this->transactie($gebruiker, $evenement, fake()->boolean() ? $groep : null);
                    }
                }
            }
        });
    }

    /** One random opwaardering or uitgave of today. An uitgave the wallet can't pay becomes an opwaardering. */
    private function transactie(Gebruiker $gebruiker, Evenement $evenement, ?Groep $groep): void
    {
        $wallet = $groep ? "groep {$groep->id}" : "gebruiker {$gebruiker->id} evenement {$evenement->id}";
        $saldo = $this->saldi[$wallet] ?? 0;
        $munten = fake()->numberBetween(5, 50);
        $isUitgave = fake()->boolean() && $saldo >= $munten;
        $datum = fake()->dateTimeBetween('today 00:00:00', 'now');

        $opwaardering = $isUitgave ? null : Opwaardering::create([
            'mollie_id'        => 'tr_' . fake()->unique()->regexify('[A-Za-z0-9]{10}'),
            'status'           => OpwaarderingStatus::Paid,
            'bijgeschreven_op' => $datum,
            'amount'           => round($munten * $evenement->munt_prijs, 2),
            'munten'           => $munten,
            'method'           => fake()->randomElement(['ideal', 'creditcard', 'bancontact']),
            'gebruiker_id'     => $gebruiker->id,
            'evenement_id'     => $evenement->id,
            'groep_id'         => $groep?->id,
            'created_at'       => $datum,
            'updated_at'       => $datum,
        ]);

        $transactie = $this->portemonnee->boek($gebruiker, $evenement, $groep, $isUitgave ? 'uitgave' : 'opwaardering', $munten, $opwaardering?->id);
        $transactie->update(['created_at' => $datum, 'updated_at' => $datum]);

        $this->saldi[$wallet] = $saldo + $transactie->hoeveelheid;
    }

    /** The gebruiker's groep of this evenement (the first one, like the app), or null. */
    private function groep(Gebruiker $gebruiker, Evenement $evenement): ?Groep
    {
        return $gebruiker->groepen()->where('evenement_id', $evenement->id)->orderBy('groepen.id')->first();
    }
}
