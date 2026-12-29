<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Resend, Postmark, AWS, and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'google' => [
        'client_id' => env('GOOGLE_CLIENT_ID'),
        'client_secret' => env('GOOGLE_CLIENT_SECRET'),
        // One callback on the main domain for both flows (Google rejects *.localhost), which
        // forwards to api.* or organisator.*, see SocialiteController::forwardGoogleCallback().
        'redirect' => env('GOOGLE_REDIRECT_URI'),
    ],

    'mollie' => [
        // test_... or live_... (Mollie dashboard > Developers > API keys). Empty = no payments.
        'key' => env('MOLLIE_KEY'),
        // Public address that Mollie calls when a payment changes. Not localhost: use a tunnel like ngrok, or leave empty.
        'webhook_url' => env('MOLLIE_WEBHOOK_URL'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

];
