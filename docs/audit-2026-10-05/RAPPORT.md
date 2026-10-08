# Audit full stack et visuel — EPIMAP·MA

Date : 5 octobre 2026. Révision examinée : `6d160c7`.

L'application possède une architecture lisible et une bonne base de tests. Les quatre modèles accessibles fonctionnent sur les parcours vérifiés. Elle nécessite cependant des corrections avant une ouverture publique : les entrées peuvent provoquer une allocation mémoire démesurée, l'incidence sur sept jours peut être fausse, la disponibilité du calcul est mal détectée et le parcours mobile est incomplet.

L'audit a produit ce rapport, des captures et des relevés JSON. Aucun correctif applicatif n'a été appliqué.

## Périmètre et preuves

- Lecture du frontend React/TypeScript, de l'API FastAPI, des adaptateurs scientifiques, de l'authentification, du stockage, de RQ, des migrations, de Docker et de la CI.
- Exécution des tests, contrôles de types, linters, formatteurs et build frontend.
- Navigation dans Chrome sur le build de production servi par FastAPI : accueil, connexion, tableau de bord vide, historique, modale et résultats.
- Simulation nationale, matrice de contacts, force d'infection et comparaison des huit scénarios multi-contextes lancées depuis l'interface.
- Contrôle à 1440, 390 et 320 pixels pour le parcours national ; contrôle des autres résultats à 1440 pixels.
- Reproductions isolées de défauts numériques, de configuration et de pannes partielles.

Le serveur de vérification utilise `/tmp/epimap-audit.db` et `fakeredis`, avec une file synchrone. Il conserve les vrais endpoints, calculs et écritures SQLAlchemy, mais **ne valide pas le fonctionnement de workers séparés sur Redis réel**. Les injections navigateur retardent une réponse réelle ou provoquent une erreur ciblée, uniquement pour observer les états de l'interface. Elles ne servent pas à fabriquer des résultats scientifiques.

Environnement local : Python 3.14.4, Node 20.20.2, RQ 2.12.0, FastAPI 0.141.1, SQLAlchemy 2.0.54. La CI cible Python 3.13 et Node 22 : sa compatibilité exacte reste à vérifier dans cet environnement.

Preuves : [backend-probes.json](backend-probes.json), [browser-checks.json](browser-checks.json), [functional-checks.json](functional-checks.json), [npm-audit.json](npm-audit.json).

## Résultats des contrôles

| Contrôle | Résultat |
| --- | --- |
| Backend : `python -m pytest -q` | **115 tests passent**, 2 avertissements |
| Backend : `ruff check .` | Passe |
| Backend : `ruff format --check .` | Passe, 54 fichiers |
| Frontend : `npm run typecheck` | Passe |
| Frontend : `npm test` | **72 tests passent**, 11 fichiers |
| Frontend : `npm run lint -- --deny-warnings` | Passe |
| Frontend : `npm run format:check` | Passe |
| Frontend : `npm run build` | Passe ; avertissement de bundle volumineux |
| Dépendances : `npm audit --json` | 2 entrées modérées liées à **un même avis**, 0 élevée/critique |
| Parcours des quatre modèles proposés | Résultats affichés avec succès |

Les deux avertissements Python concernent la dépréciation de l'intégration httpx/TestClient et une clé JWT volontairement courte dans un test de rejet. Ils ne démontrent pas une clé de production faible.

## Défauts prioritaires

P1 : à traiter avant une ouverture publique ou un usage régulier. P2 : correction à planifier ensuite. P3 : cohérence et finition. Une gravité décrit l'impact du défaut ; elle ne signifie pas qu'une attaque a été réalisée.

