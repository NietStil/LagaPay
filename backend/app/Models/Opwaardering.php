<?php

namespace App\Models;

use App\Enums\OpwaarderingStatus;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Opwaardering extends Model
{
    use HasFactory;

    protected $table = 'opwaarderingen';

    public $timestamps = true;

    protected $fillable = [
        'idempotency_key',
        'mollie_id',
        'checkout_url',
        'status',
        'bijgeschreven_op',
        'amount',
        'munten',
        'method',
        'gebruiker_id',
        'evenement_id',
        'groep_id',
        'created_at',
        'updated_at',
    ];

    protected function casts(): array
    {
        return [
            'amount'           => 'decimal:2',
            'munten'           => 'integer',
            'status'           => OpwaarderingStatus::class,
            'bijgeschreven_op' => 'datetime',
        ];
    }

    public function gebruiker(): BelongsTo
    {
        return $this->belongsTo(Gebruiker::class, 'gebruiker_id');
    }

    public function evenement(): BelongsTo
    {
        return $this->belongsTo(Evenement::class, 'evenement_id');
    }

    /** The groep whose wallet gets the munten; null = the gebruiker's persoonlijke wallet. */
    public function groep(): BelongsTo
    {
        return $this->belongsTo(Groep::class, 'groep_id');
    }
}
