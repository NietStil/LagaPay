<?php

namespace App\Services\Betalen;

/** Mollie didn't give a (usable) answer. */
class MollieFout extends \RuntimeException
{
    /**
     * @param  bool  $geweigerd  true: Mollie refused this payment, trying again won't help. false: unknown outcome (timeout,
     *                           error at Mollie), try again with the same idempotency key.
     */
    public function __construct(string $message, public readonly bool $geweigerd = false, ?\Throwable $previous = null)
    {
        parent::__construct($message, previous: $previous);
    }
}
