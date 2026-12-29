<?php

namespace App\Services;

use Hidehalo\Nanoid\Client;
use Illuminate\Database\Eloquent\Model;

class CodeService
{
    /**
     * An unguessable nanoid of $lengte characters ([A-Za-z0-9_-]) that no row of $model has in $kolom yet.
     *
     * $opslag: how the code is stored in $kolom when not as it is (e.g. Link::hash for links kept only as a hash).
     *
     * @param  class-string<Model>  $model
     * @param  (callable(string): string)|null  $opslag
     */
    public static function uniekeCode(string $model, int $lengte, string $kolom = 'code', ?callable $opslag = null): string
    {
        do {
            // MODE_DYNAMIC uses random_bytes. The default mode uses mt_rand, whose next codes can be worked out from earlier ones.
            $code = (new Client())->generateId($lengte, Client::MODE_DYNAMIC);
        } while ($model::where($kolom, $opslag ? $opslag($code) : $code)->exists());

        return $code;
    }
}
