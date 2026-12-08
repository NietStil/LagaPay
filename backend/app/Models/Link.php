<?php

namespace App\Models;

use App\Services\CodeService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;

/**
 * Every link the app shares ({link_url}/{prefix}/{code}), with when it was made, when it expires, when it was used
 * (single-use links) and when it was replaced (`ingetrokken_op`). The owning row points to it (evenementen.link_id,
 * evenementen.terminal_link_id, groepen.link_id, gebruiker_ticket.deel_link_id, munt_overdrachten.link_id).
 *
 * Links that hand over money (GEHEIM: tickets for a friend, munten) store only the sha256 of their code
 * (`code_hash`): the plain code exists only in the message that is sent, never in the database or the API afterwards.
 * The others (evenement, groep, terminal) are shown again on the dashboard and in the app, so they keep `code`.
 */
class Link extends Model
{
    public const UPDATED_AT = null;

    public const EVENEMENT = 'evenement';
    public const GROEP = 'groep';
    public const TERMINAL = 'terminal';
    public const TICKET = 'ticket';
    public const MUNTEN = 'munten';

    /** Links whose code is only stored as a hash. */
    public const GEHEIM = [self::TICKET, self::MUNTEN];

    /** Path prefix of each soort's link; a terminal code is used bare (no link). */
    public const PREFIX = [self::EVENEMENT => 'e', self::GROEP => 'g', self::TICKET => 't', self::MUNTEN => 'm'];

    protected $fillable = [
        'soort',
        'code',
        'code_hash',
        'verloopt_op',
        'gebruikt_op',
        'ingetrokken_op',
    ];

    protected $hidden = ['code_hash'];

    protected function casts(): array
    {
        return [
            'verloopt_op'    => 'datetime',
            'gebruikt_op'    => 'datetime',
            'ingetrokken_op' => 'datetime',
        ];
    }

    /** A link with a plain code (evenement, groep, terminal). $code: keep a given code, e.g. from a factory. */
    public static function openbaar(string $soort, int $lengte, ?string $code = null): self
    {
        if (in_array($soort, self::GEHEIM, true)) {
            throw new \InvalidArgumentException("Een {$soort}-link wordt alleen gehasht opgeslagen; gebruik Link::geheim().");
        }

        return static::create(['soort' => $soort, 'code' => $code ?? CodeService::uniekeCode(static::class, $lengte)]);
    }

    /**
     * A link of which only the hash is stored (tickets, munten). Returns the link and its plain code: the only moment the
     * code exists, to put it in the message.
     *
     * @return array{0: self, 1: string}
     */
    public static function geheim(string $soort, int $lengte = 20, ?int $geldigMinuten = null): array
    {
        if (! in_array($soort, self::GEHEIM, true)) {
            throw new \InvalidArgumentException("Een {$soort}-link heeft een gewone code; gebruik Link::openbaar().");
        }

        $code = CodeService::uniekeCode(static::class, $lengte, 'code_hash', static::hash(...));
        $link = static::create([
            'soort'       => $soort,
            'code_hash'   => static::hash($code),
            'verloopt_op' => $geldigMinuten !== null ? now()->addMinutes($geldigMinuten) : null,
        ]);

        return [$link, $code];
    }

    /** The link of this soort with this code (by hash for GEHEIM links), active or not; null when there is none. */
    public static function vind(string $soort, string $code): ?self
    {
        $query = static::where('soort', $soort);

        return in_array($soort, self::GEHEIM, true)
            ? $query->where('code_hash', static::hash($code))->first()
            : $query->where('code', $code)->first();
    }

    public static function hash(string $code): string
    {
        return hash('sha256', $code);
    }

    /** {link_url}/{prefix}/{code}. $code: the plain code (for GEHEIM links only known when it was just made). */
    public static function url(string $soort, string $code): string
    {
        return rtrim((string) config('lagapay.link_url'), '/') . '/' . self::PREFIX[$soort] . '/' . $code;
    }

    /** Not used, not replaced and not expired. */
    public function isActief(): bool
    {
        return $this->gebruikt_op === null
            && $this->ingetrokken_op === null
            && ($this->verloopt_op === null || $this->verloopt_op->isFuture());
    }

    public function isVerlopen(): bool
    {
        return $this->verloopt_op !== null && ! $this->verloopt_op->isFuture();
    }

    public function scopeActief(Builder $query): Builder
    {
        return $query->whereNull('gebruikt_op')
            ->whereNull('ingetrokken_op')
            ->where(fn (Builder $q) => $q->whereNull('verloopt_op')->orWhere('verloopt_op', '>', now()));
    }
}
