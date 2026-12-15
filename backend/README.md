# Backend — Django + PostgreSQL

Servidor do App Povaria. Monólito modular: um app Django por domínio em
`apps/`, cada um com responsabilidade única e README próprio.

- `config/settings/` — configurações separadas: `base.py`, `dev.py`, `prod.py`.
- `apps/` — módulos de domínio (core, ritmos, loops, pessoas, grupos,
  espacos, professores, agenda, escolas, loja, parceiros, curadoria).
- API REST (Django REST Framework) consumida pelo PWA e, depois, pelo mobile.

Variáveis de ambiente: ver `.env.example` (sem segredos no repositório).
