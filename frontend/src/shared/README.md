# shared

Camada comum aos módulos — é a parte reaproveitável pela futura stack
React + TypeScript + Vite (ver `frontend/README.md`):

- `config.js` — URL base da API (configurável; padrão: mesma origem) e
  endpoints de `/api/pacote/`.
- `db.js` — wrapper mínimo de IndexedDB (catálogo, manifesto local e
  estado offline), sem biblioteca externa.
- `pacote.js` — baixar/atualizar o pacote offline só com o que mudou
  (diff por sha256 conferido contra o Cache Storage), estado do botão
  "Navegar offline" e ligação das mídias da tela ao cache local.
- `util.js` — formatação, escape de HTML, normalização de caminhos e
  referências por slug.
- `styles.css` — interface simples e minimalista, pensada para o celular.
