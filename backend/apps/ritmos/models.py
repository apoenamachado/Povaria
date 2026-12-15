"""Ritmo: página central do catálogo da cultura popular brasileira."""
from django.db import models


class Ritmo(models.Model):
    class Matriz(models.TextChoices):
        AFRO = "afro", "Afro-brasileira"
        INDIGENA = "indigena", "Indígena"
        AFRO_INDIGENA = "afro-indigena", "Afro-indígena"
        POPULAR = "popular", "Popular / regional"
        OUTRA = "outra", "Outra"

    nome = models.CharField("nome", max_length=120)
    slug = models.SlugField("endereço (slug)", max_length=140, unique=True,
                            help_text="Usado no endereço da página do ritmo.")
    descricao = models.TextField("descrição curta",
                                 help_text="Resumo que aparece no catálogo e no topo da página.")
    historia = models.TextField("história e detalhes", blank=True,
                                help_text="Origem, função social/ritual, trajetória e curiosidades.")
    territorio = models.CharField("origem / território", max_length=200, blank=True)
    matriz = models.CharField("matriz cultural", max_length=20,
                              choices=Matriz.choices, default=Matriz.AFRO)
    patrimonio = models.CharField("patrimônio", max_length=200, blank=True,
                                  help_text="Ex.: Patrimônio imaterial do Brasil (IPHAN, 2005).")
    imagem_capa = models.ImageField("imagem de capa", upload_to="ritmos/capas/",
                                    blank=True, null=True)
    ordem = models.PositiveIntegerField("ordem no catálogo", default=0)
    ativo = models.BooleanField("ativo (visível no app)", default=True)
    criado_em = models.DateTimeField(auto_now_add=True)
    atualizado_em = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "ritmo"
        verbose_name_plural = "ritmos"
        ordering = ["ordem", "nome"]

    def __str__(self):
        return self.nome
