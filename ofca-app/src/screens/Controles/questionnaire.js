// Questionnaire du contrôle interne : textes partagés par le formulaire
// (ControlesScreen) et la fiche de consultation (ControleDetailScreen).

export const QUESTIONS_PART_1 = [
    "Utilisation de produits non autorisés (herbicides, engrais chimiques ou fumures organiques provenant d'élevage intensif, produits phytosanitaires, etc.) sur la parcelle bio",
    "Existence d'une zone tampon d'au moins 2 mètres entre les parcelles bio et les parcelles conventionnelles voisines (pas applicable lorsque la parcelle conventionnelle est en jachère)",
    "Parcelles proches d'une zone de pollution (carrière, usine, habitations, etc.)",
    "Gestion durable de la fertilité des sols (préparation du sol, gestion des résidus de récolte, lutte contre l'érosion, apport de fertilisants organiques)",
    "Le producteur a un plan de rotation bien défini sur l'ensemble de ses parcelles bio",
    "Biodiversité (présence d'arbres, haies, zones à haute valeur écologique, existence de bandes naturelles)",
    "Existence de culture parallèle (le producteur a une autre parcelle de la culture certifiée non enregistrée dans le projet bio)",
    "Pratique d'hygiène de la parcelle (présence de sachets plastiques ou autres emballages plastiques, de matières fécales d'origine animale ou humaine, autres matières polluantes)",
    "Origine du matériel de reproduction végétal (MRV)",
    "Concordance des données entre les déclarations du producteur et la fiche de suivi (Nombre/superficies des parcelles bio enregistrées, les autres cultures du producteurs et les pratiques culturales, les superficies de ou des cultures à certifier, etc.)",
    "Gestion récolte et post-récolte/mesures de séparation lors des opérations suivante: récoltes, battage, vannage, emballage, transport, stockage, vente, etc.)",
    "Connaissances et respect de la règlementation interne (participation aux réunions, règles de base en AB...)",
    "Conduite des cultures conventionnelles dans l'exploitation (Risque d'utilisation de pdt chimique de synthèse/AB, changement de parcelles conventionnelle, notification dans le changement de parcelle, ...)"
];

export const QUESTIONS_PART_2 = [...QUESTIONS_PART_1];

export const PRESET_ACTIONS_PART_2 = {
    0: ["Mise en conversion de la parcelle sur 3 ans"],
    1: ["Installer la zone tampon d’au moins 3m d’ici une semaine", "Elargir la zone tampon d’au moins 3m d’ici une semaine"],
    2: ["Déclassement de la parcelle"],
    3: [
        "Faire la rotation de cultures",
        "Faire de petits tas des résidus de défrichage avant de les bruler",
        "Mettre la parcelle en conversion sur 3 ans"
    ],
    4: ["Définir un plan de rotation et le mettre en pratique dès la campagne suivante"],
    5: ["Planter quelques arbres sur la parcelle avant la saison prochaine"],
    6: [
        "Déclasser et ne pas acheter le produit dans le circuit bio",
        "Assister à la récolte pour éviter le mélange de produit bio et conventionnel",
        "Enregistrer et contrôler toutes les parcelles du producteur avant la récolte"
    ],
    7: [
        "Débarrasser la parcelle des emballages sachets plastiques",
        "Interdire de déféquer sur la parcelle",
        "Mettre en conversion la parcelle sur 3 ans"
    ],
    8: [
        "Déclasser le produit et ne pas le commercialiser dans le circuit bio",
        "Mettre en conversion la parcelle sur 3 ans"
    ],
    9: ["Actualiser les données"],
    10: [
        "Recycler les producteurs sur les bonnes pratiques des opérations de récolte et post-récolte",
        "Identifier un magasin de l’OP et le rendre conforme aux règles de stockage des produits biologiques"
    ],
    11: [
        "Sensibiliser le producteur sur la nécessité de la mise en pratique des règles de production biologique",
        "Multiplier les réunions et formations",
        "Sensibiliser le producteur sur l’importance de participer aux réunions et formations"
    ],
    12: [
        "Mise en conversion de la parcelle",
        "Sensibiliser le producteur sur l’intérêt de la pratique bio dans sa vie quotidienne autre que la culture certifiée",
        "Séparer et isoler les parcelles dédiées au bio des parcelles conventionnelles"
    ]
};

