<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Paying back a terminal sale: a transactie of type `terugbetaling` (+) that points to the sale. Unique, so the
     * database itself refuses to pay a sale back twice. `geboekt_door` is the account whose terminal paid it back.
     */
    public function up(): void
    {
        Schema::table('transacties', function (Blueprint $table) {
            $table->foreignId('terugbetaling_van')->nullable()->unique()->constrained('transacties')->onUpdate('no action')->onDelete('no action');
            $table->foreignId('geboekt_door')->nullable()->constrained('gebruikers')->onUpdate('no action')->onDelete('no action');
        });
    }

    public function down(): void
    {
        Schema::table('transacties', function (Blueprint $table) {
            $table->dropForeign(['terugbetaling_van']);
            $table->dropForeign(['geboekt_door']);
        });
        Schema::table('transacties', function (Blueprint $table) {
            $table->dropUnique(['terugbetaling_van']);
            $table->dropColumn(['terugbetaling_van', 'geboekt_door']);
        });
    }
};
