<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** The queue for buying tickets (WachtrijService), and how many of a ticket type one order may have. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tickets', function (Blueprint $table) {
            $table->unsignedInteger('max_per_bestelling')->default(10)->after('capaciteit');
        });

        // One row per gebruiker in the queue of an evenement; the lowest id is first in line.
        Schema::create('wachtrij_plekken', function (Blueprint $table) {
            $table->id();
            $table->foreignId('evenement_id')->constrained('evenementen')->cascadeOnDelete();
            $table->foreignId('gebruiker_id')->constrained('gebruikers')->cascadeOnDelete();
            $table->dateTime('laatst_gezien')->comment('Laatste keer dat de app of website zich meldde');
            $table->dateTime('kiest_tot')->nullable()->comment('null = wacht nog; anders aan de beurt tot dit moment');
            $table->timestamps();
            $table->unique(['evenement_id', 'gebruiker_id']);
            $table->index(['evenement_id', 'kiest_tot']);
        });

        // The tickets held for someone whose turn it is. They count only until the kiest_tot of the plek.
        Schema::create('ticket_reserveringen', function (Blueprint $table) {
            $table->id();
            $table->foreignId('plek_id')->constrained('wachtrij_plekken')->cascadeOnDelete();
            $table->foreignId('ticket_id')->constrained('tickets')->cascadeOnDelete();
            $table->unsignedInteger('aantal');
            $table->unique(['plek_id', 'ticket_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('ticket_reserveringen');
        Schema::dropIfExists('wachtrij_plekken');
        Schema::table('tickets', function (Blueprint $table) {
            $table->dropColumn('max_per_bestelling');
        });
    }
};
