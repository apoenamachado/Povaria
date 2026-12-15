from django.contrib import admin

from apps.loops.admin import InstrumentoDoLoopInline  # noqa: F401  (reuso futuro)
from apps.loops.models import Loop

from .models import Ritmo


class LoopInline(admin.StackedInline):
    model = Loop
    extra = 0
    show_change_link = True
    fields = ["titulo", "andamento_bpm", "compasso", "variacao",
              "audio_referencia", "ordem", "ativo"]


@admin.register(Ritmo)
class RitmoAdmin(admin.ModelAdmin):
    list_display = ["nome", "territorio", "matriz", "ordem", "ativo"]
    list_filter = ["matriz", "ativo"]
    search_fields = ["nome", "descricao", "territorio"]
    prepopulated_fields = {"slug": ("nome",)}
    inlines = [LoopInline]
    fieldsets = [
        ("Ritmo", {"fields": ["nome", "slug", "descricao", "imagem_capa", "ordem", "ativo"]}),
        ("História e detalhes", {"fields": ["historia", "territorio", "matriz", "patrimonio"]}),
    ]