| ID | Priorité | Constat et impact | Emplacement |
| --- | --- | --- | --- |
| A01 | P1 | Nombre de points de sortie non plafonné : risque d'épuisement mémoire du worker. | `app/schemas.py:25`, `model/seir16_morocco.py:239` |
| A02 | P1 | Aucun quota de dépôt par compte, aucune limite globale de file ni expiration d'attente explicite. Un compte peut monopoliser la file et accumuler du stockage. | `app/api/deposer.py:24` |
| A03 | P1 | Incidence sur sept jours incorrecte quand la borne de fenêtre n'est pas échantillonnée ; peut valoir zéro avec une épidémie non nulle. | `app/services/indicators.py:20` |
| A04 | P1 | Santé du calcul trompeuse et suivi sans échéance : Redis arrêté reste HTTP 200 ; aucun worker n'est vérifié ; le frontend ne teste que les référentiels. | `app/main.py:67`, `Dockerfile:49`, `frontend/src/state/SimulationProvider.tsx:49`, `frontend/src/api/taches.ts:62` |
| A05 | P1 | Ouvrir un résultat affiche d'abord le résultat précédent ; des réponses concurrentes peuvent remplacer la dernière sélection. | `frontend/src/state/SimulationProvider.tsx:133`, `frontend/src/pages/DashboardPage.tsx:122` |
| A06 | P1 | Navigation principale entièrement masquée sous 768 px, sans menu mobile de remplacement. Depuis les résultats, aucun lien visible vers l'historique. | `frontend/src/components/shell/NavigationPrincipale.tsx:6` |
| A07 | P1 | Résultats nationaux plus larges que l'écran : largeur de page mesurée à 518 px sur écrans de 390 et 320 px. | `frontend/src/components/results/Graphiques.tsx:102`, `frontend/src/components/results/Graphiques.tsx:397` |
| A08 | P2 | R effectif et incidence arrondis à l'entier : `R=0,6` devient `1`, une incidence faible peut devenir `0`. | `frontend/src/utils/format.ts:4`, `frontend/src/pages/ResultsPage.tsx:288` |
| A09 | P2 | La modale laisse sortir le focus au clavier. Escape ferme même pendant un calcul, malgré le bouton Fermer désactivé. | `frontend/src/components/SimulationModal.tsx:231` |
| A10 | P2 | Erreur d'historique sans bouton de reprise lorsque seuls les endpoints d'historique échouent ; message renvoyant à une bannière absente. | `frontend/src/pages/DashboardPage.tsx:166`, `frontend/src/components/shell/AppShell.tsx:24` |
| A11 | P2 | Historique limité aux 20 derniers résultats, sans pagination ; les plus anciens deviennent inaccessibles depuis l'interface. | `app/simulations/routes.py:17`, `frontend/src/api/simulations.ts:35` |
| A12 | P2 | Les calculs réseau, contacts et force d'infection portent tous le badge « national ». Les calculs instantanés affichent un horizon vide suivi de « jours ». | `frontend/src/pages/DashboardPage.tsx:35`, `frontend/src/pages/DashboardPage.tsx:137` |
| A13 | P2 | `result_ttl` passé au constructeur `Queue` est ignoré avec RQ installé : 900 s annoncées, défaut effectif 500 s. | `app/jobs/queue.py:38` |
| A14 | P2 | Des nombres non finis passent les schémas ; certaines combinaisons de contacts invalides ne sont refusées qu'après dépôt. | `app/schemas.py:27`, `app/schemas.py:149`, `app/services/model_adapter.py:186` |
| A15 | P2 | La liste SQL charge les JSON complets des simulations, même si la réponse HTTP n'en contient pas. Coût inutile en base et mémoire. | `app/simulations/service.py:64` |
| A16 | P2 | Texte secondaire trop clair et motif de fond visuellement dominant ; lecture des aides et données moins confortable. | `frontend/src/index.css:24`, captures |
| A17 | P2 | Toutes les pages et bibliothèques graphiques sont importées immédiatement ; bundle principal de 854,76 kB, 257,89 kB gzip. | `frontend/src/App.tsx:6` |
| A18 | P2 | Avis de sécurité modéré sur Vitest et son mocker : lecture de fichiers par traversée de chemin dans un contexte de serveur de développement. | `frontend/package.json`, `npm-audit.json` |
| A19 | P3 | Contrats et documentation divergent : `network_scenarios=false` malgré le modèle accessible ; README régional non aligné avec sa désactivation volontaire dans le frontend. | `app/services/model_adapter.py:118`, `frontend/src/config.ts`, `README.md` |

## Reproductions et corrections attendues

### A01–A02 : borner le coût avant de déposer une tâche

`t_end=3650` et `output_step_days=1e-9` sont acceptés par les schémas national et réseau. Ils impliquent **3 650 000 000 001 points** avant même d'intégrer les trajectoires. La construction utilise `np.arange(n + 1)` ; le timeout de calcul ne suffit pas à prévenir une allocation mémoire excessive.

Cette preuve valide le schéma et calcule le nombre de points ; **l'allocation dangereuse n'a pas été exécutée**.

Ajouter une validation croisée du nombre de points et des bornes métier sur les taux. Définir un budget adapté à chaque portée, notamment aux huit simulations réseau. Ajouter des quotas Redis par compte, un nombre maximal de tâches en attente/en cours et un refus explicite `429` ou `503` en cas de saturation. Prévoir une durée maximale d'attente et une politique de rétention.

### A03 : intégrer exactement la fenêtre de sept jours

