"""Loop tocável de uma variação de ritmo e seus stems."""
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models


class Loop(models.Model):
    ritmo = models.ForeignKey("ritmos.Ritmo", on_delete=models.CASCADE,
                              related_name="loops", verbose_name="ritmo")
    titulo = models.CharField("título", max_length=160,
                              help_text="Ex.: Jongo — toque tradicional.")
    # BPM limitado a 40-260 (v0.52), igual ao app: o admin recusa
    # fora da faixa; valor antigo fora dela é limitado na leitura
    # pelo app (clamp declarado), sem apagar o cadastro.
    andamento_bpm = models.PositiveIntegerField(
        "andamento (BPM)", default=96,
        validators=[MinValueValidator(40), MaxValueValidator(260)],
        help_text="Entre 40 e 260 BPM.")
    compasso = models.CharField("compasso", max_length=20, default="4/4")
    variacao = models.ForeignKey(
        "ritmos.Variacao", on_delete=models.PROTECT,
        related_name="loops", verbose_name="variação",
        help_text="Toque/variação do ritmo a que este loop pertence "
                  "(Ritmo -> Variação -> Loop).")
    audio_referencia = models.FileField("áudio de referência (mix completo)",
                                        upload_to="loops/referencia/", blank=True, null=True)
    creditos = models.TextField("créditos de quem tocou", blank=True,
                                help_text="Mestres e músicos gravados, com consentimento.")
    ordem = models.PositiveIntegerField("ordem", default=0)
    ativo = models.BooleanField("ativo (visível no app)", default=True)
    criado_em = models.DateTimeField(auto_now_add=True)
    atualizado_em = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "loop"
        verbose_name_plural = "loops"
        ordering = ["ritmo", "ordem", "titulo"]

    def __str__(self):
        return f"{self.ritmo.nome} — {self.titulo}"


class InstrumentoDoLoop(models.Model):
    """Stem/canal do mixer: um instrumento dentro de um loop."""
    loop = models.ForeignKey(Loop, on_delete=models.CASCADE,
                             related_name="stems", verbose_name="loop")
    instrumento = models.ForeignKey("instrumentos.Instrumento", on_delete=models.PROTECT,
                                    related_name="stems", verbose_name="instrumento")
    funcao = models.CharField("função no ritmo", max_length=200, blank=True,
                              help_text="Ex.: marca o tempo grave; responde ao candongueiro.")
    audio_stem = models.FileField("áudio do stem", upload_to="loops/stems/",
                                  blank=True, null=True)
    volume_padrao = models.FloatField(
        "volume padrão (0 a 1)", default=0.8,
        validators=[MinValueValidator(0), MaxValueValidator(1)])
    pan_padrao = models.FloatField(
        "pan padrão (-1 esquerda a 1 direita)", default=0,
        validators=[MinValueValidator(-1), MaxValueValidator(1)])
    ordem = models.PositiveIntegerField("ordem no mixer", default=0)
    ativo = models.BooleanField("ativo", default=True)

    class Meta:
        verbose_name = "instrumento do loop (stem)"
        verbose_name_plural = "instrumentos do loop (stems)"
        ordering = ["loop", "ordem", "instrumento"]
        constraints = [models.UniqueConstraint(fields=["loop", "instrumento"],
                                               name="stem_unico_por_loop")]

    def __str__(self):
        return f"{self.instrumento.nome} em {self.loop}"
