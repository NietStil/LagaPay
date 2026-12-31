<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasManyThrough;

/**
 * `code` (join link {link_url}/e/{code}) and `terminal_code` (bar terminals) live in `links` (link_id,
 * terminal_link_id); they read like columns. Both are made when the evenement is created; passing `code` or
 * `terminal_code` to create() uses that code instead of a random one.
 */
class Evenement extends Model
{
    use HasFactory;

    /** Code lengths (nanoid characters). */
    public const CODE_LENGTE = 15;

    protected $with = ['link', 'terminalLink'];

    protected $hidden = ['link', 'terminalLink', 'link_id', 'terminal_link_id'];

    protected $appends = ['code', 'terminal_code'];

    /** Codes given to create() (factories, tests), used for the links made in the creating hook. */
    protected ?string $gegevenCode = null;

    protected ?string $gegevenTerminalCode = null;

    protected $table = 'evenementen';

    public $timestamps = false;

    protected $fillable = [
        'naam',
        'gebruiker',
        'open',
        'start_datum',
        'eind_datum',
        'telefoon_betaling',
        'munten_terugstorten',
        'heeft_tickets',
        'munt_prijs',
        'code',
        'terminal_code',
    ];

    /** Closing an evenement logs every terminal out (the app then returns to the home screen). */
    protected static function booted(): void
    {
        static::creating(function (Evenement $evenement) {
            $evenement->link_id ??= Link::openbaar(Link::EVENEMENT, self::CODE_LENGTE, $evenement->gegevenCode)->id;
            $evenement->terminal_link_id ??= Link::openbaar(Link::TERMINAL, self::CODE_LENGTE, $evenement->gegevenTerminalCode)->id;
        });

        static::deleted(function (Evenement $evenement) {
            Link::whereIn('id', array_filter([$evenement->link_id, $evenement->terminal_link_id]))->delete();
        });

        static::updated(function (Evenement $evenement) {
            if ($evenement->wasChanged('open') && ! $evenement->open) {
                $evenement->terminals()->update(['actief' => false]);
            }
        });
    }

    protected function casts(): array
    {
        return [
            'open' => 'boolean',
            'telefoon_betaling' => 'boolean',
            'munten_terugstorten' => 'boolean',
            'heeft_tickets' => 'boolean',
            'munt_prijs' => 'decimal:2',
            'start_datum' => 'datetime',
            'eind_datum' => 'datetime',
        ];
    }

    /**
     * The ticket sales stop by themselves when the evenement ends, also while it's still open. Not a setting: the
     * dashboard doesn't show it.
     */
    public function ticketverkoopAfgelopen(): bool
    {
        return $this->eind_datum <= now();
    }

    public function link(): BelongsTo
    {
        return $this->belongsTo(Link::class, 'link_id');
    }

    public function terminalLink(): BelongsTo
    {
        return $this->belongsTo(Link::class, 'terminal_link_id');
    }

    public function getCodeAttribute(): ?string
    {
        return $this->link?->code;
    }

    public function setCodeAttribute(?string $code): void
    {
        $this->gegevenCode = $code;
    }

    public function getTerminalCodeAttribute(): ?string
    {
        return $this->terminalLink?->code;
    }

    public function setTerminalCodeAttribute(?string $code): void
    {
        $this->gegevenTerminalCode = $code;
    }

    /**
     * Status as the dashboard shows it (resources/js/Components/Evenementen/EvenementStatus.tsx): open = open and
     * started, gepland = open but the start_datum is still to come, gesloten = not open. Only for display and
     * sorting: a gepland evenement still sells tickets and lets people join.
     */
    public function scopeNuOpen(Builder $query): Builder
    {
        return $query->where('open', true)->where('start_datum', '<=', now());
    }

    public function scopeGepland(Builder $query): Builder
    {
        return $query->where('open', true)->where('start_datum', '>', now());
    }

    /** Open first, then gepland, then gesloten. */
    public function scopeOpStatus(Builder $query): Builder
    {
        return $query->orderByRaw(
            'case when evenementen.open = ? and evenementen.start_datum <= ? then 0 when evenementen.open = ? then 1 else 2 end',
            [true, now(), true],
        );
    }

    /** The evenement with this join code. */
    public function scopeMetCode(Builder $query, string $code): Builder
    {
        return $query->whereIn('link_id', Link::select('id')->where('soort', Link::EVENEMENT)->where('code', $code));
    }

    /** The evenement with this terminal code. */
    public function scopeMetTerminalCode(Builder $query, string $code): Builder
    {
        return $query->whereIn('terminal_link_id', Link::select('id')->where('soort', Link::TERMINAL)->where('code', $code));
    }

    /** The organisator who made the evenement (column `gebruiker`). */
    public function organisator(): BelongsTo
    {
        return $this->belongsTo(Gebruiker::class, 'gebruiker');
    }

    public function deelnemers(): BelongsToMany
    {
        return $this->belongsToMany(Gebruiker::class, 'gebruiker_evenement', 'evenement_id', 'gebruiker_id')
            ->withPivot('geblokkeerd')
            ->withTimestamps();
    }

    public function groepen(): HasMany
    {
        return $this->hasMany(Groep::class, 'evenement_id');
    }

    public function tickets(): HasMany
    {
        return $this->hasMany(Ticket::class, 'evenement_id');
    }

    public function productCategorieen(): HasMany
    {
        return $this->hasMany(ProductCategorie::class, 'evenement_id');
    }

    public function producten(): HasManyThrough
    {
        return $this->hasManyThrough(Product::class, ProductCategorie::class, 'evenement_id', 'categorie_id');
    }

    public function kaarten(): BelongsToMany
    {
        return $this->belongsToMany(Kaart::class, 'kaart_koppelingen', 'evenement_id', 'kaart_id')
            ->withPivot('gebruiker_id', 'actief')
            ->withTimestamps();
    }

    public function opwaarderingen(): HasMany
    {
        return $this->hasMany(Opwaardering::class, 'evenement_id');
    }

    public function transacties(): HasMany
    {
        return $this->hasMany(Transactie::class, 'evenement_id');
    }

    public function munten(): HasMany
    {
        return $this->hasMany(Munt::class, 'evenement_id');
    }

    public function terminals(): HasMany
    {
        return $this->hasMany(Terminal::class, 'evenement_id');
    }

    /** Price of this many munten in euros, as a decimal string ("30.00"); calculated in cents. */
    public function bedragVoor(int $munten): string
    {
        $centen = (int) round((float) $this->munt_prijs * 100) * $munten;

        return number_format($centen / 100, 2, '.', '');
    }
}
