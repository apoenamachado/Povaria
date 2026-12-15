"""URLs raiz do App Povaria. Cada módulo registra suas rotas de API."""
from django.contrib import admin
from django.urls import include, path

urlpatterns = [
    path("admin/", admin.site.urls),
    # Pacote de dados offline-first (leitura pública, sem login).
    path("api/pacote/", include("apps.core.urls")),
    # Rotas de API por módulo entram aqui conforme cada app ganha endpoints,
    # por exemplo: path("api/ritmos/", include("apps.ritmos.urls")),
]
