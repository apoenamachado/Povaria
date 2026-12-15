// Fichas: mestres (pessoas), grupos, professores, espaços — e o detalhe
// do instrumento, único lugar onde Aprender e Comprar aparecem.

import { esc, lista, porSlug, slugDe } from "../../shared/util.js";

export const TIPOS_FICHA = {
  pessoas: "Mestre / mestra",
  grupos: "Grupo",
  professores: "Professor / professora",
  espacos: "Espaço cultural",
};

// Fichas de uma coleção ligadas a um ritmo. Aceita os dois sentidos de
// referência: ficha.ritmos com slugs, ou ritmo.<colecao> com slugs.
export function fichasDoRitmo(catalogo, colecao, ritmo) {
  const todas = lista(catalogo?.[colecao]);
  const declaradasNoRitmo = new Set(lista(ritmo?.[colecao]).map(slugDe));
  return todas
    .filter(
      (ficha) =>
        declaradasNoRitmo.has(ficha.slug) ||
        lista(ficha.ritmos).map(slugDe).includes(ritmo.slug),
    )
    .sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0));
}

export function renderListaFichas(titulo, colecao, fichas) {
  if (!fichas.length) return "";
  const itens = fichas
    .map((ficha) => {
      const lugar = [ficha.cidade, ficha.uf].filter(Boolean).join(" / ");
      return `<li>
        <a href="#/ficha/${colecao}/${encodeURIComponent(ficha.slug)}">${esc(ficha.nome)}</a>
        ${lugar ? `<span class="meta">${esc(lugar)}</span>` : ""}
      </li>`;
    })
    .join("");
  return `<section><h3>${esc(titulo)}</h3><ul class="lista-simples">${itens}</ul></section>`;
}

function imagem(ficha) {
  if (!ficha.imagem) return "";
  return `<span class="foto">
    <img data-midia="${esc(ficha.imagem)}" alt="">
    <span data-midia-aviso hidden>Imagem não baixada</span>
  </span>`;
}

export function renderFicha(catalogo, colecao, slug) {
  const ficha = porSlug(catalogo?.[colecao]).get(slug);
  if (!ficha) return `<p class="aviso">Ficha não encontrada.</p>`;
  const ritmos = porSlug(catalogo?.ritmos);
  const ligados = lista(ficha.ritmos)
    .map(slugDe)
    .map((s) => ritmos.get(s))
    .filter(Boolean);
  const lugar = [ficha.cidade, ficha.uf].filter(Boolean).join(" / ");
  return `
    <p><a href="#/">← Ritmos</a></p>
    <h2>${esc(ficha.nome)}</h2>
    <p class="meta">${esc(TIPOS_FICHA[colecao] || "")}${lugar ? ` · ${esc(lugar)}` : ""}</p>
    ${imagem(ficha)}
    ${ficha.descricao ? `<p>${esc(ficha.descricao)}</p>` : ""}
    ${ficha.contato ? `<p class="meta">Contato: ${esc(ficha.contato)}</p>` : ""}
    ${
      ligados.length
        ? `<h3>Ritmos</h3><ul class="lista-simples">${ligados
            .map(
              (ritmo) =>
                `<li><a href="#/ritmo/${encodeURIComponent(ritmo.slug)}">${esc(ritmo.nome)}</a></li>`,
            )
            .join("")}</ul>`
        : ""
    }`;
}

// Detalhe do instrumento: aqui, e só aqui, entram Aprender e Comprar.
export function renderInstrumento(catalogo, slug) {
  const instrumento = porSlug(catalogo?.instrumentos).get(slug);
  if (!instrumento) return `<p class="aviso">Instrumento não encontrado.</p>`;
  const aprender = instrumento.link_aprender || instrumento.aprender;
  const comprar = instrumento.link_comprar || instrumento.comprar;
  const botao = (url, rotulo) =>
    url
      ? `<a class="botao-principal" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${rotulo}</a>`
      : "";
  return `
    <p><a href="#/">← Ritmos</a></p>
    <h2>${esc(instrumento.nome)}</h2>
    ${imagem(instrumento)}
    ${instrumento.descricao ? `<p>${esc(instrumento.descricao)}</p>` : ""}
    ${instrumento.detalhes ? `<p>${esc(instrumento.detalhes)}</p>` : ""}
    ${
      aprender || comprar
        ? `<div class="acoes-instrumento">
             ${botao(aprender, "Aprender")}
             ${botao(comprar, "Comprar")}
           </div>
           <p class="meta">Aprender e Comprar abrem sites parceiros e precisam de internet.</p>`
        : ""
    }`;
}
