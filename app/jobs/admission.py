"""Quotas partagés entre les API, avec réservation atomique avant le dépôt."""

import time

from fastapi import HTTPException
from redis.exceptions import WatchError
from rq import Queue

from app.config import (
    JOB_TIMEOUT_SECONDS,
    MAX_ACCOUNT_JOBS,
    MAX_ACTIVE_JOBS,
    QUEUE_TTL_SECONDS,
    SUBMISSIONS_PER_HOUR,
)

ACTIVE_KEY = "epimap:admission:active"
TERMINAL = {b"finished", b"failed", b"stopped", b"canceled"}


def reserve(queue: Queue, user_id: int, job_id: str) -> tuple[str, str]:
    member = f"{user_id}:{job_id}"
    rate_key = f"epimap:admission:rate:{user_id}"
    redis = queue.connection
    for _ in range(10):
        now = time.time()
        with redis.pipeline() as pipe:
            try:
                pipe.watch(ACTIVE_KEY, rate_key, queue.key)
                members = pipe.zrangebyscore(ACTIVE_KEY, now, "+inf")
                completed = [
                    value
                    for value in members
                    if redis.hget("rq:job:" + value.decode().split(":", 1)[1], "status") in TERMINAL
                ]
                active = [value for value in members if value not in completed]
                if len(active) >= MAX_ACTIVE_JOBS or pipe.llen(queue.key) >= MAX_ACTIVE_JOBS:
                    raise HTTPException(
                        503,
                        "La file de calcul est pleine. Réessayez plus tard.",
                        headers={"Retry-After": "30"},
                    )
                if (
                    sum(value.decode().startswith(f"{user_id}:") for value in active)
                    >= MAX_ACCOUNT_JOBS
                ):
                    raise HTTPException(
                        429,
                        "Vous avez déjà plusieurs calculs en attente ou en cours.",
                        headers={"Retry-After": "30"},
                    )
                if pipe.zcount(rate_key, now - 3600, "+inf") >= SUBMISSIONS_PER_HOUR:
                    oldest = pipe.zrangebyscore(
                        rate_key, now - 3600, "+inf", start=0, num=1, withscores=True
                    )
                    delay = max(1, int(oldest[0][1] + 3600 - now) + 1)
                    raise HTTPException(
                        429,
                        "Votre quota de calculs pour cette heure est atteint.",
                        headers={"Retry-After": str(delay)},
                    )
                lifetime = QUEUE_TTL_SECONDS + JOB_TIMEOUT_SECONDS + 60
                pipe.multi()
                pipe.zremrangebyscore(ACTIVE_KEY, "-inf", now)
                if completed:
                    pipe.zrem(ACTIVE_KEY, *completed)
                pipe.zadd(ACTIVE_KEY, {member: now + lifetime})
                pipe.expire(ACTIVE_KEY, lifetime)
                pipe.zremrangebyscore(rate_key, "-inf", now - 3600)
                pipe.zadd(rate_key, {member: now})
                pipe.expire(rate_key, 3600)
                pipe.execute()
                return member, rate_key
            except WatchError:
                continue
    raise HTTPException(503, "Le service est occupé. Réessayez.", headers={"Retry-After": "2"})


def release_failed_deposit(queue: Queue, member: str, rate_key: str) -> None:
    with queue.connection.pipeline() as pipe:
        pipe.zrem(ACTIVE_KEY, member)
        pipe.zrem(rate_key, member)
        pipe.execute()
