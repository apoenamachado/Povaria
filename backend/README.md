# Backend — Django + PostgreSQL

Servidor do App Povaria. Monólito modular: um app Django por domínio em
`apps/`, cada um com responsabilidade única e README próprio.

- `config/settings/` — configurações separadas: `base.py`, `dev.py`, `prod.py`.
- `apps/` — módulos de domínio (core, ritmos, loops, pessoas, grupos,
  espacos, professores, agenda, escolas, loja, parceiros, curadoria).
- API REST (Django REST Framework) consumida pelo PWA e, depois, pelo mobile.

Variáveis de ambiente: ver `.env.example` (sem segredos no repositório).

## Admin de cadastros

O Django Admin é a tela de cadastro do Povaria: ritmos (com loops dentro da
página do ritmo), loops (com os instrumentos/stems dentro da página do
loop), instrumentos (com links Aprender e Comprar), mestres e mestras,
grupos, professores e espaços culturais.

```bash
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
python manage.py migrate                 # SQLite local, sem instalar nada
python manage.py loaddata dados_iniciais # 4 ritmos do MVP + instrumentos
python manage.py createsuperuser         # seu usuário de administração
python manage.py runserver
```

Abra http://127.0.0.1:8000/admin/ e entre com o superusuário criado.
Para usar o PostgreSQL do `docker compose`, defina `USE_POSTGRES=1` antes
dos comandos de banco.
