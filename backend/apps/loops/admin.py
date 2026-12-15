from django.contrib import admin

from .models import InstrumentoDoLoop, Loop


class InstrumentoDoLoopInline(admin.TabularInline):
    model = InstrumentoDoLoop
    extra = 1
    autocomplete_fields = ["instrumento"]
    fields = ["ordem", "instrumento", "funcao", "audio_stem",
              "volume_padrao", "pan_padrao", "ativo"]


@admin.register(Loop)
class LoopAdmin(admin.ModelAdmin):
    list_display = ["titulo", "ritmo", "andamento_bpm", "compasso", "ordem", "ativo"]
    list_filter = ["ritmo", "ativo"]
    search_fields = ["titulo", "ritmo__nome", "variacao"]
    autocomplete_fields = ["ritmo"]
    inlines = [InstrumentoDoLoopInline]


@admin.register(InstrumentoDoLoop)
class InstrumentoDoLoopAdmin(admin.ModelAdmin):
    list_display = ["instrumento", "loop", "funcao", "volume_padrao", "pan_padrao", "ativo"]
    list_filter = ["loop__ritmo", "ativo"]
    search_fields = ["instrumento__nome", "loop__titulo", "funcao"]
    autocomplete_fields = ["loop", "instrumento"]
