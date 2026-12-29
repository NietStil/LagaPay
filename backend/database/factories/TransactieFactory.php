<?php

namespace Database\Factories;

use App\Models\Evenement;
use App\Models\Transactie;
use App\Services\Mobiel\Weergave;
use Illuminate\Database\Eloquent\Factories\Factory;
use App\Models\Gebruiker;
use App\Models\Groep;

class TransactieFactory extends Factory
{
    protected $model = Transactie::class;

    public function definition(): array
    {
        return [
            'gebruiker_id' => Gebruiker::factory(),
            'evenement_id' => Evenement::factory(),
            'groep_id' => Groep::factory(),
            'hoeveelheid' => fake()->numberBetween(1, 100),
            'type' => fake()->word(),
        ];
    }

    /** Gives hoeveelheid the sign of its type, like PortemonneeService does: tests can keep writing 'uitgave', 5. */
    public function configure(): static
    {
        return $this->afterMaking(function (Transactie $transactie) {
            $transactie->hoeveelheid = app(Weergave::class)->bedrag($transactie->type, $transactie->hoeveelheid);
        });
    }
}
