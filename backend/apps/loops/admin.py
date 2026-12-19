from django.contrib import admin

from .models import InstrumentoDoLoop, Loop


class InstrumentoDoLoopInline(admin.TabularInline):
    model = InstrumentoDoLoop
    extra = 1
    autocomplete_fields = ["instrumento"]
    fields = ["ordem", "instrumento", "funcao", "audio_stem",
              "volume_padrao", "pan_padrao", "ativo"]


class LoopInline(admin.StackedInline):
    model = Loop
    extra = 0
    show_change_link = True
    fields = ["titulo", "ritmo", "andamento_bpm", "compasso",
              "audio_referencia", "ordem", "ativo"]


@admin.register(Loop)
class LoopAdmin(admin.ModelAdmin):
    list_display = ["titulo", "ritmo", "variacao", "andamento_bpm",
                    "compasso", "ordem", "ativo"]
    list_filter = ["ritmo", "variacao", "ativo"]
    search_fields = ["titulo", "ritmo__nome", "variacao__nome"]
    autocomplete_fields = ["ritmo", "variacao"]
    inlines = [InstrumentoDoLoopInline]


@admin.register(InstrumentoDoLoop)
class InstrumentoDoLoopAdmin(admin.ModelAdmin):
    list_display = ["instrumento", "loop", "funcao", "volume_padrao", "pan_padrao", "ativo"]
    list_filter = ["loop__ritmo", "ativo"]
    search_fields = ["instrumento__nome", "loop__titulo", "funcao"]
    autocomplete_fields = ["loop", "instrumento"]
