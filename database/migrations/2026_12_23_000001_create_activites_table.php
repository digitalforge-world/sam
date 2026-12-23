<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Journal des actions envoyées par les contrôleurs depuis l'application mobile,
 * pour que l'administration sache ce qui arrive sur le serveur (cloche + page « Activité terrain »).
 *
 * users.activite_vue_id : dernière activité vue par l'utilisateur (compteur « non vues »).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('activites', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('type', 30);      // controle, identification, producteur, parcelle…
            $table->string('action', 30);    // creation, modification, suppression, renvoi…
            $table->unsignedBigInteger('sujet_id')->nullable();
            $table->string('libelle')->nullable();
            $table->json('details')->nullable();
            $table->timestamps();

            $table->index(['type', 'sujet_id']);
            $table->index('created_at');
        });

        Schema::table('users', function (Blueprint $table) {
            $table->unsignedBigInteger('activite_vue_id')->nullable()->after('signature');
        });

        $this->reprendreLHistorique();
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn('activite_vue_id');
        });
        Schema::dropIfExists('activites');
    }

    /**
     * Reprend les contrôles et identifications déjà envoyés par les contrôleurs,
     * pour que le journal ne soit pas vide. Ils sont marqués comme déjà vus.
     */
    private function reprendreLHistorique(): void
    {
        if (! Schema::hasTable('model_has_roles') || ! Schema::hasTable('roles')) {
            return;
        }

        $controleurs = DB::table('model_has_roles')
            ->join('roles', 'roles.id', '=', 'model_has_roles.role_id')
            ->where('roles.name', 'controleur')
            ->pluck('model_has_roles.model_id');

        if ($controleurs->isEmpty()) {
            return;
        }

        $producteur = function ($id) {
            $p = $id ? DB::table('producteurs')->where('id', $id)->first(['nom', 'prenom']) : null;
            return $p ? trim($p->nom . ' ' . $p->prenom) : null;
        };

        $lignes = [];

        foreach (DB::table('controles')->whereIn('controleur_id', $controleurs)->orderBy('created_at')->get() as $c) {
            $culture = $c->culture_id ? DB::table('cultures')->where('id', $c->culture_id)->value('nom') : null;
            $part1 = json_decode($c->reponses_part1 ?? 'null', true);
            $lignes[] = [
                'user_id' => $c->controleur_id,
                'type' => 'controle',
                'action' => 'creation',
                'sujet_id' => $c->id,
                'libelle' => implode(' · ', array_filter([$c->numero, $producteur($c->producteur_id), $culture])),
                'details' => is_array($part1)
                    ? json_encode(['non_conformites' => count(array_filter(array_slice($part1, 0, 13), fn ($r) => is_array($r) && empty($r['conforme'])))])
                    : null,
                'created_at' => $c->created_at,
                'updated_at' => $c->created_at,
            ];
        }

        foreach (DB::table('identifications')->whereIn('controleur_id', $controleurs)->orderBy('created_at')->get() as $i) {
            $lignes[] = [
                'user_id' => $i->controleur_id,
                'type' => 'identification',
                'action' => 'creation',
                'sujet_id' => $i->id,
                'libelle' => implode(' · ', array_filter([$i->numero ?? null, $i->nom_parcelle ?? null, $producteur($i->producteur_id)])),
                'details' => null,
                'created_at' => $i->created_at,
                'updated_at' => $i->created_at,
            ];
        }

        usort($lignes, fn ($a, $b) => strcmp((string) $a['created_at'], (string) $b['created_at']));
        foreach (array_chunk($lignes, 200) as $paquet) {
            DB::table('activites')->insert($paquet);
        }

        $dernier = DB::table('activites')->max('id');
        if ($dernier) {
            DB::table('users')->update(['activite_vue_id' => $dernier]);
        }
    }
};
