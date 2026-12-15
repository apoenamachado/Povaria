# Frontend — PWA em React + TypeScript

Cliente web do App Povaria, focado no celular e instalável como PWA.
Stack planejada: React + TypeScript + Vite. Sem dependências instaladas
nesta estrutura inicial; o `package.json` nasce com o primeiro módulo.

Organização modular, espelhando os domínios do servidor:

- `src/modules/catalogo/` — catálogo e busca de ritmos.
- `src/modules/ritmo/` — página de cada ritmo.
- `src/modules/player/` — loop tocável, mixer por instrumento e andamento.
  Interface simples e minimalista: Aprender e Comprar só dentro do detalhe
  do instrumento.
- `src/modules/fichas/` — mestres, grupos, professores e espaços.
- `src/modules/mapa/` — mapa da cultura popular por território.
- `src/modules/agenda/` — rodas, vivências e oficinas.
- `src/shared/` — componentes, cliente de API e utilidades comuns.

Depois da validação do MVP, o mobile vem em React Native/Expo, reaproveitando
a mesma API e a mesma linguagem.
