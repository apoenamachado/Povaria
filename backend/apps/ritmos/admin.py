from django.contrib import admin

from apps.loops.admin import LoopInline

from .models import Ritmo, Variacao


class VariacaoInline(admin.TabularInline):
    model = Variacao
    extra = 0
    show_change_link = True
    fields = ["ordem", "nome", "slug", "descricao", "imagem", "ativo"]


@admin.register(Ritmo)
class RitmoAdmin(admin.ModelAdmin):
    list_display = ["nome", "territorio", "matriz", "ordem", "ativo"]
    list_filter = ["matriz", "ativo"]
    search_fields = ["nome", "descricao", "territorio"]
    prepopulated_fields = {"slug": ("nome",)}
    inlines = [VariacaoInline]
    fieldsets = [
        ("Ritmo", {"fields": ["nome", "slug", "descricao", "imagem_capa", "ordem", "ativo"]}),
        ("História e detalhes", {"fields": ["historia", "territorio", "matriz", "patrimonio"]}),
    ]


@admin.register(Variacao)
class VariacaoAdmin(admin.ModelAdmin):
    list_display = ["nome", "ritmo", "ordem", "ativo"]
    list_filter = ["ritmo", "ativo"]
    search_fields = ["nome", "descricao", "ritmo__nome"]
    autocomplete_fields = ["ritmo"]
    prepopulated_fields = {"slug": ("nome",)}
    inlines = [LoopInline]
