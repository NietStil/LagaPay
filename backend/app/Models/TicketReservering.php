<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** How many tickets of one type are held for someone whose turn it is (WachtrijPlek). */
class TicketReservering extends Model
{
    protected $table = 'ticket_reserveringen';

    public $timestamps = false;

    protected $fillable = ['plek_id', 'ticket_id', 'aantal'];

    protected function casts(): array
    {
        return ['aantal' => 'integer'];
    }
}
