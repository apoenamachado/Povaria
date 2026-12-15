"""Configurações de produção. Segredos vêm de variáveis de ambiente."""
from .base import *  # noqa: F401,F403

DEBUG = False
# CORS_ALLOWED_ORIGINS e demais valores reais entram por ambiente.
