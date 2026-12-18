<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * An admin can block a whole account (Beheer > Gebruikers): it can't log in anywhere (AccountNietGeblokkeerd) and
     * its kaarten stop working. `geblokkeerd_op` says since when; null = not blocked. Its data stays.
     */
    public function up(): void
    {
        Schema::table('gebruikers', function (Blueprint $table) {
            $table->timestamp('geblokkeerd_op')->nullable()->after('verwijderd_op');
        });
    }

    public function down(): void
    {
        Schema::table('gebruikers', function (Blueprint $table) {
            $table->dropColumn('geblokkeerd_op');
        });
    }
};
