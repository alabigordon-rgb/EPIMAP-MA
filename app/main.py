from __future__ import annotations

import logging
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import FileResponse, HTMLResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates

from app.api.routes_national import router as national_router
from app.api.routes_regional import router as regional_router
from app.config import REQUIRE_AUTH
from app.db import init_database
from app.auth.routes import router as auth_router
from app.simulations.routes import router as simulations_router


BASE_DIR = Path(__file__).resolve().parent

app = FastAPI(
    title="EPIMAP-MA API",
    version="0.2.0",
    description="API de la page Vue nationale, isolée du moteur scientifique.",
)
app.include_router(national_router)
app.include_router(regional_router)
app.include_router(auth_router)
app.include_router(simulations_router)
app.mount("/static", StaticFiles(directory=BASE_DIR / "static"), name="static")
templates = Jinja2Templates(directory=BASE_DIR / "templates")

# Accounts live in their own SQLite file, created on first start.
init_database()

if not REQUIRE_AUTH:
    logging.getLogger("epimap.auth").warning(
        "EPIMAP_REQUIRE_AUTH=0 : le endpoint de simulation accepte les appels "
        "anonymes. Mode de transition pour la page Jinja, pas pour un déploiement."
    )


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/", response_class=HTMLResponse)
def national_page(request: Request):
    return templates.TemplateResponse(
        request=request,
        name="national.html",
        context={"active_page": "national"},
    )


# ── Interface React, servie sous /app/ ───────────────────────────────────────
# Ajout non intrusif : la page Jinja d'origine reste sur "/" tant que l'équipe
# n'a pas décidé de basculer. Le bloc est ignoré si le frontend n'est pas
# construit, pour que l'API démarre sans dépendre d'un build Node.
FRONTEND_DIST = BASE_DIR.parent / "frontend" / "dist"

if FRONTEND_DIST.is_dir():
    app.mount(
        "/app/assets",
        StaticFiles(directory=FRONTEND_DIST / "assets"),
        name="spa-assets",
    )

    @app.get("/app", include_in_schema=False)
    @app.get("/app/{spa_path:path}", include_in_schema=False)
    def spa(spa_path: str = ""):
        """Sert un fichier du build s'il existe, sinon index.html.

        Le repli sur index.html est ce qui permet au routeur React de gérer
        /app/resultats et consorts. Mais il doit céder le pas aux fichiers
        réellement présents à la racine du build (favicon, motif de fond),
        sans quoi ils reviennent en text/html.
        """
        racine = FRONTEND_DIST.resolve()
        if spa_path:
            fichier = (racine / spa_path).resolve()
            # Le test sur les parents interdit de remonter hors du build.
            if fichier.is_file() and racine in fichier.parents:
                return FileResponse(fichier)
        return FileResponse(racine / "index.html")
