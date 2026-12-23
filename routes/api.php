<?php

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\LocationController;

Route::name('api.')->group(function () {
    Route::post('/login', [AuthController::class, 'login']);

    // Public lookups for Locations (Accessible only to Web Dashboard or with Auth)
    Route::get('/regions', [LocationController::class, 'regions']);
    Route::get('/prefectures', [LocationController::class, 'prefectures']);
    Route::get('/communes', [LocationController::class, 'communes']);
    Route::get('/cantons', [LocationController::class, 'cantons']);

    // JournaliserActiviteMobile : chaque envoi réussi du mobile apparaît dans « Activité terrain » (administration)
    Route::middleware(['auth:sanctum', \App\Http\Middleware\CheckActiveApi::class, \App\Http\Middleware\JournaliserActiviteMobile::class])->group(function () {
        Route::post('/logout', [AuthController::class, 'logout']);
        Route::get('/user', [AuthController::class, 'user']);

        // Profil du contrôleur (mobile)
        Route::put('/user', [\App\Http\Controllers\Api\ProfileApiController::class, 'update']);
        Route::put('/user/password', [\App\Http\Controllers\Api\ProfileApiController::class, 'updatePassword']);
        Route::get('/user/signature', [\App\Http\Controllers\Api\ProfileApiController::class, 'signature']);
        Route::put('/user/signature', [\App\Http\Controllers\Api\ProfileApiController::class, 'updateSignature']);
        Route::delete('/user/signature', [\App\Http\Controllers\Api\ProfileApiController::class, 'deleteSignature']);

        Route::get('/villages', [LocationController::class, 'villages']);
        Route::get('/villages/{village}', [LocationController::class, 'village']);
        Route::get('/zones', [LocationController::class, 'zones']);
        Route::get('/cultures', [\App\Http\Controllers\Api\CultureApiController::class, 'index']);
        Route::get('/parametres', [\App\Http\Controllers\Api\ParametreApiController::class, 'index']);

        // Protected Actions
        Route::post('/villages', [LocationController::class, 'store_village']);

        // Resources
        Route::apiResource('producteurs', \App\Http\Controllers\Api\ProducteurApiController::class);
        Route::apiResource('parcelles', \App\Http\Controllers\Api\ParcelleApiController::class);
        Route::apiResource('organisations', \App\Http\Controllers\Api\OrganisationPaysanneApiController::class);
        
        Route::apiResource('identifications', \App\Http\Controllers\Api\IdentificationApiController::class);
        Route::apiResource('controles', \App\Http\Controllers\Api\ControleApiController::class);
        Route::apiResource('arbres', \App\Http\Controllers\Api\ArbreApiController::class);
    });
});