Pour un flux constant `gammaE × E = 1`, un horizon de 20 jours donne :

| Pas de sortie | Valeur attendue | Valeur calculée |
| --- | --- | --- |
| 1 jour | 7 | 7 |
| 2 jours | 7 | 6 |
| 10 jours | 7 | 0 |

Le filtrage supprime le morceau de fenêtre situé avant le premier échantillon retenu. Quand il ne reste qu'un point, la fonction renvoie zéro.

Insérer la borne exacte `T−7` avec interpolation, puis intégrer la fenêtre entière. Pour davantage de précision, calculer les intégrales sur une représentation continue du solveur, indépendamment du pas choisi pour afficher les résultats. Tester les bornes non alignées, les horizons inférieurs à sept jours et les pas supérieurs à sept jours.

### A04 et A13 : rendre la disponibilité observable

Avec un Redis injecté qui échoue sur `ping()`, `/health` répond **200** avec `status=degraded`. Le healthcheck Docker ne lit pas le JSON et considère donc cette réponse comme réussie. Les métadonnées continuent de répondre 200, ce qui suffit au frontend pour annoncer une API connectée. Avec Redis joignable mais aucun worker, les tâches restent en attente et le sondage navigateur tourne sans échéance.

Séparer vivacité et disponibilité : vérifier Redis, la base et les workers actifs avec une définition claire des critères ; renvoyer un code d'indisponibilité approprié sur la route utilisée par l'exploitation. Ajouter des délais de connexion/lecture Redis et HTTP. Le frontend doit distinguer calcul indisponible et consultation d'historique disponible.

Faire passer `RESULT_TTL_SECONDS` à `enqueue`, puis vérifier `job.result_ttl` dans un test : avec RQ 2.12.0, le constructeur absorbe l'argument sans l'appliquer. Prévoir la reprise d'une tâche après rechargement, plutôt que de conserver son identifiant uniquement dans une promesse en mémoire. Passer réellement un `AbortSignal` au suivi et aux requêtes ; le provider n'en transmet aucun aujourd'hui.

### A05 : associer l'écran au résultat demandé

Une réponse de détail retardée de 1,8 seconde reproduit le problème : après sélection de la simulation nationale, l'écran affiche encore **Force d'infection**, puis bascule sur **SEIR structuré par âge** lorsque la réponse arrive. Les captures JSON consignent ces deux états.

Utiliser une route `/resultats/:id`, un état de chargement propre au détail demandé, et annuler ou ignorer les réponses périmées. Sur erreur, afficher un message sur cette page avec un bouton de reprise. Actuellement `selectionner` stocke une erreur dans le provider, mais les résultats ne la présentent pas.

### A06–A07 : rétablir le parcours mobile

À 320 px, le seul lien visible dans l'en-tête des résultats mène à l'accueil. La navigation masquée n'a pas d'équivalent mobile. Ajouter un menu ou une navigation compacte qui donne accès au tableau de bord et au résultat courant.

La page nationale atteint 518 px de largeur. La heatmap impose 460 px, et son panneau dans la grille ne rétrécit pas suffisamment. Appliquer `min-width: 0` aux éléments concernés et contenir le défilement horizontal à la matrice. Contrôler aussi les autres tableaux sur mobile avant validation. Ne pas masquer simplement le débordement global : cela couperait des données.

### A08–A10 et A14 : fiabiliser les états de saisie et d'erreur

- Utiliser un format décimal pour R effectif et les incidences faibles ; conserver une précision suffisante près du seuil 1. Les fonctions de formatage ne doivent pas transformer une donnée absente en zéro significatif.
- Enfermer le focus dans la modale, rendre l'arrière-plan inerte et restaurer le focus au déclencheur. Le test clavier confirme que Tab depuis le dernier bouton atteint le logo de la page derrière la modale.
- Harmoniser Escape avec la politique de fermeture pendant le calcul. Une fermeture appelle `reinitialiser`, mais le calcul et le sondage continuent ; une nouvelle ouverture peut lancer une autre tâche.
- Les champs numériques sont dans une modale sans soumission de formulaire native : leurs attributs `min/max` ne bloquent pas le bouton. Ajouter une validation locale des valeurs finies et bornées, des erreurs par champ, et des noms accessibles aux cellules de saisie par âge/région.
- Ajouter un bouton Réessayer directement dans l'état d'erreur d'historique. La panne isolée de la liste avec référentiels disponibles a été reproduite : le bouton et la bannière annoncée sont absents.
- Rejeter `NaN` et `Infinity` dans tous les nombres, scalaires et listes. `gammaE="Infinity"` et `prevalence_per_age="NaN"` passent actuellement les schémas. Vérifier aussi les couples jeu/contexte avant dépôt ; `polymod/public` passe le précontrôle national, même si le calcul le refusera ensuite.

