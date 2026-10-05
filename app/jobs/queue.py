from __future__ import annotations

from datetime import UTC, datetime
from functools import lru_cache

from redis import Redis
from rq import Queue, Worker

from app.config import JOB_TIMEOUT_SECONDS, REDIS_URL

#: Une seule file. On pourrait en avoir plusieurs (« urgent », « long »), que
#: des workers différents serviraient en priorité ; à une poignée
#: d'utilisateurs, une file suffit et se raisonne plus simplement.
NOM_FILE = "simulations"


@lru_cache(maxsize=1)
def connexion() -> Redis:
    """Connexion Redis, partagée par le processus.

    `redis-py` gère lui-même un pool : rouvrir une connexion par requête
    coûterait un aller-retour réseau pour rien.
    """
    return Redis.from_url(REDIS_URL, socket_connect_timeout=2, socket_timeout=2)


@lru_cache(maxsize=1)
def file() -> Queue:
    """La file dans laquelle l'API dépose, et où le worker vient prendre.

    ``default_timeout`` est une sécurité, pas un confort : sans lui, une tâche
    qui ne se termine jamais immobilise un worker pour toujours. Passé ce
    délai, RQ la tue et la marque en échec.

    ``result_ttl`` dit combien de temps le résultat reste lisible dans Redis
    après coup. Il n'a pas à être long : le résultat utile est la simulation
    écrite en base, pas ce que la tâche renvoie.
    """
    return Queue(
        NOM_FILE,
        connection=connexion(),
        default_timeout=JOB_TIMEOUT_SECONDS,
    )


def workers_available(queue: Queue) -> bool:
    """Les files synchrones n'ont pas besoin d'un processus worker."""
    if not queue.is_async:
        return True
    now = datetime.now(UTC)
    return any(
        worker.last_heartbeat and (now - worker.last_heartbeat).total_seconds() < worker.worker_ttl
        for worker in Worker.all(queue=queue)
    )


def redis_est_joignable() -> bool:
    """Vrai si Redis répond.

    Sert au point de santé : une API qui accepte des simulations sans pouvoir
    les mettre en file ment à ses utilisateurs.
    """
    try:
        return bool(connexion().ping())
    except Exception:
        return False


# ── Injection ───────────────────────────────────────────────────────────────
# Les endpoints ne vont pas chercher la file eux-mêmes : ils la reçoivent. Cela
# permet aux tests de la remplacer par une file en mémoire qui exécute les
# tâches sur place, sans Redis ni worker — et c'est la seule façon d'éprouver
# la chaîne complète dans une suite qui doit rester rapide et hermétique.


def get_queue() -> Queue:
    return file()


def get_redis() -> Redis:
    return connexion()
