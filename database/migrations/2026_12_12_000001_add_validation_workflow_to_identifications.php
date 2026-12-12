<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Circuit de validation des identifications :
 * contrôleur (soumet) → admin (approuve / rejette avec motif) → contrôleur (corrige et renvoie).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('identifications', function (Blueprint $table) {
            $table->text('motif_rejet')->nullable()->after('approbation');
            $table->foreignId('valide_par')->nullable()->after('motif_rejet')->constrained('users')->nullOnDelete();
            $table->timestamp('valide_le')->nullable()->after('valide_par');
            $table->unsignedSmallInteger('soumissions')->default(1)->after('valide_le');
            $table->timestamp('resoumis_le')->nullable()->after('soumissions');
            // Parcelle créée automatiquement à la soumission : mise à jour lors des corrections
            $table->foreignId('parcelle_id')->nullable()->after('producteur_id')->constrained('parcelles')->nullOnDelete();
        });

        // Journal des décisions (traçabilité pour la certification)
        Schema::create('identification_validations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('identification_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('action', 20); // SOUMISE | RESOUMISE | APPROUVEE | REJETEE
            $table->text('motif')->nullable();
            $table->timestamps();
            $table->index(['identification_id', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('identification_validations');

        Schema::table('identifications', function (Blueprint $table) {
            $table->dropConstrainedForeignId('parcelle_id');
            $table->dropConstrainedForeignId('valide_par');
            $table->dropColumn(['motif_rejet', 'valide_le', 'soumissions', 'resoumis_le']);
        });
    }
};
