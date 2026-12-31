<?php

namespace App\Http\Controllers\Dashboard;

use App\Http\Controllers\Controller;
use App\Models\Ticket;
use App\Services\Evenementen\TicketService;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Http\Request;

class TicketsController extends Controller {
    private const MELDINGEN = [
        'capaciteit.integer' => 'Vul een heel getal in als maximum.',
        'capaciteit.min'     => 'Het maximum is minstens 1. Laat het leeg voor onbeperkt.',
        'capaciteit.max'     => 'Het maximum is te hoog.',
        'max_per_bestelling.required' => 'Vul in hoeveel tickets iemand per bestelling mag kopen.',
        'max_per_bestelling.integer'  => 'Vul een heel getal in als maximum per bestelling.',
        'max_per_bestelling.min'      => 'Het maximum per bestelling is minstens 1.',
        'max_per_bestelling.max'      => 'Het maximum per bestelling is hoogstens ' . Ticket::HOOGSTE_MAX_PER_BESTELLING . '.',
        'verkoop_start.before_or_equal' => 'De verkoop kan niet later starten dan het evenement.',
        'verkoop_start.date' => 'Vul een geldige datum en tijd in voor de start van de verkoop.',
    ];

    public function __construct(
        protected TicketService $ticketService
    ) {}

    /** The ticket sales start before the evenement does, or together with it. */
    private function voorDeStart(Request $request): array {
        // Set by the EvenementOrganisator middleware.
        $start = $request->attributes->get('evenement')->start_datum;

        return $start ? ['before_or_equal:' . $start->toDateTimeString()] : [];
    }

    public function create(Request $request, $evenement_id) {
        $request->validate([
            'naam'   => 'required|string|max:255',
            'prijs'  => 'required|numeric|min:0',
            'munten' => 'required|integer|min:0',
            'capaciteit' => 'nullable|integer|min:1|max:1000000',
            'max_per_bestelling' => 'required|integer|min:1|max:' . Ticket::HOOGSTE_MAX_PER_BESTELLING,
            'verkoop_start' => ['nullable', 'date', ...$this->voorDeStart($request)],
        ], self::MELDINGEN);

        try {
            $this->ticketService->addTicket($evenement_id, $request->all());
            return back()->with('success', 'Ticket succesvol toegevoegd.');
        } catch (\Throwable $e) {
            return back()->withErrors(['error' => $e->getMessage()]);
        }
    }

    /** The maximum, the maximum per bestelling and the start of the ticket sales: { capaciteit, max_per_bestelling, verkoop_start }, null = onbeperkt / straight away. */
    public function update(Request $request, $evenement_id, $id) {
        // present: leaving one out is a mistake, not a way to clear it.
        $validated = $request->validate([
            'capaciteit'    => 'present|nullable|integer|min:1|max:1000000',
            'max_per_bestelling' => 'required|integer|min:1|max:' . Ticket::HOOGSTE_MAX_PER_BESTELLING,
            'verkoop_start' => ['present', 'nullable', 'date', ...$this->voorDeStart($request)],
        ], self::MELDINGEN);

        try {
            $this->ticketService->wijzigVerkoop(
                $evenement_id,
                $id,
                $validated['capaciteit'] === null ? null : (int) $validated['capaciteit'],
                $validated['verkoop_start'],
                (int) $validated['max_per_bestelling'],
            );
            return back()->with('success', 'Ticket type aangepast.');
        } catch (\DomainException $e) {
            return back()->withErrors(['capaciteit' => $e->getMessage()]);
        }
    }

    public function delete($evenement_id, $id) {
        try {
            $this->ticketService->removeTicket($evenement_id, $id);
            return back()->with('success', 'Ticket succesvol verwijderd.');
        } catch (ModelNotFoundException) {
            abort(404);
        } catch (\Throwable $e) {
            return back()->withErrors(['error' => $e->getMessage()]);
        }
    }
}