### A11–A12 et A15 : rendre l'historique fidèle et léger

Ajouter une pagination par curseur, avec un tri stable par date et identifiant. Distinguer les libellés des cinq portées ; ne pas afficher de durée pour un calcul instantané. Les résultats anciens ne doivent pas disparaître de l'interface parce que vingt plus récents ont été ajoutés.

Pour la liste SQL, projeter uniquement les colonnes de résumé ou différer les colonnes JSON. Le commentaire annonçant une lecture sans payload ne correspond pas à `select(Simulation)`. Charger le détail au moment où il est nécessaire, plutôt qu'au démarrage systématique du tableau de bord.

## Audit visuel

L'identité rouge/verte, les surfaces chaudes et la carte créent une identité cohérente. Les titres et actions principales sont identifiables. Les écrans de résultats offrent des tableaux complémentaires, et les calculs instantanés sont présentés séparément des trajectoires : ces choix facilitent la lecture.

Les captures montrent toutefois plusieurs points à revoir :

- **Fond** : le zellige couvre toutes les surfaces de lecture et attire fortement l'œil, surtout autour des aides et sur le tableau de bord vide. Réduire son opacité ou le réserver à l'accueil et aux marges ; utiliser un fond uni derrière les contenus analytiques.
- **Contraste** : `#8b847d` sur blanc donne environ **3,69:1**. Les nombreuses aides de 11 à 14 px gagneraient à utiliser une couleur plus sombre ; viser au moins 4,5:1 pour ce texte courant. Cette mesure n'est pas une certification complète d'accessibilité.
- **Densité mobile** : les cartes d'indicateurs puis la lecture guidée repoussent les courbes très bas. Prévoir une synthèse compacte et des sections repliables, sans dissimuler les alertes pertinentes.
- **Précision** : `gammaE` apparaît comme `0.07142857142857142` dans la saisie. Offrir une présentation lisible, éventuellement une durée équivalente, en préservant la précision envoyée au moteur.
- **Historique** : les libellés sont fortement tronqués à 320 px. Donner la priorité au modèle, à la date et aux paramètres distinctifs, puis placer les métriques secondaires sur une autre ligne.
- **Cohérence linguistique** : les contextes réseau restent en anglais ; certains tableaux utilisent un point décimal dans une interface française. Harmoniser les libellés et formats.
- **Export** : le bouton JSON n'existe que pour les résultats avec trajectoire. Un export cohérent des quatre modèles aiderait à comparer, archiver et partager les calculs.

Captures sélectionnées :

| Écran | Capture |
| --- | --- |
| Accueil ordinateur | [accueil-1440.png](accueil-1440.png) |
| Accueil mobile | [accueil-390.png](accueil-390.png) |
| Connexion mobile | [connexion-390.png](connexion-390.png) |
| Tableau de bord vide, 320 px | [dashboard-vierge-320.png](dashboard-vierge-320.png) |
| Choix du modèle | [modale-choix-1440.png](modale-choix-1440.png) |
| Paramètres nationaux | [modale-national-1440.png](modale-national-1440.png) |
| Résultats nationaux ordinateur | [resultats-national-1440.png](resultats-national-1440.png) |
| Résultats nationaux mobile, débordement | [resultats-national-390.png](resultats-national-390.png) |
| Matrice de contacts | [resultats-contacts-1440.png](resultats-contacts-1440.png) |
| Force d'infection | [resultats-lambda-1440.png](resultats-lambda-1440.png) |
| Comparaison multi-contextes | [resultats-network-1440.png](resultats-network-1440.png) |
| Panne partielle d'historique | [historique-erreur-1440.png](historique-erreur-1440.png) |

Les captures longues montrent toute la page ; certains états de la modale mobile ont été capturés après déplacement du focus et défilement.

## Sécurité, performance et exploitation

**Points solides observés** : mots de passe Argon2, algorithme JWT fixé, vérification du propriétaire des tâches et simulations, limites de connexion et d'inscription, migrations testées, conteneur non-root, PostgreSQL et Redis non publiés par Compose, secrets exclus du dépôt et de l'image. Aucun contournement d'accès entre comptes n'a été identifié dans le périmètre testé.

**À renforcer** :

