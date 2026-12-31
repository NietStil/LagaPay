<?php

namespace App\Services\Mobiel\Exceptions;

/** A bestelling that isn't covered by the tickets held for me in the wachtrij (answered with 409). */
class BestellingGeweigerd extends \DomainException {
    public static function nietAanDeBeurt(): self {
        return new self('Je bent niet aan de beurt of je tijd is om. Sluit opnieuw aan in de wachtrij.');
    }

    public static function teVeel(string $naam, int $max): self {
        return new self($max === 0
            ? "{$naam} kun je nu niet kopen."
            : "Je kunt nu maximaal {$max} van {$naam} kopen.");
    }
}
