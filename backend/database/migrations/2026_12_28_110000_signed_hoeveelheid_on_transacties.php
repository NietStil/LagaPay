<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /** Types that take munten out of a wallet. Written out here: a migration must not change when the code does. */
    private const NEGATIEF = ['uitgave', 'terugstorting', 'overdracht_uit'];

    /**
     * transacties.hoeveelheid gets a sign: negative when munten leave the wallet, positive when they come in. The
     * saldo of a wallet is then simply the sum of its transacties. The database refuses a row with the wrong sign,
     * so a new type that takes munten out also needs a migration that adds it to this check.
     * Existing rows are not converted: reseed (make fresh).
     */
    public function up(): void
    {
        if ($this->kentCheck()) {
            $types = "'" . implode("', '", self::NEGATIEF) . "'";

            DB::statement("ALTER TABLE transacties ADD CONSTRAINT transacties_hoeveelheid_teken
                CHECK (CASE WHEN type IN ({$types}) THEN hoeveelheid <= 0 ELSE hoeveelheid >= 0 END)");
        }
    }

    public function down(): void
    {
        if ($this->kentCheck()) {
            DB::statement('ALTER TABLE transacties DROP CONSTRAINT transacties_hoeveelheid_teken');
        }
    }

    /** SQLite (the tests) can't add a check to an existing table. */
    private function kentCheck(): bool
    {
        return in_array(DB::getDriverName(), ['mysql', 'mariadb'], true);
    }
};
