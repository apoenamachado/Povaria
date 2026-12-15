from django.contrib import admin

from .models import Professor


@admin.register(Professor)
class ProfessorAdmin(admin.ModelAdmin):
    list_display = ["nome", "cidade", "uf", "ordem", "ativo"]
    list_filter = ["uf", "ativo", "ritmos"]
    search_fields = ["nome", "descricao", "cidade"]
    prepopulated_fields = {"slug": ("nome",)}
    filter_horizontal = ["ritmos"]
