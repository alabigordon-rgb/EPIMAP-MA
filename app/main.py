from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import FileResponse, HTMLResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates

from app.api.routes_national import router as national_router


BASE_DIR = Path(__file__).resolve().parent

app = FastAPI(
    title="EPIMAP-MA API",
    version="0.2.0",
    description="API de la page Vue nationale, isolée du moteur scientifique.",
)
app.include_router(national_router)
app.mount("/static", StaticFiles(directory=BASE_DIR / "static"), name="static")
templates = Jinja2Templates(directory=BASE_DIR / "templates")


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

    @app.get("/app", response_class=HTMLResponse, include_in_schema=False)
    @app.get("/app/{spa_path:path}", response_class=HTMLResponse, include_in_schema=False)
    def spa(spa_path: str = ""):
        """Renvoie index.html pour toute route du routeur React (/app/resultats…)."""
        return FileResponse(FRONTEND_DIST / "index.html")
