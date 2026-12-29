<?php

namespace App\Services\Betalen;

use App\Enums\OpwaarderingStatus;
use App\Models\Munt;
use App\Models\Opwaardering;
use App\Services\Mobiel\PortemonneeService;
use Illuminate\Support\Facades\DB;

/** The scheduled checks (routes/console.php): what to do when a webhook never came, or a saldo is wrong. */
class BetaalControleService
{
    public function __construct(
        protected BetalingVerwerker $verwerker,
        protected PortemonneeService $portemonnee,
    ) {}

    /** Asks Mollie about every opwaardering that isn't finished. Returns how many were looked at. */
    public function controleerOpenstaande(): int
    {
        // Mollie was never reached, and after an hour it has forgotten our key. Nobody ever saw a checkout: over.
        Opwaardering::where('status', OpwaarderingStatus::Open)
            ->whereNull('mollie_id')
            ->where('created_at', '<', now()->subHour())
            ->update(['status' => OpwaarderingStatus::Expired]);

        // The first minute is for the webhook.
        $mollieIds = Opwaardering::whereIn('status', [OpwaarderingStatus::Open, OpwaarderingStatus::Pending])
            ->whereNotNull('mollie_id')
            ->where('created_at', '<', now()->subMinute())
            ->orderBy('id')
            ->pluck('mollie_id');

        foreach ($mollieIds as $mollieId) {
            // One that fails doesn't stop the rest; the next run tries it again.
            rescue(fn () => $this->verwerker->verwerk($mollieId));
        }

        return $mollieIds->count();
    }

    /** Compares every wallet of the open evenementen with its transacties. Returns how many are wrong (each is logged). */
    public function controleerSaldi(): int
    {
        return Munt::whereRelation('evenement', 'open', true)->pluck('id')
            // In a transaction both reads see the same moment, so a payment in between can't look like a mistake.
            ->filter(fn (int $id) => DB::transaction(fn () => ! $this->portemonnee->controleerSaldo(Munt::findOrFail($id))))
            ->count();
    }
}
