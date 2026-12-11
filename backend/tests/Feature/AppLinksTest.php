<?php

namespace Tests\Feature;

use Tests\TestCase;

/**
 * The verification files for Universal Links (iOS) and App Links (Android): Web\AppLinksController.
 * No database needed.
 */
class AppLinksTest extends TestCase
{
    private function url(string $pad): string
    {
        // The main domain route group in routes/web.php.
        return 'http://' . parse_url(config('app.url'), PHP_URL_HOST) . $pad;
    }

    public function test_bestanden_zijn_er_pas_als_de_app_ids_zijn_ingesteld(): void
    {
        config(['lagapay.apple_team_id' => null, 'lagapay.android_sha256' => []]);

        $this->get($this->url('/.well-known/apple-app-site-association'))->assertNotFound();
        $this->get($this->url('/.well-known/assetlinks.json'))->assertNotFound();
    }

    public function test_apple_app_site_association(): void
    {
        config(['lagapay.apple_team_id' => 'ABCDE12345', 'lagapay.ios_bundle_id' => 'nl.lagapay.app']);

        $antwoord = $this->get($this->url('/.well-known/apple-app-site-association'))
            ->assertOk()
            ->assertHeader('Content-Type', 'application/json')
            ->assertJsonPath('applinks.details.0.appIDs', ['ABCDE12345.nl.lagapay.app'])
            ->assertJsonPath('applinks.details.0.appID', 'ABCDE12345.nl.lagapay.app');

        // The website's own pages under /e/{code}/ are excluded before /e/* matches.
        $components = $antwoord->json('applinks.details.0.components');
        $this->assertSame(['/' => '/e/*/*', 'exclude' => true], array_diff_key($components[0], ['comment' => 1]));
        $this->assertSame(['/e/*', '/g/*', '/t/*', '/m/*', '/k/*'], array_column(array_slice($components, 1), '/'));
        $this->assertSame(['NOT /e/*/*', '/e/*', '/g/*', '/t/*', '/m/*', '/k/*'], $antwoord->json('applinks.details.0.paths'));
    }

    public function test_assetlinks(): void
    {
        config([
            'lagapay.android_package' => 'nl.lagapay.app',
            'lagapay.android_sha256' => ['AA:BB', 'CC:DD'],
        ]);

        $this->get($this->url('/.well-known/assetlinks.json'))
            ->assertOk()
            ->assertHeader('Content-Type', 'application/json')
            ->assertExactJson([[
                'relation' => ['delegate_permission/common.handle_all_urls'],
                'target' => [
                    'namespace' => 'android_app',
                    'package_name' => 'nl.lagapay.app',
                    'sha256_cert_fingerprints' => ['AA:BB', 'CC:DD'],
                ],
            ]]);
    }
}
