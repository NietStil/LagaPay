<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Munten shared through a link ({link_url}/m/{code}, `link_id` → links): `hoeveelheid` munten from `van` to whoever
 * claims it first (`naar`), within GELDIG_MINUTEN of creating it (the link's `verloopt_op`). Only the hash of the code
 * is stored: the link exists in plain text only in the message that was sent. The munten leave the giver's
 * persoonlijke saldo only when claimed (the link's `gebruikt_op`); until then, while the link is active, they are
 * reserved: the giver can't spend or share them again (see gereserveerd()).
 */
class MuntOverdracht extends Model
{
    /** How long a munten link can be claimed, counted from creating it. */
    public const GELDIG_MINUTEN = 10;

    protected $table = 'munt_overdrachten';

    protected $fillable = [
        'link_id',
        'evenement_id',
        'van_gebruiker_id',
        'naar_gebruiker_id',
        'hoeveelheid',
        'uit_transactie_id',
        'in_transactie_id',
    ];

    protected function casts(): array
    {
        return [
            'hoeveelheid' => 'integer',
        ];
    }

    /** Shares that can still be claimed: their link is not used, not replaced and not expired. */
    public function scopeActief(Builder $query): Builder
    {
        return $query->whereIn('link_id', Link::select('id')->actief());
    }

    /** Munten of this gebruiker's persoonlijke wallet in active links of this evenement: not spendable until claimed or expired. */
    public static function gereserveerd(int $gebruikerId, int $evenementId): int
    {
        return (int) static::actief()
            ->where('van_gebruiker_id', $gebruikerId)
            ->where('evenement_id', $evenementId)
            ->sum('hoeveelheid');
    }

    /** The reservation for the app: { munten, tot } (tot: when the last active link expires), or null without active links. */
    public static function reservering(int $gebruikerId, int $evenementId): ?array
    {
        $actief = static::actief()
            ->with('link')
            ->where('van_gebruiker_id', $gebruikerId)
            ->where('evenement_id', $evenementId)
            ->get();

        if ($actief->isEmpty()) {
            return null;
        }

        return [
            'munten' => (int) $actief->sum('hoeveelheid'),
            'tot'    => $actief->max(fn (MuntOverdracht $overdracht) => $overdracht->link->verloopt_op)->toIso8601String(),
        ];
    }

    public function link(): BelongsTo
    {
        return $this->belongsTo(Link::class, 'link_id');
    }

    public function evenement(): BelongsTo
    {
        return $this->belongsTo(Evenement::class, 'evenement_id');
    }

    public function van(): BelongsTo
    {
        return $this->belongsTo(Gebruiker::class, 'van_gebruiker_id');
    }

    public function naar(): BelongsTo
    {
        return $this->belongsTo(Gebruiker::class, 'naar_gebruiker_id');
    }
}
