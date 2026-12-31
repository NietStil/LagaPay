<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Ticket extends Model
{
    use HasFactory;

    protected $table = 'tickets';

    /** The most an organisator can allow per bestelling, and what a new ticket type starts with. */
    public const HOOGSTE_MAX_PER_BESTELLING = 100;

    public const STANDAARD_MAX_PER_BESTELLING = 10;

    public $timestamps = false;

    protected $fillable = [
        'evenement_id',
        'prijs',
        'naam',
        'munten',
        'capaciteit',
        'max_per_bestelling',
        'verkoop_start',
    ];

    /**
     * Keeps evenementen.heeft_tickets right: on from the first ticket type, off again when the last one is deleted.
     * Without tickets everyone with the link can join; with tickets you need a scanned one. Who already joined is on
     * the deelnemerslijst and stays in.
     */
    protected static function booted(): void
    {
        $bijwerken = fn (Ticket $ticket) => Evenement::whereKey($ticket->evenement_id)
            ->update(['heeft_tickets' => static::where('evenement_id', $ticket->evenement_id)->exists()]);

        static::created($bijwerken);
        static::deleted($bijwerken);
    }

    protected function casts(): array
    {
        return [
            'prijs' => 'decimal:2',
            'munten' => 'integer',
            'capaciteit' => 'integer',
            'max_per_bestelling' => 'integer',
            'verkoop_start' => 'datetime',
        ];
    }

    /** How many are still for sale; null = onbeperkt. Pass $verkocht when already counted (e.g. withCount). */
    public function beschikbaar(?int $verkocht = null): ?int
    {
        if ($this->capaciteit === null) {
            return null;
        }

        $verkocht ??= $this->gebruikers()->count();

        return max(0, $this->capaciteit - $verkocht);
    }

    /** Whether the ticket sales have started; without a verkoop_start they have straight away. */
    public function verkoopGestart(): bool
    {
        return $this->verkoop_start === null || $this->verkoop_start <= now();
    }

    public function evenement(): BelongsTo
    {
        return $this->belongsTo(Evenement::class, 'evenement_id');
    }

    public function gebruikers()
    {
        return $this->belongsToMany(Gebruiker::class, 'gebruiker_ticket', 'ticket_id', 'gebruiker_id');
    }
}
