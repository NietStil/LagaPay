<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;

/**
 * The two files phones download to check that lagapay.nl trusts the app, so a tap on https://lagapay.nl/e/{code}
 * (and /g/, /t/, /m/, /k/, /betaald/) opens the app instead of the website (Universal Links on iOS, App Links on Android).
 * Built from config/lagapay.php, so each environment can have its own app IDs; 404 until they are set.
 *
 * Only /e/{code} itself goes to the app: /e/{code}/tickets (buying) is a website page.
 * Keep these paths in step with android.intentFilters in frontend/app.json and with the app's routes.
 */
class AppLinksController extends Controller
{
    /** The paths the app opens, besides /e/{code}. */
    private const APP_PADEN = ['/g/*', '/t/*', '/m/*', '/k/*', '/betaald/*'];

    /** GET /.well-known/apple-app-site-association */
    public function apple(): JsonResponse
    {
        $teamId = (string) config('lagapay.apple_team_id');
        abort_if($teamId === '', 404);

        $appId = $teamId . '.' . config('lagapay.ios_bundle_id');

        return response()->json([
            'applinks' => [
                'details' => [
                    [
                        // iOS 13+.
                        'appIDs' => [$appId],
                        'components' => [
                            ['/' => '/e/*/*', 'exclude' => true, 'comment' => 'Kopen en mijn tickets op de website'],
                            ['/' => '/e/*'],
                            ...array_map(fn (string $pad) => ['/' => $pad], self::APP_PADEN),
                        ],
                        // Older iOS.
                        'appID' => $appId,
                        'paths' => ['NOT /e/*/*', '/e/*', ...self::APP_PADEN],
                    ],
                ],
            ],
        ], options: JSON_UNESCAPED_SLASHES);
    }

    /** GET /.well-known/assetlinks.json */
    public function android(): JsonResponse
    {
        $vingerafdrukken = config('lagapay.android_sha256');
        abort_if(empty($vingerafdrukken), 404);

        return response()->json([
            [
                'relation' => ['delegate_permission/common.handle_all_urls'],
                'target' => [
                    'namespace' => 'android_app',
                    'package_name' => config('lagapay.android_package'),
                    'sha256_cert_fingerprints' => $vingerafdrukken,
                ],
            ],
        ], options: JSON_UNESCAPED_SLASHES);
    }
}
