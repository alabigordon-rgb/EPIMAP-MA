from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import Depends, FastAPI, HTTPException
from fastapi.responses import FileResponse, HTMLResponse
from fastapi.staticfiles import StaticFiles
from redis import Redis

from app.api.routes_calculs import router as calculs_router
from app.api.routes_national import router as national_router
from app.api.routes_regional import router as regional_router
from app.auth.routes import router as auth_router
from app.db import run_migrations
from app.jobs.queue import get_redis
from app.jobs.routes import router as jobs_router
from app.simulations.routes import router as simulations_router

BASE_DIR = Path(__file__).resolve().parent


logger = logging.getLogger("epimap")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Amener la base à jour avant d'accepter la première requête.

    Au démarrage plutôt qu'à l'import : importer un module ne doit pas toucher
    une base de données, ne serait-ce que pour qu'un outil puisse lire l'appli
    sans la faire migrer.

    L'échec est journalisé explicitement avant d'être relancé. Sans cela, un
    démarrage qui échoue ne laisse qu'un « exited with code 3 » dans le
    journal du conteneur, et avec `restart: unless-stopped` la boucle de
    redémarrage noie la seule ligne qui aurait expliqué la cause.
    """
    try:
        run_migrations()
    except Exception:
        logger.exception(
            "Le démarrage a échoué pendant la migration de la base. "
            "Vérifier que la base répond et, si elle est antérieure aux "
            "migrations, l'estampiller : alembic stamp head"
        )
        raise
    yield


app = FastAPI(
    title="EPIMAP-MA API",
    version="0.2.0",
    description="API du simulateur EPIMAP·MA, isolée du moteur scientifique.",
    lifespan=lifespan,
)
app.include_router(national_router)
app.include_router(regional_router)
app.include_router(calculs_router)
app.include_router(auth_router)
app.include_router(simulations_router)
app.include_router(jobs_router)


@app.get("/health")
def health(redis: Redis = Depends(get_redis)):
    """Santé du service, file comprise.

    Sans le test de Redis, l'API répondrait « ok » tout en étant incapable
    d'accepter la moindre simulation : les dépôts partiraient dans le vide.
    """
    try:
        file_joignable = bool(redis.ping())
    except Exception:
        file_joignable = False
    return {
        "status": "ok" if file_joignable else "degraded",
        "queue": "ok" if file_joignable else "unreachable",
    }


# ── Interface React, servie à la racine ──────────────────────────────────────
FRONTEND_DIST = BASE_DIR.parent / "frontend" / "dist"

#: Chemins qui ne doivent jamais recevoir index.html en repli. Un client d'API
#: qui reçoit 200 text/html au lieu d'un 404 JSON croit que l'endpoint existe,
#: et l'erreur ressort beaucoup plus loin.
RESERVED_PREFIXES = ("api/",)
RESERVED_PATHS = {"health", "docs", "redoc", "openapi.json"}


def _is_reserved(path: str) -> bool:
    return path.startswith(RESERVED_PREFIXES) or path in RESERVED_PATHS


if FRONTEND_DIST.is_dir():
    app.mount(
        "/assets",
        StaticFiles(directory=FRONTEND_DIST / "assets"),
        name="spa-assets",
    )

    # Déclarée en dernier : Starlette essaie les routes dans l'ordre, donc
    # celle-ci ne voit que ce qu'aucune autre n'a pris.
    @app.get("/{spa_path:path}", include_in_schema=False)
    def spa(spa_path: str = ""):
        """Sert un fichier du build s'il existe, sinon index.html.

        Le repli sur index.html est ce qui permet au routeur React de gérer
        /resultats et consorts. Mais il doit céder le pas aux fichiers
        réellement présents à la racine du build (favicon, motif de fond),
        sans quoi ils reviennent en text/html.
        """
        if _is_reserved(spa_path):
            raise HTTPException(status_code=404, detail="Not Found")

        racine = FRONTEND_DIST.resolve()
        if spa_path:
            fichier = (racine / spa_path).resolve()
            # Le test sur les parents interdit de remonter hors du build.
            if fichier.is_file() and racine in fichier.parents:
                return FileResponse(fichier)
        return FileResponse(racine / "index.html")

else:

    @app.get("/", response_class=HTMLResponse, include_in_schema=False)
    def interface_absente():
        """Dire ce qui manque plutôt que de répondre 404 sur la racine."""
        return HTMLResponse(
            "<h1>Interface non construite</h1>"
            "<p>L'API fonctionne, mais <code>frontend/dist</code> est absent.</p>"
            "<ul>"
            "<li>Développement : <code>cd frontend &amp;&amp; npm run dev</code>, "
            "puis <a href='http://localhost:5173'>localhost:5173</a></li>"
            "<li>Build complet : <code>cd frontend &amp;&amp; npm run build</code>, "
            "puis relancer l'API</li>"
            "</ul>",
            status_code=503,
        )
