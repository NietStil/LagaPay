<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Transactie extends Model
{
    use HasFactory;

    protected $table = 'transacties';

    public $timestamps = true;

    protected $fillable = [
        'gebruiker_id',
        'evenement_id',
        'groep_id',
        'opwaardering_id',
        'terugbetaling_van',
        'geboekt_door',
        'hoeveelheid',
        'type',
        'created_at',
        'updated_at',
    ];

    protected function casts(): array
    {
        return [
            'hoeveelheid' => 'integer',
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

    public function groep(): BelongsTo
    {
        return $this->belongsTo(Groep::class, 'groep_id');
    }

    public function opwaardering(): BelongsTo
    {
        return $this->belongsTo(Opwaardering::class, 'opwaardering_id');
    }

    /** Product lines of a terminal sale. */
    public function producten(): HasMany
    {
        return $this->hasMany(TransactieProduct::class, 'transactie');
    }

    /** The transactie that paid this sale back, if there is one. */
    public function terugbetaling(): HasOne
    {
        return $this->hasOne(Transactie::class, 'terugbetaling_van');
    }

    public function munten(): HasMany
    {
        return $this->hasMany(Munt::class, 'laatste_transactie');
    }
}
