"""Configurações de desenvolvimento local.

Por padrão usa SQLite (zero instalação) para rodar o admin na hora.
Para usar o PostgreSQL do docker-compose, defina USE_POSTGRES=1.
"""
import os

from .base import *  # noqa: F401,F403

DEBUG = True
ALLOWED_HOSTS = ["localhost", "127.0.0.1"]
CORS_ALLOW_ALL_ORIGINS = True  # apenas em desenvolvimento

if not os.environ.get("USE_POSTGRES"):
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": BASE_DIR / "db.sqlite3",
        }
    }
