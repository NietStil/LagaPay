<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * `code` (invite link {link_url}/g/{code}) lives in `links` (link_id) and reads like a column. It is made when the
 * groep is created; passing `code` to create() uses that code instead of a random one.
 */
class Groep extends Model
{
    use HasFactory;

    public const CODE_LENGTE = 10;

    protected $with = ['link'];

    protected $hidden = ['link', 'link_id'];

    protected $appends = ['code'];

    protected ?string $gegevenCode = null;

    protected static function booted(): void
    {
        static::creating(function (Groep $groep) {
            $groep->link_id ??= Link::openbaar(Link::GROEP, self::CODE_LENGTE, $groep->gegevenCode)->id;
        });

        static::deleted(function (Groep $groep) {
            Link::whereKey($groep->link_id)->delete();
        });
    }

    /**
     * @var \Illuminate\Support\HigherOrderCollectionProxy|mixed
     */
    protected $table = 'groepen';

    public $timestamps = true;

    protected $fillable = [
        'naam',
        'evenement_id',
        'code',
        'created_at',
        'updated_at',
    ];

    public function link(): BelongsTo
    {
        return $this->belongsTo(Link::class, 'link_id');
    }

    public function getCodeAttribute(): ?string
    {
        return $this->link?->code;
    }

    public function setCodeAttribute(?string $code): void
    {
        $this->gegevenCode = $code;
    }

    /** The groep with this invite code. */
    public function scopeMetCode(Builder $query, string $code): Builder
    {
        return $query->whereIn('link_id', Link::select('id')->where('soort', Link::GROEP)->where('code', $code));
    }

    public function evenement(): BelongsTo
    {
        return $this->belongsTo(Evenement::class, 'evenement_id');
    }

    public function gebruikers(): BelongsToMany
    {
        return $this->belongsToMany(Gebruiker::class, 'gebruiker_groep', 'groep_id', 'gebruiker_id')
            ->withPivot('created_at')
            ->withTimestamps();
    }

    public function transacties(): HasMany
    {
        return $this->hasMany(Transactie::class, 'groep_id');
    }

    public function munten(): HasMany
    {
        return $this->hasMany(Munt::class, 'groep_id');
    }
}
