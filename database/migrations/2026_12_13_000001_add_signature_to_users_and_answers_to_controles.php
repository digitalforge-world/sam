<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * - users.signature : signature du contrôleur, gérée depuis l'application mobile.
 * - controles : le questionnaire du contrôle interne (réponses, autres cultures,
 *   signature du producteur) était envoyé par le mobile mais jamais enregistré.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->mediumText('signature')->nullable()->after('est_actif');
        });

        Schema::table('controles', function (Blueprint $table) {
            $table->foreignId('village_id')->nullable()->after('producteur_id')->constrained()->nullOnDelete();
            $table->foreignId('organisation_id')->nullable()->after('village_id')->constrained('organisation_paysannes')->nullOnDelete();
            $table->json('reponses_part1')->nullable()->after('campagne');
            $table->json('reponses_part2')->nullable()->after('reponses_part1');
            $table->json('autres_cultures')->nullable()->after('reponses_part2');
            $table->mediumText('signature_producteur')->nullable()->after('autres_cultures');
        });
    }

    public function down(): void
    {
        Schema::table('controles', function (Blueprint $table) {
            $table->dropConstrainedForeignId('organisation_id');
            $table->dropConstrainedForeignId('village_id');
            $table->dropColumn(['reponses_part1', 'reponses_part2', 'autres_cultures', 'signature_producteur']);
        });

        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn('signature');
        });
    }
};
