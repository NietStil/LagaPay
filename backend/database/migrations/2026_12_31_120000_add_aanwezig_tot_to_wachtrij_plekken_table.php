<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** Until when someone who waits counts as present: further back in the queue you're asked to report less often. */
    public function up(): void
    {
        Schema::table('wachtrij_plekken', function (Blueprint $table) {
            $table->dateTime('aanwezig_tot')->nullable()->after('laatst_gezien')->comment('Daarna wordt deze plek overgeslagen');
        });
    }

    public function down(): void
    {
        Schema::table('wachtrij_plekken', function (Blueprint $table) {
            $table->dropColumn('aanwezig_tot');
        });
    }
};
