<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * My place in the queue for the tickets of an evenement (see WachtrijService). `kiest_tot` null: still waiting.
 * Otherwise it's my turn until then, with the tickets in `reserveringen` held for me.
 */
class WachtrijPlek extends Model
{
    protected $table = 'wachtrij_plekken';

    protected $fillable = ['evenement_id', 'gebruiker_id', 'laatst_gezien', 'aanwezig_tot', 'kiest_tot'];

    protected function casts(): array
    {
        return [
            'laatst_gezien' => 'datetime',
            'aanwezig_tot'  => 'datetime',
            'kiest_tot'     => 'datetime',
        ];
    }

    public function reserveringen(): HasMany
    {
        return $this->hasMany(TicketReservering::class, 'plek_id');
    }

    /** Waiting, in order. */
    public function scopeWachtend(Builder $query): Builder
    {
        return $query->whereNull('kiest_tot')->orderBy('id');
    }

    /** Over: the time to buy is up, or away from the queue for too long. */
    public function scopeVervallen(Builder $query, Carbon $nu, Carbon $gezienVoor): Builder
    {
        return $query->where(fn (Builder $q) => $q
            ->where('kiest_tot', '<=', $nu)
            ->orWhere(fn (Builder $q) => $q->whereNull('kiest_tot')->where('laatst_gezien', '<=', $gezienVoor)));
    }
}
