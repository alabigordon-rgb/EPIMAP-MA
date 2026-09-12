# EPIMAP·MA — Vue nationale (POC v0.2)

POC autonome de la page **Vue nationale** d'EPIMAP·MA. Le frontend reste volontairement léger (Jinja2 + HTML/CSS/JS) et le calcul scientifique est isolé derrière une API FastAPI.

## Architecture

```text
Navigateur
   │
   ▼
Vue nationale (Jinja2 + HTML/CSS/JS)
   │ JSON
   ▼
FastAPI — /api/v1/...
   │
   ▼
app/services/model_adapter.py
   │
   ▼
model/seir16_morocco.py
```

Cette séparation est intentionnelle : les autres membres de l'équipe peuvent ajouter **Analyse régionale**, **Simulations**, **PINN** ou **Alertes terrain** sans modifier le moteur de la Vue nationale.

## Démarrage sous Windows / PowerShell

Depuis le dossier qui contient `requirements.txt` :

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload
```

Puis ouvrir :

- application : `http://127.0.0.1:8000`
- documentation API : `http://127.0.0.1:8000/docs`

L'activation PowerShell du venv n'est pas obligatoire : utiliser directement `.\.venv\Scripts\python.exe` évite les problèmes de politique d'exécution Windows.

## Ce que fait la version 0.2

### Entrées exposées

- jeu de matrices de contacts : Normal, 0,45 m, 1,22 m, 2,00 m, POLYMOD ;
- contexte social réellement utilisé par la simulation : tous, ménages, écoles, travail, etc. selon le jeu ;
- horizon et pas de sortie ;
- β, γE et γI ;
- E₀, I₀, R₀ en mode global ou par chacune des 16 classes d'âge ;
- solveur numérique : BDF, RK45, Radau ou LSODA.

`S₀` reste calculé par le modèle comme `Nᵢ - E₀ - I₀ - R₀`. L'interface et l'API vérifient que les conditions initiales ne dépassent pas la population de chaque classe.

### Sorties affichées

- courbes nationales S(t), E(t), I(t), R(t) ;
- pic infectieux et jour du pic ;
- incidence simulée sur les 7 derniers jours / 100 000 ;
- incidence cumulée ;
- taux d'attaque national ;
- taux d'attaque pondéré 65–79 ans ;
- risque par âge ;
- matrice de contacts 16 × 16 ;
- retrait mortalité cumulé dérivé ;
- R effectif dérivé (initial, final, maximum) ;
- erreur de bilan de masse du solveur ;
- export JSON du résultat depuis le navigateur.

### Limites rendues explicites

Le package scientifique fourni ne contient pas :

- de données/ géométrie des 12 régions ;
- de pression hospitalière ;
- de données de surveillance observées ;
- de compartiment D explicite.

La page n'invente donc aucun de ces résultats. Des emplacements d'intégration sont laissés pour les modules de l'équipe.

## Interprétation du contexte social

Le champ `context` est maintenant une **vraie entrée de simulation** :

- `all` agrège les contextes disponibles et reproduit le scénario statique du package ;
- `school`, `work`, `home`, etc. isolent un seul environnement de contacts.

Un contexte isolé est un scénario exploratoire et ne doit pas être présenté comme la situation sociale complète.

Le sélecteur situé au-dessus de la heatmap reste indépendant après la simulation : il permet d'explorer visuellement les matrices sans relancer le modèle.

## Contrat API v0.2

### Santé

```http
GET /health
```

### Métadonnées du modèle

```http
GET /api/v1/model/metadata
```

Contient notamment les 16 classes d'âge, populations, jeux de contacts, contextes disponibles, solveurs, valeurs par défaut et capacités de la plateforme.

### Matrice de contacts

```http
GET /api/v1/contacts?contact_set=normal&context=school
```

### Simulation nationale

```http
POST /api/v1/national/simulate
Content-Type: application/json
```

Exemple :

```json
{
  "t_end": 180,
  "output_step_days": 1,
  "beta": 0.0962,
  "gammaE": 0.07142857142857142,
  "gammaI": 0.000619,
  "initial_exposed_per_age": 0,
  "initial_infectious_per_age": 1,
  "initial_recovered_per_age": 0,
  "contact_set": "normal",
  "context": "all",
  "solver": "BDF"
}
```

Une valeur initiale scalaire signifie « même valeur dans chacune des 16 classes ». Un tableau doit contenir exactement 16 valeurs.

## Convention d'intégration recommandée pour l'équipe

Ne pas faire importer `model/seir16_morocco.py` directement par les autres pages. Les pages doivent dépendre de contrats API.

Proposition :

```text
/api/v1/national/...        Vue nationale
/api/v1/regions/...         Analyse régionale
/api/v1/simulations/...     Comparaisons/scénarios
/api/v1/optimization/...    PINN
/api/v1/alerts/...          Alertes terrain
```

Le layout latéral peut ensuite devenir un composant commun aux différentes pages.

## Tests

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m pytest -q
```

## Référence scientifique

Lamghari et al. (2024), *Mathematical Biosciences and Engineering*, 21(3), 4370–4396. DOI : `10.3934/mbe.2024193`.
