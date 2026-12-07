<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * A kaart's NFC UID belongs to one kaart: scanning it in the app (POST /evenementen/{id}/kaarten/scan) and at
     * the terminal looks the kaart up by uid, so two rows with the same uid would make it unclear whose wallet pays.
     */
    public function up(): void
    {
        Schema::table('kaarten', function (Blueprint $table) {
            $table->unique('uid');
        });
    }

    public function down(): void
    {
        Schema::table('kaarten', function (Blueprint $table) {
            $table->dropUnique(['uid']);
        });
    }
};
