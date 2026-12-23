<?php

namespace App\Support;

/**
 * Questionnaire du contrôle interne, dans l'ordre de l'application mobile
 * (ofca-app/src/screens/Controles/questionnaire.js, QUESTIONS_PART_1).
 * Les réponses sont enregistrées par position : l'ordre doit rester identique.
 */
final class QuestionnaireControle
{
    /** [titre court, question complète] */
    public const POINTS = [
        ['Produits non autorisés', "Utilisation de produits non autorisés (herbicides, engrais chimiques ou fumures organiques provenant d'élevage intensif, produits phytosanitaires, etc.) sur la parcelle bio"],
        ['Zone tampon', "Existence d'une zone tampon d'au moins 2 mètres entre les parcelles bio et les parcelles conventionnelles voisines (pas applicable lorsque la parcelle conventionnelle est en jachère)"],
        ['Proximité d\'une zone de pollution', "Parcelles proches d'une zone de pollution (carrière, usine, habitations, etc.)"],
        ['Fertilité des sols', "Gestion durable de la fertilité des sols (préparation du sol, gestion des résidus de récolte, lutte contre l'érosion, apport de fertilisants organiques)"],
        ['Plan de rotation', "Le producteur a un plan de rotation bien défini sur l'ensemble de ses parcelles bio"],
        ['Biodiversité', "Biodiversité (présence d'arbres, haies, zones à haute valeur écologique, existence de bandes naturelles)"],
        ['Culture parallèle', "Existence de culture parallèle (le producteur a une autre parcelle de la culture certifiée non enregistrée dans le projet bio)"],
        ['Hygiène de la parcelle', "Pratique d'hygiène de la parcelle (présence de sachets plastiques ou autres emballages plastiques, de matières fécales d'origine animale ou humaine, autres matières polluantes)"],
        ['Origine du matériel végétal (MRV)', "Origine du matériel de reproduction végétal (MRV)"],
        ['Concordance des déclarations', "Concordance des données entre les déclarations du producteur et la fiche de suivi (nombre/superficies des parcelles bio enregistrées, les autres cultures du producteur et les pratiques culturales, les superficies de ou des cultures à certifier, etc.)"],
        ['Récolte et post-récolte', "Gestion récolte et post-récolte / mesures de séparation lors des opérations suivantes : récolte, battage, vannage, emballage, transport, stockage, vente, etc."],
        ['Règlementation interne', "Connaissances et respect de la règlementation interne (participation aux réunions, règles de base en AB…)"],
        ['Cultures conventionnelles de l\'exploitation', "Conduite des cultures conventionnelles dans l'exploitation (risque d'utilisation de produit chimique de synthèse, changement de parcelles conventionnelles, notification du changement de parcelle…)"],
    ];

    /**
     * Les 13 points avec les réponses du contrôleur (constat + plan d'action).
     * Retourne [] si le contrôle n'a pas de questionnaire (saisie web, ancienne version).
     */
    public static function points(?array $part1, ?array $part2): array
    {
        if (! is_array($part1) || $part1 === []) {
            return [];
        }

        $points = [];
        foreach (self::POINTS as $i => [$titre, $question]) {
            // Point sans réponse (ancienne version de l'application) : ni conforme ni non conforme
            if (! is_array($part1[$i] ?? null)) {
                continue;
            }
            $r1 = $part1[$i];
            $r2 = is_array($part2[$i] ?? null) ? $part2[$i] : [];
            $delai = (int) ($r2['delai'] ?? 0);

            $points[] = [
                'numero' => $i + 1,
                'titre' => $titre,
                'question' => $question,
                'conforme' => (bool) ($r1['conforme'] ?? false),
                'commentaires' => self::lignes($r1['commentaire'] ?? ''),
                'actions' => self::lignes($r2['action'] ?? ''),
                'responsables' => self::lignes($r2['responsable'] ?? ''),
                'delai' => $delai > 0 ? $delai : null,
                'suivi' => (bool) ($r2['besoinSuivi'] ?? false),
            ];
        }

        return $points;
    }

    /** Nombre de points non conformes, sans charger tout le détail. */
    public static function nonConformites(?array $part1): int
    {
        if (! is_array($part1)) {
            return 0;
        }

        return count(array_filter(
            array_slice($part1, 0, count(self::POINTS)),
            fn ($r) => is_array($r) && empty($r['conforme'])
        ));
    }

    /** Le mobile enregistre les choix multiples sur des lignes séparées. */
    private static function lignes(mixed $texte): array
    {
        if (! is_string($texte)) {
            return [];
        }

        return array_values(array_filter(array_map('trim', preg_split('/\R/u', $texte)), fn ($l) => $l !== ''));
    }
}
