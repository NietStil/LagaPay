<?php

use Hidehalo\Nanoid\Client;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * One table for every shared link (see App\Models\Link): code, when it was made, expires, was used or replaced.
     * The owning rows point to it instead of holding the code.
     *
     * Links that hand over money (ticket for a friend, munten) keep only the sha256 of their code (`code_hash`): the
     * plain code is in the message that was sent and nowhere else. Existing codes are hashed as they are, so links
     * already sent keep working. Evenement, groep and terminal codes are shown again, so they stay plain (`code`).
     */
    public function up(): void
    {
        Schema::create('links', function (Blueprint $table) {
            $table->id();
            $table->string('soort', 16);
            // Exactly one of the two: `code` for evenement / groep / terminal, `code_hash` for ticket / munten.
            $table->string('code', 32)->nullable()->unique();
            $table->char('code_hash', 64)->nullable()->unique();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('verloopt_op')->nullable();
            $table->timestamp('gebruikt_op')->nullable();
            $table->timestamp('ingetrokken_op')->nullable();
            $table->index('soort');
        });

        Schema::table('evenementen', function (Blueprint $table) {
            $table->foreignId('link_id')->nullable()->unique()->constrained('links')->nullOnDelete();
            $table->foreignId('terminal_link_id')->nullable()->unique()->constrained('links')->nullOnDelete();
        });
        Schema::table('groepen', function (Blueprint $table) {
            $table->foreignId('link_id')->nullable()->unique()->constrained('links')->nullOnDelete();
        });
        Schema::table('gebruiker_ticket', function (Blueprint $table) {
            $table->foreignId('deel_link_id')->nullable()->unique()->constrained('links')->nullOnDelete();
        });
        Schema::table('munt_overdrachten', function (Blueprint $table) {
            $table->foreignId('link_id')->nullable()->unique()->constrained('links')->nullOnDelete();
        });

        $link = fn (array $velden) => DB::table('links')->insertGetId($velden + ['created_at' => now()]);

        foreach (DB::table('evenementen')->get(['id', 'code', 'terminal_code']) as $evenement) {
            DB::table('evenementen')->where('id', $evenement->id)->update([
                'link_id'          => $evenement->code !== null ? $link(['soort' => 'evenement', 'code' => $evenement->code]) : null,
                'terminal_link_id' => $evenement->terminal_code !== null ? $link(['soort' => 'terminal', 'code' => $evenement->terminal_code]) : null,
            ]);
        }

        foreach (DB::table('groepen')->get(['id', 'code', 'created_at']) as $groep) {
            if ($groep->code !== null) {
                $id = $link(['soort' => 'groep', 'code' => $groep->code, 'created_at' => $groep->created_at ?? now()]);
                DB::table('groepen')->where('id', $groep->id)->update(['link_id' => $id]);
            }
        }

        // Only tickets that can still be given away keep their link (used tickets can't).
        foreach (DB::table('gebruiker_ticket')->whereNotNull('deel_code')->where('gebruikt', false)->get(['id', 'deel_code']) as $ticket) {
            $id = $link(['soort' => 'ticket', 'code_hash' => hash('sha256', $ticket->deel_code)]);
            DB::table('gebruiker_ticket')->where('id', $ticket->id)->update(['deel_link_id' => $id]);
        }

        foreach (DB::table('munt_overdrachten')->get(['id', 'code', 'created_at', 'opgehaald_op']) as $overdracht) {
            $id = $link([
                'soort'       => 'munten',
                'code_hash'   => hash('sha256', $overdracht->code),
                'created_at'  => $overdracht->created_at,
                'verloopt_op' => $overdracht->created_at ? \Illuminate\Support\Carbon::parse($overdracht->created_at)->addMinutes(10) : now(),
                'gebruikt_op' => $overdracht->opgehaald_op,
            ]);
            DB::table('munt_overdrachten')->where('id', $overdracht->id)->update(['link_id' => $id]);
        }

        Schema::table('evenementen', function (Blueprint $table) {
            $table->dropUnique(['code']);
            $table->dropUnique(['terminal_code']);
        });
        Schema::table('evenementen', function (Blueprint $table) {
            $table->dropColumn(['code', 'terminal_code']);
        });
        Schema::table('groepen', function (Blueprint $table) {
            $table->dropColumn('code');
        });
        Schema::table('gebruiker_ticket', function (Blueprint $table) {
            $table->dropUnique(['deel_code']);
        });
        Schema::table('gebruiker_ticket', function (Blueprint $table) {
            $table->dropColumn('deel_code');
        });
        Schema::table('munt_overdrachten', function (Blueprint $table) {
            $table->dropUnique(['code']);
        });
        Schema::table('munt_overdrachten', function (Blueprint $table) {
            $table->dropColumn(['code', 'opgehaald_op']);
        });
    }

    /**
     * Back to codes on the rows. Plain codes return as they were; hashed codes can't be recovered, so tickets get a
     * new link code (links already sent stop working) and munten links get a random, unusable code.
     */
    public function down(): void
    {
        Schema::table('evenementen', function (Blueprint $table) {
            $table->string('code')->nullable()->unique();
            $table->string('terminal_code')->nullable()->unique();
        });
        Schema::table('groepen', function (Blueprint $table) {
            $table->string('code')->nullable();
        });
        Schema::table('gebruiker_ticket', function (Blueprint $table) {
            $table->string('deel_code', 32)->nullable()->unique()->after('code');
        });
        Schema::table('munt_overdrachten', function (Blueprint $table) {
            $table->string('code', 32)->nullable()->unique();
            $table->timestamp('opgehaald_op')->nullable();
        });

        $code = fn (?int $linkId) => $linkId ? DB::table('links')->where('id', $linkId)->value('code') : null;
        $nieuw = fn () => (new Client())->generateId(20);

        foreach (DB::table('evenementen')->get(['id', 'link_id', 'terminal_link_id']) as $evenement) {
            DB::table('evenementen')->where('id', $evenement->id)->update([
                'code'          => $code($evenement->link_id),
                'terminal_code' => $code($evenement->terminal_link_id),
            ]);
        }
        foreach (DB::table('groepen')->get(['id', 'link_id']) as $groep) {
            DB::table('groepen')->where('id', $groep->id)->update(['code' => $code($groep->link_id)]);
        }
        foreach (DB::table('gebruiker_ticket')->pluck('id') as $id) {
            DB::table('gebruiker_ticket')->where('id', $id)->update(['deel_code' => $nieuw()]);
        }
        foreach (DB::table('munt_overdrachten')->get(['id', 'link_id']) as $overdracht) {
            DB::table('munt_overdrachten')->where('id', $overdracht->id)->update([
                'code'         => $nieuw(),
                'opgehaald_op' => $overdracht->link_id ? DB::table('links')->where('id', $overdracht->link_id)->value('gebruikt_op') : null,
            ]);
        }

        Schema::table('evenementen', function (Blueprint $table) {
            $table->dropConstrainedForeignId('link_id');
            $table->dropConstrainedForeignId('terminal_link_id');
        });
        Schema::table('groepen', function (Blueprint $table) {
            $table->dropConstrainedForeignId('link_id');
        });
        Schema::table('gebruiker_ticket', function (Blueprint $table) {
            $table->dropConstrainedForeignId('deel_link_id');
        });
        Schema::table('munt_overdrachten', function (Blueprint $table) {
            $table->dropConstrainedForeignId('link_id');
        });

        Schema::dropIfExists('links');
    }
};