export const PRESET_RESPONSABLES_PART_2 = {
    0: ["RSCC"],
    1: ["Producteur", "A2C"],
    2: ["RSCC"],
    3: ["Producteur", "RSCC"],
    4: ["Producteur"],
    5: ["Producteur"],
    6: ["A2C", "3C", "RSCC"],
    7: ["Producteur", "A2C", "RSCC"],
    8: ["RSCC"],
    9: ["A2C", "3C", "RSCC"],
    10: ["Producteur", "A2C", "3C", "RSCC"],
    11: ["A2C", "3C", "RSCC"],
    12: ["Producteur", "A2C", "3C", "RSCC"]
};

export const PRESET_COMMENTS_PART_1 = {
    0: [
        "Pas de trace d'utilisation d'herbicide ni d'engrais chimique sur la parcelle",
        "Présence des boites d'herbicide/sac d'engrais chimique sur la parcelle",
        "Traces d'utilisation d'herbicide sur la parcelle (brulure des herbes sur la parcelle)"
    ],
    1: [
        "Pas de zone tampon",
        "Largeur de la zone tampon insuffisante",
        "Présence de zone tampon de largeur d'au moins 3m",
        "Parcelle complètement isolée sans risque"
    ],
    2: [
        "Parcelle proche d'une habitation",
        "Parcelle proche d'une carrière/usine/route",
        "Parcelle isolée des zones de pollution"
    ],
    3: [
        "Pratique de la rotation de cultures",
        "Pratique de la monoculture",
        "Utilisation des résidus de défrichage et de récolte comme fertilisants",
        "Feu de brousse comme moyen de défrichage",
        "Labour perpendiculaire à la pente"
    ],
    4: [
        "Pratique de la rotation de culture par le producteur",
        "Pratique de la monoculture"
    ],
    5: [
        "Présence d'arbre sur la parcelle ou environnant",
        "Présence d'une zone à haute valeur écologique",
        "Présence de termitière, fourmis, ver de terre, microorganismes sur la parcelle"
    ],
    6: [
        "Le producteur fait la même culture en conventionnelle sans mesure de séparation de la récolte",
        "Toutes les parcelles du producteur sont contrôlées par le système de production biologique",
        "Certaines parcelles du producteur sont en conventionnel"
    ],
    7: [
        "Présence d'emballages/sachets plastiques sur la parcelle",
        "Présence de déchets humains sur la parcelle/boite de conserve/piles et batteries usées/moustiquaires",
        "Parcelle bien entretenue dans les normes de production bio"
    ],
    8: [
        "Utilisation du matériel de reproduction végétal (MRV) provenant de SAM-TOGO",
        "Utilisation des reconduites de la campagne passée",
        "Origine inconnue de MRV",
        "Utilisation de MRV OGM"
    ],
    9: [
        "Les déclarations du producteur sont conformes aux informations recueillies",
        "Ecart dans les déclarations et des informations recueillies"
    ],
    10: [
        "Les opérations de récolte et post récolte s'effectuent conformément aux bonnes pratiques",
        "Les opérations de récolte et post récolte ne s'effectuent pas conformément aux bonnes pratiques",
        "Les quantités vendues ne sont pas conformes aux estimations de récolte",
        "Le magasin de stockage de l'OP n'est pas conforme"
    ],
    11: [
        "Le producteur maitrise et applique les règles de production biologique",
        "Le producteur participe régulièrement aux réunions et formation",
        "Le producteur applique partiellement les règles de production"
    ],
    12: [
        "Le producteur fait d'autres cultures conventionnelles sur les parcelles dédiées au bio",
        "Le producteur fait d'autres cultures conventionnelles sur les parcelles non dédiées au bio",
        "Le producteur maitrise les pratiques de la production biologique",
        "Les parcelles dédiées au bio sont séparées et isolées des parcelles conventionnelles dans son exploitation",
        "Les parcelles dédiées au bio ne sont ni séparées ni isolées des parcelles conventionnelles dans son exploitation"
    ]
};
