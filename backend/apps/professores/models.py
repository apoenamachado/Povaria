"""Quem ensina o ritmo (presencial ou online)."""
from django.db import models


class Professor(models.Model):
    nome = models.CharField("nome", max_length=200)
    slug = models.SlugField("endereço (slug)", max_length=220, unique=True)
    descricao = models.TextField("descrição / biografia", blank=True)
    cidade = models.CharField("cidade", max_length=120, blank=True)
    uf = models.CharField("UF", max_length=2, blank=True)
    contato = models.CharField("contato público", max_length=200, blank=True,
                               help_text="E-mail, telefone/WhatsApp ou rede social.")
    imagem = models.ImageField("imagem", upload_to="professores/", blank=True, null=True)
    ritmos = models.ManyToManyField("ritmos.Ritmo", related_name="professores",
                                    verbose_name="ritmos", blank=True)
    ordem = models.PositiveIntegerField("ordem", default=0)
    ativo = models.BooleanField("ativo (visível no app)", default=True)
    criado_em = models.DateTimeField(auto_now_add=True)
    atualizado_em = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "professor(a)"
        verbose_name_plural = "professores"
        ordering = ["ordem", "nome"]

    def __str__(self):
        return self.nome
