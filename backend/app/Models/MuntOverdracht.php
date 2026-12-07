<?php

namespace App\Models;

use App\Services\CodeService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Munten shared through a link ({link_url}/m/{code}): `hoeveelheid` munten from `van` to whoever claims it first
 * (`naar`, `opgehaald_op`), within GELDIG_MINUTEN of creating it. The munten leave the giver's persoonlijke saldo
 * only when claimed; until then, while the link is active (not claimed, not expired), they are reserved: the giver
 * can't spend or share them again (see gereserveerd()).
 */
class MuntOverdracht extends Model
{
    /** How long a munten link can be claimed, counted from creating it. */
    public const GELDIG_MINUTEN = 10;

    protected $table = 'munt_overdrachten';

    protected $fillable = [
        'code',
        'evenement_id',
        'van_gebruiker_id',
        'naar_gebruiker_id',
        'hoeveelheid',
        'uit_transactie_id',
        'in_transactie_id',
        'opgehaald_op',
    ];

    protected function casts(): array
    {
        return [
            'hoeveelheid'  => 'integer',
            'opgehaald_op' => 'datetime',
        ];
    }

    /** Same length as a ticket's deel_code. */
    public static function nieuweCode(): string
    {
        return CodeService::uniekeCode(static::class, 20);
    }

    public function verlooptOp(): \Illuminate\Support\Carbon
    {
        return $this->created_at->copy()->addMinutes(self::GELDIG_MINUTEN);
    }

    public function isVerlopen(): bool
    {
        return now()->greaterThanOrEqualTo($this->verlooptOp());
    }

    /** Links that can still be claimed: not claimed and less than GELDIG_MINUTEN old. */
    public function scopeActief(Builder $query): Builder
    {
        return $query->whereNull('opgehaald_op')->where('created_at', '>', now()->subMinutes(self::GELDIG_MINUTEN));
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
            ->where('van_gebruiker_id', $gebruikerId)
            ->where('evenement_id', $evenementId)
            ->get(['hoeveelheid', 'created_at']);

        if ($actief->isEmpty()) {
            return null;
        }

        return [
            'munten' => (int) $actief->sum('hoeveelheid'),
            'tot'    => $actief->max('created_at')->copy()->addMinutes(self::GELDIG_MINUTEN)->toIso8601String(),
        ];
    }

    public function link(): string
    {
        return rtrim((string) config('lagapay.link_url'), '/') . '/m/' . $this->code;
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