- Le jeton est conservé dans `localStorage`, lisible par un éventuel script injecté. Ce constat ne prouve pas une XSS. Étudier des cookies HttpOnly/Secure/SameSite avec une protection CSRF adaptée, une politique CSP et une révocation de session selon les besoins du produit. Une déconnexion actuelle n'invalide pas un jeton déjà copié.
- Les compteurs d'authentification et migrations au démarrage conviennent au déploiement actuel à une API ; plusieurs répliques nécessitent des compteurs partagés et une étape de migration unique.
- Les dépendances Python n'ont que des bornes minimales : deux builds peuvent embarquer des versions différentes. Produire un verrou de dépendances reproductible. Le frontend possède déjà un lockfile.
- npm relève deux entrées liées à [GHSA-82fw-gwwq-j7x9](https://github.com/advisories/GHSA-82fw-gwwq-j7x9), sur Vitest et `@vitest/mocker`. Elles concernent l'outillage de développement, absent du bundle utilisateur. Le registre propose Vitest 4.1.11 ; migrer avec vérification des tests, sans appliquer une mise à jour majeure forcée aveuglément.
- Découper les pages et visualisations avec des imports dynamiques. Le build actuel livre aussi le code des résultats à l'accueil. Ajouter une politique de cache adaptée aux assets hachés et une compression au niveau du serveur/reverse proxy ; leur configuration de production n'a pas été inspectée.
- Ajouter des métriques sur les temps de file et de calcul, les échecs, les workers et la taille du stockage. La recherche de position d'une tâche charge toute la liste des identifiants en attente ; son coût croît avec la file.
- Le helper HTTP expose encore une commande `uvicorn` à l'utilisateur lors d'une panne réseau. Remplacer ce message par une instruction orientée utilisateur et garder les détails techniques dans les journaux.

## Cohérence scientifique et documentaire

Les sorties dérivées et simulées sont distinguées et les limites du modèle sont explicitées. Les résultats par défaut montrent des valeurs extrêmes, notamment un taux d'attaque proche de 100 % et un R effectif initial très élevé ; l'interface les accompagne d'alertes. **Leur plausibilité scientifique n'est pas validée par cet audit logiciel.** Conserver les avertissements et demander une revue scientifique des paramètres avant de présenter ces chiffres comme applicables au terrain.

Le libellé « risque 65+ » correspond effectivement aux classes 65–79 du jeu de données. L'aide le précise ; un intitulé principal « taux d'attaque 65–79 ans » serait moins ambigu.

L'échelle régionale est volontairement désactivée dans `frontend/src/config.ts` : cela **ne doit pas être traité comme un bug à corriger en réactivant la fonction**. Aligner le README et la communication de l'accueil (« 12 régions couvertes ») avec la disponibilité réelle. Le moteur et les anciens résultats régionaux restent présents. Les métadonnées déclarent aussi `network_scenarios=false` alors que cette option est proposée et fonctionne ; préciser si les capacités décrivent le paquet scientifique ou l'application.

Les anciens résultats conservent leurs courbes en base, mais la heatmap nationale est rechargée depuis les matrices actuelles. Si ces données évoluent, elle peut ne plus correspondre à la simulation archivée. Stocker la matrice utilisée ou sa version/hash et une référence immuable ; enregistrer aussi les versions du moteur et des données pour la traçabilité.

## Ordre de correction proposé

1. **Calcul et disponibilité** : plafond de points, valeurs finies, quotas, correction de l'incidence, TTL effectif, santé et délais de suivi.
2. **Parcours utilisateur** : résultat identifié par URL, gestion des réponses périmées, reprise de l'historique, navigation mobile et confinement du défilement des tableaux.
3. **Lecture et accessibilité** : précision des indicateurs, clavier de la modale, validation par champ, contrastes, fond et libellés de l'historique.
4. **Performance et maintenance** : pagination, projection SQL, découpage du bundle, dépendances reproductibles, migration Vitest, cohérence documentaire et versionnement scientifique.

Ajouter des tests ciblés sur ces défauts : fenêtres numériques non alignées, budgets de points, TTL réel, panne de workers, réponse de détail retardée, historique en panne avec référentiels disponibles, navigation et débordement à 320/390 px, parcours clavier complet de la modale.

## Limites de l'audit

Pas de déploiement modifié, de données existantes altérées ou de simulation volontairement excessive exécutée. PostgreSQL réel, Redis réel avec workers séparés, montée en charge, sauvegarde/restauration, TLS/reverse proxy, scan des dépendances Python, validation scientifique de l'article et audit complet d'accessibilité restent à vérifier. Les conclusions de charge et de concurrence non exécutées sont signalées comme issues de la lecture du code ; les mesures et reproductions effectuées sont conservées dans les preuves JSON.
