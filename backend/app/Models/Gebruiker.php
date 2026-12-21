<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

class Gebruiker extends Authenticatable
{
    use HasApiTokens, HasFactory, Notifiable;

    protected $table = 'gebruikers';

    /** created_at (Lid sinds, new gebruikers in Beheer) and updated_at. Accounts made before this have no created_at. */
    public $timestamps = true;

    protected $fillable = [
        'voornaam',
        'achternaam',
        'tussenvoegsels',
        'email',
        'wachtwoord',
        'google_id',
    ];

    protected $hidden = [
        'wachtwoord',
    ];

    public const ROLLEN = ['gebruiker', 'organizator', 'admin'];

    public function getAuthPassword()
    {
        return $this->wachtwoord;
    }

    /** Only organisatoren and admins may use the organisator dashboard. */
    public function heeftWebToegang(): bool
    {
        return in_array($this->rol, ['organizator', 'admin'], true);
    }

    /** Only admins may open the beheer pages (/beheer) and every evenement in the dashboard. */
    public function isAdmin(): bool
    {
        return $this->rol === 'admin';
    }

    /** Blocked by an admin (Beheer > Gebruikers): no login anywhere, kaarten don't work. See AccountNietGeblokkeerd. */
    public function isGeblokkeerd(): bool
    {
        return $this->geblokkeerd_op !== null;
    }

    /** Where the organisator.* login and home send me: Beheer for an admin, the Overzicht for an organisator. */
    public function startPagina(): string
    {
        return $this->isAdmin() ? '/beheer' : '/dashboard';
    }

    public function getNameAttribute(): string
    {
        $parts = array_filter([$this->voornaam, $this->tussenvoegsels, $this->achternaam]);
        return implode(' ', $parts);
    }

    public function kaarten(): HasMany
    {
        return $this->hasMany(Kaart::class, 'gebruiker_id');
    }

    public function groepen(): BelongsToMany
    {
        return $this->belongsToMany(Groep::class, 'gebruiker_groep', 'gebruiker_id', 'groep_id')->withTimestamps();
    }

    public function opwaarderingen(): HasMany
    {
        return $this->hasMany(Opwaardering::class, 'gebruiker_id');
    }

    public function transacties(): HasMany
    {
        return $this->hasMany(Transactie::class, 'gebruiker_id');
    }

    public function munten(): HasMany
    {
        return $this->hasMany(Munt::class, 'gebruiker_id');
    }

    public function evenementen(): BelongsToMany
    {
        return $this->belongsToMany(Evenement::class, 'gebruiker_evenement', 'gebruiker_id', 'evenement_id')
            ->withPivot('geblokkeerd')
            ->withTimestamps();
    }

    public function tickets()
    {
        return $this->belongsToMany(Ticket::class, 'gebruiker_ticket', 'gebruiker_id', 'ticket_id');
    }
}
