<?php

namespace Database\Factories;

use App\Models\Evenement;
use App\Models\Munt;
use Illuminate\Database\Eloquent\Factories\Factory;
use App\Models\Gebruiker;

class MuntFactory extends Factory
{
    protected $model = Munt::class;

    public function definition(): array
    {
        return [
            'gebruiker_id' => Gebruiker::factory(),
            'evenement_id' => Evenement::factory(),
            // A persoonlijke wallet. For a groep's wallet: gebruiker_id null and a groep_id (never both).
            'groep_id' => null,
            'hoeveelheid' => fake()->numberBetween(1, 100),
            'laatste_transactie' => null,
        ];
    }
}
