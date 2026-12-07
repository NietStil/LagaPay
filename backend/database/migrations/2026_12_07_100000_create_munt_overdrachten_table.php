<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Sharing munten with a friend: a link ({link_url}/m/{code}) for an amount of my persoonlijke munten, valid for
     * 10 minutes after `created_at` (MuntOverdracht::GELDIG_MINUTEN). Nothing leaves my saldo until a friend claims it; claiming books an `overdracht_uit` transactie on me and an
     * `overdracht_in` on them (both kept here), and the link stops working.
     */
    public function up(): void
    {
        Schema::create('munt_overdrachten', function (Blueprint $table) {
            $table->id();
            $table->string('code', 32)->unique();
            $table->foreignId('evenement_id')->constrained('evenementen')->cascadeOnDelete();
            // Not foreign keys, like ticket_overdrachten: they say who gave it to whom, also after an account is deleted.
            $table->unsignedBigInteger('van_gebruiker_id')->index();
            $table->unsignedBigInteger('naar_gebruiker_id')->nullable()->index();
            $table->unsignedInteger('hoeveelheid');
            $table->unsignedBigInteger('uit_transactie_id')->nullable();
            $table->unsignedBigInteger('in_transactie_id')->nullable();
            $table->timestamp('opgehaald_op')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('munt_overdrachten');
    }
};
