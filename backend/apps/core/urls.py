"""Rotas públicas do pacote de dados (registradas sob api/pacote/)."""
from django.urls import path

from . import views

app_name = "pacote"

urlpatterns = [
    path("versao/", views.versao, name="versao"),
    path("catalogo.json", views.catalogo, name="catalogo"),
    path("manifesto.json", views.manifesto, name="manifesto"),
    path("pacote.zip", views.pacote_zip, name="pacote-zip"),
    path("midia/<path:caminho>", views.midia, name="midia"),
]
