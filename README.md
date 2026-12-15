# App Povaria

Plataforma viva da cultura popular brasileira: catálogo de ritmos — jongo,
capoeira angola, samba de roda, coco e muitos outros — em que cada ritmo tem
página própria com loop tocável gravado por mestres e mestras, história,
instrumentos, cantigas, mestres, grupos que difundem, professores e espaços
culturais.

O loop é a porta de entrada; o mapa de pessoas e territórios é o diferencial.

## História

O Projeto Povaria nasceu em 2019, como "Memória da Cultura Popular
Brasileira", num primeiro esboço em Django. Esse código original está
preservado intacto na branch `legado-2019`. Em 2026 o projeto recomeça nesta
branch, com arquitetura modular pensada para crescer por décadas: cada
funcionalidade nova entra como módulo, sem precisar refazer o que já existe.

## Arquitetura

- `backend/` — Django + PostgreSQL, um app Django por domínio
  (ritmos, loops, pessoas, grupos, espaços, professores, agenda, escolas,
  loja, parceiros, curadoria). API REST para os clientes.
- `frontend/` — PWA em React + TypeScript (Vite), focado no celular.
  Depois da validação, o mobile vem em React Native/Expo reaproveitando a
  mesma API e a mesma linguagem.
- `docs/` — decisões de arquitetura e produto.

Princípios de interface: simples e minimalista. Na tela do loop, só o mixer
e o toque. Os links **Aprender** e **Comprar** aparecem apenas dentro do
detalhe de cada instrumento, quando o usuário pede.

## Como rodar (desenvolvimento)

```bash
docker compose up -d          # PostgreSQL de desenvolvimento
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env          # ajuste os valores locais
python manage.py migrate
python manage.py runserver
```

## Idealizador

Apoena Machado Cunha — cantador, arte-educador e pesquisador da cultura
popular brasileira, idealizador do Jongo do Cerrado (Brasília, 2014).
