"""Instrumento: ficha com Aprender/Comprar, exibidos só no detalhe."""
from django.db import models


class Instrumento(models.Model):
    nome = models.CharField("nome", max_length=120)
    slug = models.SlugField("endereço (slug)", max_length=140, unique=True)
    descricao = models.TextField("descrição curta", blank=True)
    detalhes = models.TextField("detalhes e função", blank=True,
                                help_text="Como é feito, como se toca, afinação, função no ritmo.")
    imagem = models.ImageField("imagem", upload_to="instrumentos/", blank=True, null=True)
    link_aprender = models.URLField("link Aprender", blank=True,
                                    help_text="Aula, vídeo ou página de aprendizagem.")
    link_comprar = models.URLField("link Comprar (parceiro)", blank=True,
                                   help_text="Link rastreável da loja parceira.")
    ordem = models.PositiveIntegerField("ordem", default=0)
    ativo = models.BooleanField("ativo (visível no app)", default=True)
    criado_em = models.DateTimeField(auto_now_add=True)
    atualizado_em = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "instrumento"
        verbose_name_plural = "instrumentos"
        ordering = ["ordem", "nome"]

    def __str__(self):
        return self.nome
