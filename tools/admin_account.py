"""Créer le premier administrateur, ou promouvoir un compte existant.

Exécuter depuis la racine : python -m tools.admin_account --email personne@exemple.ma
Le mot de passe généré n'est affiché qu'à la création ; les comptes existants
conservent leur mot de passe. Ne jamais publier la sortie de cette commande.
"""

import argparse
import json
import secrets

from sqlalchemy import select

from app.auth.models import User
from app.auth.schemas import _normalise_email
from app.auth.security import hash_password
from app.db import SessionLocal, run_migrations


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--email", required=True)
    parser.add_argument("--name", default="Administrateur")
    args = parser.parse_args()
    email = _normalise_email(args.email)
    run_migrations()
    with SessionLocal() as session:
        user = session.scalar(select(User).where(User.email == email))
        password = None
        if user is None:
            password = secrets.token_urlsafe(18)
            user = User(
                email=email, name=args.name, password_hash=hash_password(password), role="admin"
            )
            session.add(user)
        else:
            user.role = "admin"
        session.commit()
        print(
            json.dumps(
                {
                    "email": email,
                    "role": "admin",
                    "created": password is not None,
                    "password": password,
                }
            )
        )


if __name__ == "__main__":
    main()
