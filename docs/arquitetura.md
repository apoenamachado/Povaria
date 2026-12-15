# Arquitetura do App Povaria — decisões

## Objetivo

Catálogo vivo dos ritmos da cultura popular brasileira. Cada ritmo tem
página com loop tocável (stems por instrumento, mixer, andamento), história,
instrumentos, cantigas, mestres e mestras, grupos, professores e espaços
culturais. MVP: jongo, capoeira angola, samba de roda e coco.

## Decisões

- **Servidor: Django + PostgreSQL.** Painel administrativo pronto para
  cadastro e curadoria das fichas; ORM, autenticação e permissões maduros;
  um app Django por domínio, para crescer de forma modular.
- **Cliente primeiro: PWA** em React + TypeScript (Vite), focado no celular,
  sem depender de lojas de aplicativo para validar.
- **Mobile depois: React Native/Expo**, mesma linguagem (TypeScript) e mesma
  API do PWA, após a validação do MVP.
- **Interface simples e minimalista.** A tela do loop mostra só o mixer e o
  toque. **Aprender** e **Comprar** aparecem apenas dentro do detalhe de
  cada instrumento.
- **Offline-first desde o início.** Os cadastros são consolidados antes de
  publicar num pacote versionado (`catalogo.json` + manifesto com SHA-256
  de cada mídia + zip), servido em `/api/pacote/`. O PWA guarda catálogo e
  mídias no aparelho (service worker, IndexedDB, Cache Storage), lê local
  primeiro e só baixa o que mudou. Botão **Navegar offline** baixa o pacote
  e liga a navegação 100% local. Ver `docs/offline-first.md`.
- **Mídia:** stems de áudio servidos via armazenamento de objetos + CDN;
  cada loop creditado a quem tocou, com consentimento registrado.
- **Ética e direitos:** mestres, mestras e comunidades nomeados e
  remunerados; nada de loop genérico sem nome e território. Consentimento é
  dado do sistema, não papel solto.
- **Sustentação:** assinatura individual, licença para escolas
  (Lei 10.639/03 e 11.645/08), fomento público, loja e parcerias com
  empresas de instrumentos (venda por links dentro do detalhe do
  instrumento).

## Modularidade

Cada funcionalidade é um módulo no servidor (`backend/apps/<dominio>`) e no
cliente (`frontend/src/modules/<dominio>`), com responsabilidade única e
README próprio. Módulo novo não altera os existentes; comunicação entre
módulos por API e modelos bem definidos.
