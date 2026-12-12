<?php

namespace App\Providers;

use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Outils de développement (require-dev), exclus de la découverte automatique
     * dans composer.json (extra.laravel.dont-discover).
     *
     * Pourquoi : la production est déployée sans ces paquets (composer install --no-dev).
     * S'ils restent listés dans le cache des paquets, Laravel plante au démarrage
     * (« Class "Fruitcake\LaravelDebugbar\ServiceProvider" not found »).
     * On les enregistre donc ici, uniquement hors production et s'ils sont installés.
     */
    private const DEV_PROVIDERS = [
        'Fruitcake\LaravelDebugbar\ServiceProvider',
        'Laravel\Pail\PailServiceProvider',
        'Laravel\Sail\SailServiceProvider',
        'Laravel\Sentinel\SentinelServiceProvider',
        'Laravel\Telescope\TelescopeServiceProvider',
        'NunoMaduro\Collision\Adapters\Laravel\CollisionServiceProvider',
    ];

    /**
     * Register any application services.
     */
    public function register(): void
    {
        if (! $this->app->isProduction()) {
            foreach (self::DEV_PROVIDERS as $provider) {
                if (class_exists($provider)) {
                    $this->app->register($provider);
                }
            }
        }
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        //
    }
}
