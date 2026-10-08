# Correctifs après audit — 5 octobre 2026

Les constats A01 à A19 du [rapport initial](../audit-2026-10-05/RAPPORT.md) ont reçu des correctifs applicatifs. Les modifications sont locales ; aucun déploiement ni changement des données existantes n'a été réalisé. Le moteur régional reste désactivé dans le frontend.

## Changements

| Constats | Correctifs |
| --- | --- |
| A01, A14 | Validation des nombres finis, combinaisons de contacts, taux et budget de points avant dépôt : 20 000 au national, 5 000 au réseau et au régional. |
| A02 | Réservations atomiques Redis : 100 tâches actives globalement, 3 par compte, 20 dépôts par heure et par compte. Refus 429/503 avec Retry-After ; attente en file limitée à 600 s. Limites configurables. |
| A03 | Interpolation de la borne T−7 avant intégration de l'incidence. Tests avec pas de 1, 2, 10 et 30 jours et horizons courts. |
| A04, A13 | Santé de Redis, PostgreSQL et heartbeat des workers ; HTTP 503 si indisponible, dépôts refusés sans worker. Suivi annulable limité à 16 minutes, requêtes HTTP limitées à 15 s. TTL de résultat RQ explicitement fixé à 900 s sur chaque tâche. Reprise du suivi après rechargement. |
| A05 | Résultats adressables par `/resultats/{id}`, état de chargement explicite, annulation et rejet des réponses dépassées. |
| A06, A07 | Menu mobile, grilles contraintes à la largeur disponible, tableaux et matrices défilant dans leur propre conteneur. |
| A08, A12 | Décimales conservées pour R et l'incidence, libellés des quatre modèles dans l'historique, calculs instantanés distingués des horizons temporels. |
| A09 | Focus enfermé dans la modale, arrière-plan inerte, restauration du focus. Escape et fermeture bloqués pendant le calcul. Validation native du formulaire, champs désactivés pendant l'exécution. |
| A10, A11, A15 | Reprise propre de l'historique après erreur partielle, pagination par curseur, sélection SQL limitée aux colonnes résumées. Ancien endpoint conservé. |
| A16, A17 | Texte secondaire assombri, fond analytique simplifié, motif d'accueil atténué. Chargement différé des pages et bibliothèques ; cache des assets hachés et compression gzip. |
| A18 | Vitest 4.1.11 et lockfile npm actualisé. |
| A19 | Métadonnées réseau alignées, disponibilité régionale clarifiée dans le README et accueil parlant de régions représentées. |

Autres améliorations : en-têtes CSP, anti-framing, nosniff et politique de référent ; versions Python figées pour Docker et CI ; empreintes SHA-256 du moteur et des données dans les nouveaux résultats ; matrice effectivement utilisée stockée avec les nouvelles simulations nationales et régionales. Les anciens résultats indiquent lorsque leur matrice provient du référentiel actuel. Export JSON disponible pour les quatre modèles. Libellés réseau et décimales des matrices harmonisés en français.

## Vérification

| Contrôle | Résultat |
| --- | --- |
| Backend — pytest | 133 tests passent ; deux avertissements préexistants (TestClient et clé courte volontaire dans un test). |
| Backend — Ruff et format | Passent. |
| Frontend — Vitest | 77 tests passent. |
| Frontend — TypeScript, Oxlint avec `--deny-warnings`, Prettier | Passent. |
| Build frontend | Passe, sans avertissement de chunk supérieur à 500 kB. |
| npm audit | 0 vulnérabilité signalée au moment du contrôle. |
| Construction Docker | Réussie avec Python 3.13 et Node 22, installation du verrou de production. |
| Parcours navigateur avec PostgreSQL 17, Redis 8 et worker RQ séparé | Les quatre modèles réussissent : dépôt, exécution, persistance et affichage. |

Le JavaScript principal passe de **854,76 à environ 277,64 kB**, soit de **257,89 à 89,22 kB gzip**. Les graphiques restent dans un chunk de résultats d'environ 450 kB, chargé à l'ouverture des résultats.

Tests de régression ajoutés : réservations concurrentes (8 demandes pour 2 places), limites globales et horaires, nombres non finis, budget excessif, heartbeat périmé, TTL réel, pagination sans doublon, curseurs invalides, JSON exclus des résumés SQL, snapshot et provenance. Côté interface : réponses arrivant hors ordre, reprise d'historique après panne partielle, pagination et échéance du suivi. La base SQLite de test est isolée par exécution et partagée entre les imports pour éviter la suppression d'une base encore ouverte.

Le navigateur vérifie les pages nationales à **1440, 390 et 320 px**, les autres résultats à **1440 et 390 px**. La largeur de page égale celle du viewport pour ces captures ; aucune exception JavaScript capturée. Tab depuis le dernier bouton revient dans la modale ; Escape pendant un calcul laisse la modale ouverte. Une URL de résultat survit au rechargement.

La [sonde avant arrêt du worker](health-before.json) donne HTTP 200 avec tous les services disponibles et rejette un budget excessif avec 422. La [sonde après arrêt](health-after.json) donne HTTP 503 pour la santé et pour un dépôt, alors que Redis et PostgreSQL répondent toujours. Les journaux du worker confirment une conservation du résultat RQ de 900 secondes.

Preuves navigateur : [browser-checks.json](browser-checks.json), [résultats nationaux à 320 px](resultats-national-320.png), [résultats réseau à 390 px](resultats-network-390.png), [matrice à 390 px](resultats-contacts-390.png), [force d'infection à 390 px](resultats-lambda-390.png).

Les tests Python tournent localement sur Python 3.14 ; l'image est construite avec Python 3.13. Cela ne remplace pas l'exécution de la CI distante. Les données et comptes de vérification sont isolés des données de l'application.

## Limites et suites

- La plausibilité scientifique des paramètres et valeurs extrêmes par défaut reste à valider par une revue scientifique. Les avertissements du modèle sont conservés.
- Les empreintes identifient le code scientifique et les données, mais ne constituent pas un archivage des environnements complets ; les simulations anciennes ne reçoivent pas de snapshot rétroactif.
- L'authentification conserve le jeton en localStorage et ne révoque pas immédiatement un jeton copié après déconnexion. La CSP réduit l'exposition ; une migration vers des sessions révocables et cookies HttpOnly nécessitera un changement dédié du contrat d'authentification.
- Les quotas de calcul sont partagés dans Redis ; les compteurs d'authentification et les migrations au démarrage doivent encore être adaptés avant un déploiement à plusieurs API.
- Aucun test de charge représentatif, audit complet WCAG, scan des dépendances Python, contrôle du reverse proxy/TLS, ou exercice de sauvegarde/restauration n'a été réalisé.
- Les résultats SQL sont conservés jusqu'à suppression par leur propriétaire ; les quotas de dépôt ne remplacent pas une politique de rétention, des métriques et des alertes d'exploitation.
- Les fichiers de dépendances figent les versions, sans hashes de distribution ni digest des images de base.
