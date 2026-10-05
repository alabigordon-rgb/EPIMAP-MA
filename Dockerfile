# ── 1. Interface React ───────────────────────────────────────────────────────
# Construite dans son propre étage : ni Node ni les 300 Mo de node_modules ne
# se retrouvent dans l'image finale, qui n'a besoin que des fichiers produits.
FROM node:22-alpine AS interface

WORKDIR /build
# Les dépendances d'abord : cette couche n'est refaite que si le lock change.
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci

COPY frontend/ ./
RUN npm run build


# ── 2. Service ───────────────────────────────────────────────────────────────
FROM python:3.13-slim AS service

# PYTHONPATH : le worker démarre par la commande `rq`, qui n'ajoute pas le
# répertoire courant au chemin d'import comme le fait uvicorn. Sans lui, il ne
# trouverait pas `app.jobs.tasks` et toutes les tâches échoueraient.
ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1 \
    PYTHONPATH=/srv

WORKDIR /srv

COPY requirements.lock ./
RUN pip install --no-cache-dir -r requirements.lock

COPY app/ ./app/
COPY model/ ./model/
COPY tools/ ./tools/
# Les migrations font partie de l'application : c'est le lifespan qui les
# applique au démarrage, avant la première requête.
COPY alembic.ini ./
COPY migrations/ ./migrations/
COPY --from=interface /build/dist ./frontend/dist

# L'application n'a rien à écrire dans son propre code. Le dossier data/ n'est
# utile qu'en repli SQLite ; avec PostgreSQL il reste vide.
RUN useradd --create-home --uid 10001 epimap \
    && mkdir -p /srv/data \
    && chown -R epimap:epimap /srv/data
USER epimap

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=3s --start-period=20s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=2).read()"

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
