<?php

namespace App\Services\Evenementen;

use App\Models\Evenement;
use App\Models\Link;
use App\Models\Munt;
use App\Models\Product;
use App\Models\Transactie;
use Illuminate\Support\Facades\DB;

class EvenementService {
    public function getEvenementen($id) {
        return Evenement::withCount([
                'tickets',
                'producten',
                'groepen',
                'deelnemers as deelnemers_count' => fn ($query) => $query->where('gebruiker_evenement.geblokkeerd', false),
            ])
            ->with([
                'tickets' => function ($query) {
                    $query->withCount('gebruikers');
                },
                'productCategorieen.producten',
                'kaarten',
            ])
            ->findOrFail($id);
    }

    public function createEvenement(int $gebruiker_id, array $data): Evenement {
        return Evenement::create([
            'naam'                => $data['naam'],
            'gebruiker'           => $gebruiker_id,
            'open'                => true,
            'start_datum'         => $data['start_datum'],
            'eind_datum'          => $data['eind_datum'],
            'telefoon_betaling'   => $data['telefoon_betaling'],
            'munten_terugstorten' => $data['munten_terugstorten'],
            // Turned on by its first ticket (Ticket::booted).
            'heeft_tickets'       => false,
            'munt_prijs'          => $data['munt_prijs'],
            // The join link and the terminal code (links) are made by Evenement's creating hook.
        ]);
    }

    public function deleteEvenement(int $id): void {
        $evenement = Evenement::findOrFail($id);

        // All foreign keys use "no action", so dependents are removed explicitly, children first.
        DB::transaction(function () use ($evenement) {
            $groepIds = $evenement->groepen()->pluck('id');
            $ticketIds = $evenement->tickets()->pluck('id');

            // Its links go too: the bulk deletes below don't run the models' deleted hooks.
            $linkIds = collect([$evenement->link_id, $evenement->terminal_link_id])
                ->merge($evenement->groepen()->pluck('link_id'))
                ->merge(DB::table('gebruiker_ticket')->whereIn('ticket_id', $ticketIds)->pluck('deel_link_id'))
                ->merge(DB::table('munt_overdrachten')->where('evenement_id', $evenement->id)->pluck('link_id'))
                ->filter()
                ->all();

            // Rows of other evenementen may still reference this evenement's groepen or transacties.
            Munt::whereIn('groep_id', $groepIds)->where('evenement_id', '!=', $evenement->id)->update(['groep_id' => null]);
            Transactie::whereIn('groep_id', $groepIds)->where('evenement_id', '!=', $evenement->id)->update(['groep_id' => null]);
            Munt::whereIn('laatste_transactie', $evenement->transacties()->select('id'))
                ->where('evenement_id', '!=', $evenement->id)
                ->update(['laatste_transactie' => null]);

            $evenement->munten()->delete();
            // Terugbetalingen point to the sale they paid back, so they go first.
            $evenement->transacties()->whereNotNull('terugbetaling_van')->delete();
            $evenement->transacties()->delete();
            $evenement->opwaarderingen()->delete();

            DB::table('gebruiker_groep')->whereIn('groep_id', $groepIds)->delete();
            $evenement->groepen()->delete();

            DB::table('gebruiker_ticket')->whereIn('ticket_id', $ticketIds)->delete();
            $evenement->tickets()->delete();

            Product::whereIn('categorie_id', $evenement->productCategorieen()->select('id'))->delete();
            $evenement->productCategorieen()->delete();

            // Kaarten belong to a gebruiker and stay; their kaart_koppelingen go with the evenement (cascade).

            $evenement->deelnemers()->detach();
            DB::table('munt_overdrachten')->where('evenement_id', $evenement->id)->delete();
            $evenement->delete();
            Link::whereIn('id', $linkIds)->delete();
        });
    }

    public function joinByCode(string $code, int $gebruikerId): Evenement {
        $evenement = Evenement::metCode($code)->firstOrFail();

        if (! $evenement->open) {
            throw new \DomainException('Dit evenement is gesloten.');
        }

        app(DeelnemersService::class)->deelnemerToevoegen($evenement->id, $gebruikerId);

        return $evenement;
    }
}
