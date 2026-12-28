<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Opwaarderingen paid through Mollie. The row is saved as `open` before Mollie is called, so what we only know
     * later (`mollie_id`, `method`, `checkout_url`) can be empty. It keeps what was bought (`munten`) and for which
     * wallet (`groep_id`, null = persoonlijk), because the munten are added later, when Mollie says it is paid.
     */
    public function up(): void
    {
        Schema::table('opwaarderingen', function (Blueprint $table) {
            $table->string('mollie_id')->nullable()->change();
            $table->string('method')->nullable()->change();

            // Made by the app, one per purchase: a retry sends the same key and gets the same opwaardering.
            $table->uuid('idempotency_key')->nullable()->after('id');
            $table->unsignedInteger('munten')->nullable()->after('amount');
            $table->foreignId('groep_id')->nullable()->after('evenement_id')->constrained('groepen')->onUpdate('no action')->onDelete('no action');
            $table->text('checkout_url')->nullable()->after('mollie_id');
            // When the munten were added to the wallet. Filled = never add them again.
            $table->timestamp('bijgeschreven_op')->nullable()->after('status');

            $table->unique(['gebruiker_id', 'idempotency_key']);
        });

        // The safety net: one opwaardering can have only one transactie.
        Schema::table('transacties', function (Blueprint $table) {
            $table->unique('opwaardering_id');
        });
    }

    public function down(): void
    {
        // The foreign keys need an index, so each gets a normal one before its unique index goes (unless an earlier
        // rollback already made it).
        Schema::table('transacties', function (Blueprint $table) {
            if (! Schema::hasIndex('transacties', 'transacties_opwaardering_id_index')) {
                $table->index('opwaardering_id');
            }
            $table->dropUnique(['opwaardering_id']);
        });

        Schema::table('opwaarderingen', function (Blueprint $table) {
            if (! Schema::hasIndex('opwaarderingen', 'opwaarderingen_gebruiker_id_index')) {
                $table->index('gebruiker_id');
            }
            $table->dropUnique(['gebruiker_id', 'idempotency_key']);
            $table->dropConstrainedForeignId('groep_id');
            $table->dropColumn(['idempotency_key', 'munten', 'checkout_url', 'bijgeschreven_op']);
        });

        // mollie_id and method stay nullable: rows without them may exist by now.
    }
};
