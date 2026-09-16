from __future__ import annotations

import re

from pydantic import BaseModel, Field, field_validator

from app.auth.config import MIN_PASSWORD_LENGTH


# Voluntarily permissive: the address is an identifier here, nothing is ever
# sent to it. The point is to reject an obvious typo, not to decide what RFC
# 5322 allows.
_EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _normalise_email(value: str) -> str:
    email = value.strip().lower()
    if not _EMAIL.match(email):
        raise ValueError("Adresse e-mail invalide.")
    return email


class SignupRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    email: str = Field(max_length=320)
    # The upper bound is not cosmetic: Argon2 hashes whatever it is given, so an
    # unbounded field lets a single request burn arbitrary CPU.
    password: str = Field(min_length=MIN_PASSWORD_LENGTH, max_length=200)

    @field_validator("email")
    @classmethod
    def check_email(cls, value: str) -> str:
        return _normalise_email(value)

    @field_validator("name")
    @classmethod
    def strip_name(cls, value: str) -> str:
        name = value.strip()
        if not name:
            raise ValueError("Le nom ne peut pas être vide.")
        return name


class LoginRequest(BaseModel):
    email: str = Field(max_length=320)
    password: str = Field(min_length=1, max_length=200)

    @field_validator("email")
    @classmethod
    def check_email(cls, value: str) -> str:
        return _normalise_email(value)


class AccountResponse(BaseModel):
    id: int
    name: str
    email: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    account: AccountResponse
