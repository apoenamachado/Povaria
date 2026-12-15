"""Configurações base do App Povaria, compartilhadas entre ambientes."""
import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent.parent

SECRET_KEY = os.environ.get("DJANGO_SECRET_KEY", "chave-de-desenvolvimento")
DEBUG = False
ALLOWED_HOSTS = os.environ.get("DJANGO_ALLOWED_HOSTS", "").split(",")

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "corsheaders",
    "rest_framework",
    # Módulos de domínio do Povaria (um app por funcionalidade)
    "apps.core",
    "apps.ritmos",
    "apps.loops",
    "apps.instrumentos",
    "apps.pessoas",
    "apps.grupos",
    "apps.espacos",
    "apps.professores",
    "apps.agenda",
    "apps.escolas",
    "apps.loja",
    "apps.parceiros",
    "apps.curadoria",
]

MIDDLEWARE = [
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
]

ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

# PostgreSQL. Em desenvolvimento, suba com `docker compose up -d` na raiz.
DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": os.environ.get("POSTGRES_DB", "povaria"),
        "USER": os.environ.get("POSTGRES_USER", "povaria"),
        "PASSWORD": os.environ.get("POSTGRES_PASSWORD", "povaria-dev"),
        "HOST": os.environ.get("POSTGRES_HOST", "localhost"),
        "PORT": os.environ.get("POSTGRES_PORT", "5432"),
    }
}

LANGUAGE_CODE = "pt-br"
TIME_ZONE = "America/Sao_Paulo"
USE_I18N = True
USE_TZ = True

STATIC_URL = "static/"
MEDIA_URL = "media/"
MEDIA_ROOT = BASE_DIR / "media"
# Pacote de dados offline-first gerado por `manage.py consolidar_dados`
# (catalogo.json + manifesto.json + midia/; o zip fica ao lado da pasta).
# Servido publicamente em api/pacote/. Não versionar: é artefato gerado.
PACOTE_DADOS_DIR = Path(os.environ.get("PACOTE_DADOS_DIR", BASE_DIR / "pacote_dados"))
FIXTURE_DIRS = [BASE_DIR / "fixtures"]
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"
