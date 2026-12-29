<?php

namespace App\Services\Betalen;

use App\Models\Opwaardering;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\RequestException;
use Illuminate\Support\Facades\Http;

/** The only class that talks to Mollie (https://docs.mollie.com/reference/create-payment). */
class MollieService
{
    private const URL = 'https://api.mollie.com/v2';

    /** Without an API key (MOLLIE_KEY) there is nothing to pay with. */
    public function beschikbaar(): bool
    {
        return filled(config('services.mollie.key'));
    }

    /**
     * Creates the payment of this opwaardering. Never call it inside a database transaction: it can take seconds.
     *
     * Safe to call again for the same opwaardering: Mollie remembers the Idempotency-Key for an hour and gives the same
     * payment back. After that hour it makes a second payment, of which only the newest checkout_url is ever shown.
     *
     * @return array{id: string, checkout_url: string}
     *
     * @throws MollieFout
     */
    public function maakBetaling(Opwaardering $opwaardering): array
    {
        $gegevens = [
            'amount'      => ['currency' => 'EUR', 'value' => $opwaardering->amount],
            'description' => "{$opwaardering->munten} munten voor {$opwaardering->evenement->naam}",
            // Where the browser goes after paying. Not a proof of payment: that is what the webhook is for.
            'redirectUrl' => rtrim((string) config('lagapay.link_url'), '/') . "/betaald/{$opwaardering->id}",
            // Comes back with the payment, see BetalingVerwerker::vind().
            'metadata'    => ['opwaardering_id' => $opwaardering->id, 'idempotency_key' => $opwaardering->idempotency_key],
        ];

        // Mollie refuses addresses it can't reach, like localhost, so locally there may be none.
        if (filled(config('services.mollie.webhook_url'))) {
            $gegevens['webhookUrl'] = config('services.mollie.webhook_url');
        }

        try {
            $betaling = Http::withToken(config('services.mollie.key'))
                // With the gebruiker in it, so someone else's key can never lead to my payment.
                ->withHeader('Idempotency-Key', "{$opwaardering->gebruiker_id}-{$opwaardering->idempotency_key}")
                ->acceptJson()
                ->connectTimeout(3)
                ->timeout(6)
                ->retry([300, 1000], when: $this->magOpnieuw(...))
                ->post(self::URL . '/payments', $gegevens)
                ->json();
        } catch (ConnectionException $e) {
            throw new MollieFout('Mollie is niet bereikbaar.', previous: $e);
        } catch (RequestException $e) {
            throw new MollieFout(
                "Mollie gaf {$e->response->status()}: " . $e->response->json('detail'),
                geweigerd: $e->response->status() === 422,
                previous: $e,
            );
        }

        $id = data_get($betaling, 'id');
        $checkoutUrl = data_get($betaling, '_links.checkout.href');

        if (! $id || ! $checkoutUrl) {
            throw new MollieFout('Mollie gaf geen betaling terug.');
        }

        return ['id' => $id, 'checkout_url' => $checkoutUrl];
    }

    /**
     * The payment as Mollie knows it now, or null when Mollie doesn't know this id.
     *
     * @throws MollieFout
     */
    public function haalBetaling(string $mollieId): ?array
    {
        if (! $this->beschikbaar()) {
            throw new MollieFout('Er is geen Mollie-key ingesteld.');
        }

        try {
            // Mollie waits 15 seconds for our webhook, so at most two short attempts.
            return Http::withToken(config('services.mollie.key'))
                ->acceptJson()
                ->connectTimeout(3)
                ->timeout(5)
                ->retry([300], when: $this->magOpnieuw(...))
                ->get(self::URL . '/payments/' . rawurlencode($mollieId))
                ->json();
        } catch (ConnectionException $e) {
            throw new MollieFout('Mollie is niet bereikbaar.', previous: $e);
        } catch (RequestException $e) {
            if (in_array($e->response->status(), [404, 410], true)) {
                return null;
            }

            throw new MollieFout("Mollie gaf {$e->response->status()}: " . $e->response->json('detail'), previous: $e);
        }
    }

    /** Timeouts, errors at Mollie, too many requests, and 409: the same request is still being handled there. */
    private function magOpnieuw(\Throwable $e): bool
    {
        return $e instanceof ConnectionException
            || ($e instanceof RequestException && ($e->response->serverError() || in_array($e->response->status(), [409, 429], true)));
    }
}
