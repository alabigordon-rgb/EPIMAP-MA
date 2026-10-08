"""Comptes de test injectés en base : l'inscription publique est fermée."""

from app.auth.models import User
from app.auth.security import hash_password
from app.db import SessionLocal


def create_test_account(client, *, json):
    with SessionLocal() as session:
        session.add(
            User(
                name=json["name"],
                email=json["email"].strip().lower(),
                password_hash=hash_password(json["password"]),
                role=json.get("role", "user"),
            )
        )
        session.commit()
    return client.post(
        "/api/v1/auth/login", json={"email": json["email"], "password": json["password"]}
    )
