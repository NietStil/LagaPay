<?php

namespace App\Services\Mobiel\Exceptions;

/** A refused munten link (creating or claiming), with the HTTP status and extra fields for the response body. */
class MuntOverdrachtFout extends \RuntimeException {
    public function __construct(
        string $message,
        public readonly int $status,
        public readonly array $extra = [],
    ) {
        parent::__construct($message);
    }

    public function body(): array {
        return ['message' => $this->getMessage()] + $this->extra;
    }
}
