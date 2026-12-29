<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * One munten row per wallet, so there is exactly one row to lock when the saldo changes. A wallet belongs to a
     * gebruiker (persoonlijk) or to a groep, never both. Empty values don't count as duplicates in a unique index,
     * so each kind of wallet has its own.
     * Existing rows are not converted: reseed (make fresh).
     */
    public function up(): void
    {
        Schema::table('munten', function (Blueprint $table) {
            $table->unique(['gebruiker_id', 'evenement_id']);
            $table->unique(['groep_id', 'evenement_id']);
        });

        if ($this->kentCheck()) {
            DB::statement('ALTER TABLE munten ADD CONSTRAINT munten_een_eigenaar
                CHECK ((gebruiker_id IS NULL) <> (groep_id IS NULL))');
        }
    }

    public function down(): void
    {
        if ($this->kentCheck()) {
            DB::statement('ALTER TABLE munten DROP CONSTRAINT munten_een_eigenaar');
        }

        // The foreign keys need an index, so each gets a normal one before its unique index goes (unless an earlier
        // rollback already made it).
        Schema::table('munten', function (Blueprint $table) {
            foreach (['gebruiker_id', 'groep_id'] as $kolom) {
                if (! Schema::hasIndex('munten', "munten_{$kolom}_index")) {
                    $table->index($kolom);
                }
                $table->dropUnique([$kolom, 'evenement_id']);
            }
        });
    }

    /** SQLite (the tests) can't add a check to an existing table. */
    private function kentCheck(): bool
    {
        return in_array(DB::getDriverName(), ['mysql', 'mariadb'], true);
    }
};
