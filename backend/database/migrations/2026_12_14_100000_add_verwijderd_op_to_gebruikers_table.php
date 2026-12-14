<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * A deleted account is anonymised, not removed: its transacties, opwaarderingen and tickets have to stay for the
     * books. `verwijderd_op` says when, see AccountVerwijderService.
     */
    public function up(): void
    {
        Schema::table('gebruikers', function (Blueprint $table) {
            $table->timestamp('verwijderd_op')->nullable()->after('google_id');
        });
    }

    public function down(): void
    {
        Schema::table('gebruikers', function (Blueprint $table) {
            $table->dropColumn('verwijderd_op');
        });
    }
};
