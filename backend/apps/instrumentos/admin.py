from django.contrib import admin

from apps.loops.models import InstrumentoDoLoop

from .models import Instrumento


class StemInline(admin.TabularInline):
    model = InstrumentoDoLoop
    extra = 0
    fields = ["loop", "funcao", "volume_padrao", "pan_padrao", "ativo"]
    readonly_fields = ["loop"]


@admin.register(Instrumento)
class InstrumentoAdmin(admin.ModelAdmin):
    list_display = ["nome", "ordem", "ativo"]
    list_filter = ["ativo"]
    search_fields = ["nome", "descricao", "detalhes"]
    prepopulated_fields = {"slug": ("nome",)}
    inlines = [StemInline]
    fieldsets = [
        ("Instrumento", {"fields": ["nome", "slug", "descricao", "detalhes",
                                    "imagem", "ordem", "ativo"]}),
        ("Detalhe do instrumento no app",
         {"fields": ["link_aprender", "link_comprar"],
          "description": "Aprender e Comprar só aparecem quando o usuário "
                         "abre o detalhe deste instrumento."}),
    ]
