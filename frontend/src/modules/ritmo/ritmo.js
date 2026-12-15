// Página do ritmo: descrição, história, loops (player), mestres, grupos,
// professores e espaços — tudo dos dados locais.

import { esc, lista, porSlug, slugDe } from "../../shared/util.js";
import { fichasDoRitmo, renderListaFichas } from "../fichas/fichas.js";
import { renderPlayer, stemsDoLoop } from "../player/player.js";

export function renderRitmo(catalogo, slug) {
  const ritmo = porSlug(catalogo?.ritmos).get(slug);
  if (!ritmo) return `<p class="aviso">Ritmo não encontrado.</p>`;

  const loops = lista(catalogo?.loops)
    .filter((loop) => slugDe(loop.ritmo) === ritmo.slug)
    .sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0));

  // Instrumentos que aparecem nos loops deste ritmo (sem Aprender/Comprar
  // aqui: isso só dentro do detalhe de cada instrumento).
  const instrumentos = porSlug(catalogo?.instrumentos);
  const slugsInstrumentos = new Set();
  for (const loop of loops) {
    for (const stem of stemsDoLoop(catalogo, loop)) {
      const s = slugDe(stem.instrumento);
      if (s) slugsInstrumentos.add(s);
    }
  }
  const listaInstrumentos = [...slugsInstrumentos]
    .map((s) => instrumentos.get(s))
    .filter(Boolean);

  const capa = ritmo.imagem_capa || ritmo.imagem;
  const meta = [ritmo.territorio, ritmo.matriz, ritmo.patrimonio]
    .filter(Boolean)
    .map(esc)
    .join(" · ");

  return `
    <p><a href="#/">← Ritmos</a></p>
    <h2>${esc(ritmo.nome)}</h2>
    ${meta ? `<p class="meta">${meta}</p>` : ""}
    ${
      capa
        ? `<span class="foto"><img data-midia="${esc(capa)}" alt="">
             <span data-midia-aviso hidden>Imagem não baixada</span></span>`
        : ""
    }
    ${ritmo.descricao ? `<p>${esc(ritmo.descricao)}</p>` : ""}
    ${ritmo.historia ? `<h3>História</h3><p>${esc(ritmo.historia)}</p>` : ""}
    ${
      loops.length
        ? `<h3>Loops</h3>${loops.map((loop) => renderPlayer(catalogo, loop)).join("")}`
        : ""
    }
    ${
      listaInstrumentos.length
        ? `<section><h3>Instrumentos</h3><ul class="lista-simples">${listaInstrumentos
            .map(
              (instrumento) =>
                `<li><a href="#/instrumento/${encodeURIComponent(instrumento.slug)}">${esc(instrumento.nome)}</a></li>`,
            )
            .join("")}</ul></section>`
        : ""
    }
    ${renderListaFichas("Mestres e mestras", "pessoas", fichasDoRitmo(catalogo, "pessoas", ritmo))}
    ${renderListaFichas("Grupos", "grupos", fichasDoRitmo(catalogo, "grupos", ritmo))}
    ${renderListaFichas("Professores", "professores", fichasDoRitmo(catalogo, "professores", ritmo))}
    ${renderListaFichas("Espaços", "espacos", fichasDoRitmo(catalogo, "espacos", ritmo))}`;
}
