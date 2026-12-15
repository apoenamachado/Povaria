// Catálogo de ritmos: lista + busca simples, sempre a partir dos dados
// locais (o catálogo guardado no aparelho).

import { esc, lista } from "../../shared/util.js";

export function renderCatalogo(catalogo) {
  const ritmos = [...lista(catalogo?.ritmos)].sort(
    (a, b) => (a.ordem ?? 0) - (b.ordem ?? 0),
  );
  if (!ritmos.length) {
    return `<p class="aviso">Nenhum ritmo no catálogo ainda.</p>`;
  }
  const cartoes = ritmos
    .map((ritmo) => {
      const capa = ritmo.imagem_capa || ritmo.imagem;
      const meta = [ritmo.territorio, ritmo.matriz]
        .filter(Boolean)
        .map(esc)
        .join(" · ");
      return `
        <li class="cartao" data-busca="${esc(
          `${ritmo.nome} ${ritmo.territorio || ""} ${ritmo.matriz || ""}`.toLowerCase(),
        )}">
          <a href="#/ritmo/${encodeURIComponent(ritmo.slug)}">
            ${
              capa
                ? `<span class="cartao-midia"><img data-midia="${esc(capa)}" alt="" loading="lazy"><span data-midia-aviso hidden>Imagem não baixada</span></span>`
                : ""
            }
            <strong>${esc(ritmo.nome)}</strong>
            ${meta ? `<span class="meta">${meta}</span>` : ""}
            ${ritmo.descricao ? `<span class="resumo">${esc(ritmo.descricao)}</span>` : ""}
          </a>
        </li>`;
    })
    .join("");
  return `
    <h2>Ritmos</h2>
    <label class="busca">
      <span class="sr-only">Buscar ritmo</span>
      <input type="search" id="busca-ritmos" placeholder="Buscar ritmo, território…" autocomplete="off">
    </label>
    <ul class="cartoes">${cartoes}</ul>
    <p class="aviso" id="busca-vazia" hidden>Nenhum ritmo encontrado.</p>`;
}

export function ligarBusca(raiz) {
  const campo = raiz.querySelector("#busca-ritmos");
  if (!campo) return;
  const cartoes = [...raiz.querySelectorAll("[data-busca]")];
  const vazia = raiz.querySelector("#busca-vazia");
  campo.addEventListener("input", () => {
    const termo = campo.value.trim().toLowerCase();
    let visiveis = 0;
    for (const cartao of cartoes) {
      const mostra = !termo || cartao.dataset.busca.includes(termo);
      cartao.hidden = !mostra;
      if (mostra) visiveis += 1;
    }
    if (vazia) vazia.hidden = visiveis > 0;
  });
}
