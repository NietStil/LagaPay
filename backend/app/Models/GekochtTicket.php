<?php

namespace App\Models;

use App\Services\CodeService;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

/**
 * One bought ticket (a row of gebruiker_ticket): its own QR code, and whether it was used at the entrance.
 *
 * `gebruiker_id` is the holder, `gekocht_door` the buyer (who paid; null on rows added without it, which then
 * count as bought by the holder). While the ticket is unused (kanDelen()) the holder can make a link that gives
 * exactly this ticket to a friend ({link_url}/t/{code}, `deel_link_id` → links). Only its hash is stored: the plain
 * code is only in the message that was sent, and a new link replaces the previous one. A friend claiming it becomes
 * the holder, the link is used up and the ticket gets a new QR code; the new holder can make their own link. Every
 * claim is logged in `overdrachten` (from whom, to whom, when). `munten_uitgekeerd`: the included munten were credited.
 */
class GekochtTicket extends Model
{
    /** Start of the QR content, so scanners (and the app) can tell a ticket from a join link. */
    public const QR_VOORVOEGSEL = 'LAGAPAY-TICKET:';

    protected $table = 'gebruiker_ticket';

    protected $fillable = [
        'gebruiker_id',
        'ticket_id',
        'gekocht_door',
        'code',
        'deel_link_id',
        'gebruikt',
        'gebruikt_op',
        'munten_uitgekeerd',
    ];

    protected function casts(): array
    {
        return [
            'gebruikt'          => 'boolean',
            'gebruikt_op'       => 'datetime',
            'munten_uitgekeerd' => 'boolean',
        ];
    }

    public function gebruiker(): BelongsTo
    {
        return $this->belongsTo(Gebruiker::class, 'gebruiker_id');
    }

    /** Who paid for the ticket (the holder, unless it was given away). */
    public function gekochtDoor(): BelongsTo
    {
        return $this->belongsTo(Gebruiker::class, 'gekocht_door');
    }

    public function ticket(): BelongsTo
    {
        return $this->belongsTo(Ticket::class, 'ticket_id');
    }

    /** Who bought it: `gekocht_door`, or the holder on rows added without it. */
    public function koperId(): int
    {
        return (int) ($this->gekocht_door ?? $this->gebruiker_id);
    }

    /** Can be given to a friend with a link: it wasn't used. */
    public function kanDelen(): bool
    {
        return ! $this->gebruikt;
    }

    /** The current link that gives this ticket to a friend (only its hash is stored). */
    public function deelLink(): BelongsTo
    {
        return $this->belongsTo(Link::class, 'deel_link_id');
    }

    /** Every claim of this ticket through its link, oldest first. */
    public function overdrachten(): HasMany
    {
        return $this->hasMany(TicketOverdracht::class, 'gekocht_ticket_id')->orderBy('id');
    }

    /** The last claim: who the holder got it from. */
    public function laatsteOverdracht(): HasOne
    {
        return $this->hasOne(TicketOverdracht::class, 'gekocht_ticket_id')->latestOfMany('id');
    }

    /**
     * A code for the old `deel_code` column. Only used by migration 2026_11_27_100000 (the column moved to links, as a
     * hash, in 2026_12_08_100000); new ticket links are made with Link::geheim().
     */
    public static function nieuweDeelCode(): string
    {
        return CodeService::uniekeCode(static::class, 20, 'deel_code');
    }

    /** The text in the QR code: "LAGAPAY-TICKET:{code}". */
    public function qr(): string
    {
        return self::QR_VOORVOEGSEL . $this->code;
    }

    /** A new unguessable ticket code (20 nanoid characters, about 120 bits). */
    public static function nieuweCode(): string
    {
        return CodeService::uniekeCode(static::class, 20);
    }

    /** The code from scanned QR content ("LAGAPAY-TICKET:{code}") or a typed code. */
    public static function codeUit(string $gescand): string
    {
        $gescand = trim($gescand);

        return str_starts_with($gescand, self::QR_VOORVOEGSEL) ? substr($gescand, strlen(self::QR_VOORVOEGSEL)) : $gescand;
    }
}
