from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text
from starlette.middleware.gzip import GZipMiddleware

from app.api.routes_calculs import router as calculs_router
from app.api.routes_national import router as national_router
from app.api.routes_regional import router as regional_router
from app.auth.admin import router as admin_router
from app.auth.routes import router as auth_router
from app.db import engine, run_migrations
from app.jobs.routes import router as jobs_router
from app.modeles.routes import router as modeles_router
from app.publications.routes import router as publications_router
from app.simulations.admin import router as suivi_router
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
    title="m2covid API",
    version="0.2.0",
    description="API du simulateur m2covid, isolée du moteur scientifique.",
    lifespan=lifespan,
)
app.add_middleware(GZipMiddleware, minimum_size=1000)


@app.middleware("http")
async def response_headers(request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    if request.url.path.startswith("/assets/") and response.status_code == 200:
        response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
    elif request.url.path.startswith("/api/v1/") or request.url.path.rstrip("/") in {
        "/health",
        "/live",
    }:
        response.headers["Cache-Control"] = "no-store"
    elif "text/html" in response.headers.get("content-type", "") and request.url.path not in {
        "/docs",
        "/redoc",
    }:
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; script-src 'self'; "
            "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
            "font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; "
            "object-src 'none'; base-uri 'self'; frame-ancestors 'none'"
        )
    return response


app.include_router(national_router)
app.include_router(regional_router)
app.include_router(calculs_router)
app.include_router(auth_router)
app.include_router(admin_router)
app.include_router(suivi_router)
app.include_router(modeles_router)
app.include_router(publications_router)
app.include_router(simulations_router)
app.include_router(jobs_router)


@app.get("/api/v1/health", include_in_schema=False)
@app.get("/health/", include_in_schema=False)
@app.get("/health")
def health():
    """Santé du service.

    La file de tâches vit dans ce processus : si l'API répond, elle existe. Il
    ne reste donc que la base à vérifier — sans elle, les dépôts partiraient
    dans le vide et rien ne serait enregistré.
    """
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
        database = True
    except Exception:
        database = False
    return JSONResponse(
        {
            "status": "ok" if database else "degraded",
            "database": "ok" if database else "unreachable",
        },
        status_code=200 if database else 503,
    )


@app.get("/live/", include_in_schema=False)
@app.get("/live")
def live():
    return {"status": "ok"}


# ── Interface React, servie à la racine ──────────────────────────────────────
FRONTEND_DIST = BASE_DIR.parent / "frontend" / "dist"

#: Chemins qui ne doivent jamais recevoir index.html en repli. Un client d'API
#: qui reçoit 200 text/html au lieu d'un 404 JSON croit que l'endpoint existe,
#: et l'erreur ressort beaucoup plus loin.
RESERVED_PREFIXES = ("api/",)
RESERVED_PATHS = {"health", "live", "docs", "redoc", "openapi.json"}


def _is_reserved(path: str) -> bool:
    return path.startswith(RESERVED_PREFIXES) or path.rstrip("/") in RESERVED_PATHS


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
