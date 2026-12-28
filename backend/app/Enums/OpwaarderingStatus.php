<?php

namespace App\Enums;

/** Status of an opwaardering, with the same names as Mollie's payment statuses. */
enum OpwaarderingStatus: string
{
    case Open = 'open';
    case Pending = 'pending';
    case Paid = 'paid';
    case Failed = 'failed';
    case Canceled = 'canceled';
    case Expired = 'expired';

    /** Nothing can change a final status. */
    public function isDefinitief(): bool
    {
        return ! in_array($this, [self::Open, self::Pending], true);
    }

    /** Whether this status may change to $nieuw. Skipping pending is fine, going back is not. */
    public function magNaar(self $nieuw): bool
    {
        return match ($this) {
            self::Open    => $nieuw !== self::Open,
            self::Pending => $nieuw->isDefinitief(),
            default       => false,
        };
    }
}
