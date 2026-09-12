from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import HTMLResponse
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
