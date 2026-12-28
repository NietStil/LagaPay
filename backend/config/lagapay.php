<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Link URL
    |--------------------------------------------------------------------------
    |
    | Base URL of the shareable links that the app opens as deep links:
    | {link_url}/e/{evenement.code} and {link_url}/g/{groep.code}.
    |
    */

    'link_url' => env('LAGAPAY_LINK_URL', 'https://lagapay.nl'),

    /*
    |--------------------------------------------------------------------------
    | App
    |--------------------------------------------------------------------------
    |
    | How the website opens the app for a link: its URL scheme, and the Android
    | package (so Chrome falls back to buying tickets online when the app isn't
    | installed). See frontend/app.json.
    |
    */

    'app_scheme' => env('LAGAPAY_APP_SCHEME', 'lagapay'),

    'android_package' => env('LAGAPAY_ANDROID_PACKAGE', 'nl.lagapay.app'),

    /*
    |--------------------------------------------------------------------------
    | Universal Links (iOS) and App Links (Android)
    |--------------------------------------------------------------------------
    |
    | With these, https://lagapay.nl/e/{code} (and /g/, /t/, /m/, /k/) opens the
    | app straight away when it's installed, otherwise the website. The phone
    | checks that this domain trusts the app by downloading
    | /.well-known/apple-app-site-association and /.well-known/assetlinks.json
    | (Web\AppLinksController). Each file is only served (else 404) once its
    | values are set; they must match frontend/app.json.
    |
    | apple_team_id: Apple Developer Team ID (developer.apple.com > Membership).
    | android_sha256: SHA-256 fingerprints of the app's signing key(s),
    | comma-separated ("eas credentials -p android", or Play Console > App
    | signing). Add the Play App Signing key and your upload/debug key.
    |
    */

    'ios_bundle_id' => env('LAGAPAY_IOS_BUNDLE_ID', 'nl.lagapay.app'),

    'apple_team_id' => env('LAGAPAY_APPLE_TEAM_ID'),

    'android_sha256' => array_values(array_filter(array_map('trim', explode(',', (string) env('LAGAPAY_ANDROID_SHA256', ''))))),

    /*
    |--------------------------------------------------------------------------
    | Is local
    |--------------------------------------------------------------------------
    |
    | Turns on the development shortcuts, all together:
    | - test betaling: until tickets are paid through Mollie, tickets kopen is
    |   booked straight away without a payment (BetaalService);
    | - dev scan: the app can scan your own ticket at the entrance and pay at
    |   a terminal as if your kaart was scanned (otherwise those routes 404);
    | - dev opwaarderen: munten without paying (otherwise 404).
    | On only for APP_ENV=local, so a production deploy can't hand out free
    | munten or tickets by accident.
    |
    */

    'is_local' => env('APP_ENV') === 'local',

];
