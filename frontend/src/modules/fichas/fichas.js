// Fichas: mestres (pessoas), grupos, professores, espaços — e o
// detalhe do instrumento, único lugar onde Aprender e Comprar
// aparecem, como painéis com profissionais/locais e lojas/artesãos.
//
// Nada é inventado: profissionais e lojas vêm do catálogo
// (instrumento.profissionais / instrumento.lojas, ou os campos
// link_aprender/link_comprar). Sem dado cadastrado, o painel mostra
// estado vazio elegante.

import { capaGrafica, iconeInstrumento } from "../../shared/icones.js";
import {
  esc,
  instrumentoVisivel,
  instrumentosVisiveis,
  lista,
  porSlug,
  slugDe,
  variacaoDoLoop,
} from "../../shared/util.js";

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
        <a class="linha-instrumento ficha-linha" data-ficha-linha="${esc(ficha.slug)}" href="#/ficha/${colecao}/${encodeURIComponent(ficha.slug)}">
          <span class="ficha-miniatura">${ficha.imagem
            ? `<img data-midia="${esc(ficha.imagem)}" alt="" loading="lazy"><span data-midia-aviso hidden></span>`
            : capaGrafica(ficha, "ritmo-capa-grafica capa-grafica")}</span>
          <span class="linha-texto">
            <strong>${esc(ficha.nome)}</strong>
            ${lugar ? `<span class="meta">${esc(lugar)}</span>` : ""}
            ${ficha.descricao ? `<span class="meta ficha-resumo">${esc(ficha.descricao)}</span>` : ""}
          </span>
          <span class="linha-seta" aria-hidden="true">›</span>
        </a>
      </li>`;
    })
    .join("");
  return `<section>${titulo ? `<h3>${esc(titulo)}</h3>` : ""}<ul class="lista-instrumentos lista-fichas">${itens}</ul></section>`;
}

// Página do mestre/grupo como mini site (v0.37): capa com foto
// pública identificável quando existe — sem foto confiável, a capa
// é a ilustração do ritmo ligado, nunca um rosto inventado —,
// sobre, trajetória, ritmos e fonte. Só dados do catálogo.
export function renderFicha(catalogo, colecao, slug) {
  const ficha = porSlug(catalogo?.[colecao]).get(slug);
  if (!ficha) return `<p class="aviso">Ficha não encontrada.</p>`;
  const ritmos = porSlug(catalogo?.ritmos);
  const ligados = lista(ficha.ritmos)
    .map(slugDe)
    .map((s) => ritmos.get(s))
    .filter(Boolean);
  const lugar = [ficha.cidade, ficha.uf].filter(Boolean).join(" / ");
  const capa = ficha.imagem || ligados[0]?.imagem_capa || ligados[0]?.imagem || null;
  const subtitulo = [TIPOS_FICHA[colecao] || "", ficha.anos || "", lugar]
    .filter(Boolean)
    .join(" · ");
  const dados = [
    ...(ficha.anos ? [["Anos", ficha.anos]] : []),
    ...(lugar ? [["Território", lugar]] : []),
    ...(ligados.length ? [["Ritmo", ligados.map((r) => r.nome).join(", ")]] : []),
  ];
  return `
    <article class="mini-site ficha-pagina" data-ficha-pagina="${esc(ficha.slug)}">
      <p><a class="voltar" href="#/ritmos">‹ Ritmos</a></p>
      <div class="ritmo-capa hero instrumento-hero mini-site-capa" data-ficha-capa>
        ${
          capa
            ? `<img data-midia="${esc(capa)}" alt=""><span data-midia-aviso hidden></span>`
            : capaGrafica(ficha, "ritmo-capa-grafica capa-grafica")
        }
        <div class="ritmo-capa-texto">
          <h2>${esc(ficha.nome)}</h2>
          ${subtitulo ? `<p class="hero-descricao">${esc(subtitulo)}</p>` : ""}
        </div>
      </div>
      ${ficha.credito_foto ? `<p class="meta ficha-credito">Foto: ${esc(ficha.credito_foto)}</p>` : ""}
      ${ficha.descricao ? `<h3 class="secao-titulo">Sobre</h3><p>${esc(ficha.descricao)}</p>` : ""}
      ${ficha.detalhes ? `<h3 class="secao-titulo">Trajetória</h3><p>${esc(ficha.detalhes)}</p>` : ""}
      ${
        dados.length
          ? `<h3 class="secao-titulo">Dados</h3>
             <dl class="produto-dados">${dados
               .map(([rotulo, valor]) => `<div><dt>${esc(rotulo)}</dt><dd>${esc(valor)}</dd></div>`)
               .join("")}</dl>`
          : ""
      }
      ${
        ligados.length
          ? `<h3 class="secao-titulo">Ritmos</h3><ul class="lista-instrumentos">${ligados
              .map(
                (ritmo) =>
                  `<li><a class="linha-instrumento" href="#/ritmo-detalhes/${encodeURIComponent(ritmo.slug)}">
                     <span class="ficha-miniatura">${ritmo.imagem_capa
                       ? `<img data-midia="${esc(ritmo.imagem_capa)}" alt="" loading="lazy"><span data-midia-aviso hidden></span>`
                       : capaGrafica(ritmo, "ritmo-capa-grafica capa-grafica")}</span>
                     <span class="linha-texto"><strong>${esc(ritmo.nome)}</strong></span>
                     <span class="linha-seta" aria-hidden="true">›</span>
                   </a></li>`,
              )
              .join("")}</ul>`
          : ""
      }
      ${ficha.contato ? `<p class="meta">Contato: ${esc(ficha.contato)}</p>` : ""}
      ${
        ficha.fonte
          ? `<p class="meta ficha-fonte">Fonte: ${
              ficha.fonte_url
                ? `<a href="${esc(ficha.fonte_url)}" target="_blank" rel="noopener noreferrer">${esc(ficha.fonte)}</a>`
                : esc(ficha.fonte)
            }</p>`
          : ""
      }
    </article>`;
}

// ---------------------------------------------------------------------------
// Instrumento: hero, descrição, detalhes e painéis Aprender/Comprar
// ---------------------------------------------------------------------------

function profissionaisDoInstrumento(instrumento) {
  const itens = lista(instrumento.profissionais || instrumento.aprender_lista);
  if (itens.length) return itens;
  const link = instrumento.link_aprender || instrumento.aprender;
  return typeof link === "string" && link
    ? [{ slug: "parceiro", nome: "Aprender com parceiro", url: link, externo: true }]
    : [];
}

function lojasDoInstrumento(instrumento, catalogo) {
  const reais = lista(catalogo?.lojas).filter((loja) =>
    lista(loja.instrumentos).map(slugDe).includes(instrumento.slug));
  const itens = [...reais, ...lista(instrumento.lojas || instrumento.comprar_lista)];
  if (itens.length) return itens;
  const link = instrumento.link_comprar || instrumento.comprar;
  return typeof link === "string" && link
    ? [{ slug: "parceiro", nome: "Comprar com parceiro", url: link, externo: true }]
    : [];
}

function linhaPainel(item, href) {
  const lugar = [item.cidade, item.uf].filter(Boolean).join(" / ");
  const resumo = item.descricao || item.resumo || "";
  const conteudo = `
    <span class="linha-texto">
      <strong>${esc(item.nome)}${item.exemplo ? ` <span class="selo-exemplo">Exemplo</span>` : ""}</strong>
      ${resumo ? `<span class="meta">${esc(resumo)}</span>` : ""}
      ${lugar ? `<span class="meta">${esc(lugar)}</span>` : ""}
    </span>
    <span class="linha-seta" aria-hidden="true">›</span>`;
  return item.externo && item.url
    ? `<li><a class="linha-instrumento" href="${esc(item.url)}" target="_blank" rel="noopener noreferrer">${conteudo}</a></li>`
    : `<li><a class="linha-instrumento" href="${href}">${conteudo}</a></li>`;
}

function painel(titulo, itens, vazio, hrefDe) {
  const marcador = titulo === "Aprender" ? " data-aprender" : titulo === "Comprar" ? " data-comprar" : "";
  return `
    <section class="painel-instrumento"${marcador}>
      <h3 class="secao-titulo">${titulo}</h3>
      ${
        itens.length
          ? `<ul class="lista-instrumentos">${itens.map((item) => linhaPainel(item, hrefDe(item))).join("")}</ul>`
          : `<p class="aviso estado-vazio">${vazio}</p>`
      }
    </section>`;
}

// Painel ocultável "Sobre o Instrumento" (v0.11), antes de
// Aprender: descrição completa só com dados que já existem no
// catálogo — a descrição e os detalhes cadastrados e os ritmos em
// cujo loop o instrumento aparece. Nada é inventado: sem descrição
// cadastrada, o painel diz isso em vez de preencher com texto novo.
function painelSobreInstrumento(catalogo, instrumento) {
  const ritmos = porSlug(catalogo?.ritmos);
  const loops = porSlug(catalogo?.loops);
  const ritmosDoInstrumento = [];
  for (const stem of lista(catalogo?.stems)) {
    if (slugDe(stem.instrumento) !== instrumento.slug) continue;
    const ritmo = ritmos.get(slugDe(loops.get(slugDe(stem.loop))?.ritmo));
    if (ritmo && !ritmosDoInstrumento.some((r) => r.slug === ritmo.slug)) {
      ritmosDoInstrumento.push(ritmo);
    }
  }
  const paragrafos = [];
  if (instrumento.descricao_completa) paragrafos.push(instrumento.descricao_completa);
  else if (instrumento.descricao) paragrafos.push(instrumento.descricao);
  if (instrumento.detalhes) paragrafos.push(instrumento.detalhes);
  if (ritmosDoInstrumento.length) {
    paragrafos.push(
      `No Povaria, ${instrumento.nome} aparece em ${ritmosDoInstrumento
        .map((ritmo) => ritmo.nome)
        .join(", ")}: entre no ritmo para ouvir o canal dele no mixer, ` +
        "ajustar o volume, silenciar e tocar junto.",
    );
  }
  const corpo = paragrafos.length
    ? paragrafos.map((texto) => `<p>${esc(texto)}</p>`).join("")
    : `<p class="aviso estado-vazio">Descrição completa em breve: ainda não há texto cadastrado para este instrumento.</p>`;
  // Ícone do instrumento dentro do bloco (v0.45, pedido dele):
  // saiu do card do nome e fica alinhado ao lado do texto, sem
  // quebrar as linhas.
  const iconeSobre = instrumento.imagem
    ? `<img data-midia="${esc(instrumento.imagem)}" alt="" loading="lazy"><span data-midia-aviso hidden></span>`
    : iconeInstrumento(instrumento.slug, instrumento.nome);
  return `
    <details class="painel-instrumento painel-sobre-instrumento" data-sobre-instrumento open>
      <summary class="secao-titulo painel-resumo">Sobre o Instrumento</summary>
      <div class="sobre-instrumento-corpo">
        <span class="sobre-instrumento-icone" data-sobre-instrumento-icone>${iconeSobre}</span>
        <div class="sobre-instrumento-texto">${corpo}</div>
      </div>
    </details>`;
}


// "Onde aparece" (v0.17): um instrumento toca em vários ritmos e
// em várias variações de cada ritmo (berimbau nos toques da
// capoeira, pandeiro em capoeira, samba de roda e coco). A relação
// vem dos stems: cada stem liga instrumento -> loop -> variação ->
// ritmo. Tocar numa linha leva direto ao loop daquela variação.
function ondeAparece(catalogo, instrumento) {
  const ritmos = porSlug(catalogo?.ritmos);
  const loops = porSlug(catalogo?.loops);
  const porRitmo = new Map();
  for (const stem of lista(catalogo?.stems)) {
    if (slugDe(stem.instrumento) !== instrumento.slug) continue;
    const loop = loops.get(slugDe(stem.loop));
    const ritmo = ritmos.get(slugDe(loop?.ritmo));
    if (!ritmo) continue;
    const variacao = variacaoDoLoop(catalogo, loop);
    if (!porRitmo.has(ritmo.slug)) porRitmo.set(ritmo.slug, { ritmo, variacoes: [] });
    const entrada = porRitmo.get(ritmo.slug);
    const chave = variacao?.slug || loop.slug;
    if (!entrada.variacoes.some((v) => v.chave === chave)) {
      entrada.variacoes.push({ chave, variacao, loop });
    }
  }
  return [...porRitmo.values()].sort(
    (a, b) => (a.ritmo.ordem ?? 0) - (b.ritmo.ordem ?? 0),
  );
}

function painelOndeAparece(catalogo, instrumento) {
  const grupos = ondeAparece(catalogo, instrumento);
  if (!grupos.length) {
    return `
    <section class="painel-instrumento" data-onde-aparece>
      <h3 class="secao-titulo">Onde aparece</h3>
      <p class="aviso estado-vazio">Ainda não aparece em nenhum loop cadastrado.</p>
    </section>`;
  }
  const blocos = grupos
    .map(({ ritmo, variacoes }) => {
      const linhas = variacoes
        .map(({ variacao }) => {
          const href = variacao
            ? `#/ritmo/${encodeURIComponent(ritmo.slug)}/${encodeURIComponent(variacao.slug)}`
            : `#/ritmo/${encodeURIComponent(ritmo.slug)}`;
          const nome = variacao?.nome || ritmo.nome;
          return `<li><a class="linha-instrumento" data-onde-aparece-linha="${esc(ritmo.slug)}/${esc(variacao?.slug || "")}" href="${href}">
            <span class="linha-texto">
              <strong>${esc(nome)}</strong>
              ${variacao?.descricao ? `<span class="meta">${esc(variacao.descricao)}</span>` : ""}
            </span>
            <span class="linha-seta" aria-hidden="true">›</span>
          </a></li>`;
        })
        .join("");
      return `<h4 class="onde-aparece-ritmo">${esc(ritmo.nome)}</h4>
        <ul class="lista-instrumentos">${linhas}</ul>`;
    })
    .join("");
  return `
    <section class="painel-instrumento" data-onde-aparece>
      <h3 class="secao-titulo">Onde aparece</h3>
      ${blocos}
    </section>`;
}

export function renderInstrumento(catalogo, slug) {
  const instrumento = porSlug(catalogo?.instrumentos).get(slug);
  // v0.52: sem aparecer em nenhum Ritmo, não é exibido nem por
  // link direto — o cadastro continua guardado.
  if (!instrumento || !instrumentoVisivel(catalogo, slug)) {
    return `<p class="aviso">Instrumento não encontrado.</p>`;
  }
  const profissionais = profissionaisDoInstrumento(instrumento);
  const lojas = lojasDoInstrumento(instrumento, catalogo);
  return `
    <article class="instrumento">
      <p><a class="voltar" href="#/instrumentos">‹ Instrumentos</a></p>
      <div class="ritmo-capa hero instrumento-hero">
        ${
          instrumento.foto || instrumento.imagem
            ? `<img data-midia="${esc(instrumento.foto || instrumento.imagem)}" alt=""><span data-midia-aviso hidden></span>`
            : capaGrafica(instrumento, "ritmo-capa-grafica capa-grafica")
        }
        <div class="ritmo-capa-texto">
          <h2>${esc(instrumento.nome)}</h2>
          ${instrumento.descricao ? `<p class="hero-descricao">${esc(instrumento.descricao)}</p>` : ""}
        </div>
      </div>
      ${instrumento.foto && instrumento.foto_credito ? `<p class="meta ficha-credito" data-foto-credito>Foto: ${esc(instrumento.foto_credito)}</p>` : ""}
      ${painelSobreInstrumento(catalogo, instrumento)}
      ${painelOndeAparece(catalogo, instrumento)}
      ${painel("Aprender", profissionais, "Em breve: profissionais cadastrados.", (item) =>
        `#/profissional/${encodeURIComponent(instrumento.slug)}/${encodeURIComponent(item.slug)}`,
      )}
      ${painel("Comprar", lojas, "Em breve: lojas e artesãos.", (item) =>
        `#/loja/${encodeURIComponent(instrumento.slug)}/${encodeURIComponent(item.slug)}`,
      )}
    </article>`;
}

// ---------------------------------------------------------------------------
// Página Loja (v0.18): aba própria no rodapé reunindo TODOS os
// cadastros de venda/construção de instrumentos e de onde aprender,
// de todos os instrumentos — produto em card com foto, nome, valor
// e contexto (instrumento + loja/artesão ou professor), toque
// abrindo a mini loja/mini perfil existente. Exemplos marcados.
// ---------------------------------------------------------------------------

// Referência estável de um produto dentro da loja: slug cadastrado
// ou, sem slug, a posição na lista de produtos.
function referenciaProduto(produto, indice) {
  return produto?.slug != null ? String(produto.slug) : String(indice ?? 0);
}

function hrefProduto(instrumento, tipo, item, produto, indice) {
  const base = `#/produto/${encodeURIComponent(instrumento.slug)}/${tipo}/${encodeURIComponent(item.slug)}`;
  return produto ? `${base}/${encodeURIComponent(referenciaProduto(produto, indice))}` : base;
}

function cartaoProdutoLoja({ tipo, instrumento, item, produto, indiceProduto }) {
  const nome = produto?.nome || item.nome;
  const valor = produto?.preco || produto?.valor || item.preco || item.valor || "";
  const foto = produto?.imagem || item.imagem || instrumento.imagem || null;
  const lugar = [item.cidade, item.uf].filter(Boolean).join(" / ");
  // v0.19: tocar no produto/serviço abre a página de detalhes dele.
  const href = hrefProduto(instrumento, tipo, item, produto, indiceProduto);
  const contexto = tipo === "aprender"
    ? `Aprender ${instrumento.nome} · ${item.nome}`
    : `${instrumento.nome} · ${item.nome}`;
  const busca = `${nome} ${contexto} ${produto?.descricao || item.descricao || ""} ${lugar}`
    .toLowerCase();
  return `<li>
    <a class="produto-card" data-loja-card data-loja-tipo="${tipo}"
       data-loja-busca="${esc(busca)}" href="${href}">
      <span class="produto-foto">
        ${foto
          ? `<img data-midia="${esc(foto)}" alt="" loading="lazy"><span data-midia-aviso hidden></span>`
          : iconeInstrumento(instrumento.slug, instrumento.nome)}
      </span>
      <span class="produto-texto">
        <strong>${esc(nome)}${item.exemplo || produto?.exemplo ? ` <span class="selo-exemplo">Exemplo</span>` : ""}</strong>
        <span class="meta">${esc(contexto)}${lugar ? ` · ${esc(lugar)}` : ""}</span>
        ${produto?.descricao || item.descricao ? `<span class="meta produto-descricao">${esc(produto?.descricao || item.descricao)}</span>` : ""}
        ${valor ? `<span class="produto-valor">${esc(valor)}</span>` : ""}
      </span>
    </a>
  </li>`;
}

export function renderPaginaLoja(catalogo) {
  const cartoes = [];
  for (const instrumento of instrumentosVisiveis(catalogo)) {
    for (const item of lojasDoInstrumento(instrumento, catalogo)) {
      const produtos = lista(item.produtos);
      if (produtos.length) {
        produtos.forEach((produto, indiceProduto) => {
          cartoes.push(cartaoProdutoLoja({ tipo: "comprar", instrumento, item, produto, indiceProduto }));
        });
      } else {
        cartoes.push(cartaoProdutoLoja({ tipo: "comprar", instrumento, item, produto: null }));
      }
    }
    for (const item of profissionaisDoInstrumento(instrumento)) {
      cartoes.push(cartaoProdutoLoja({ tipo: "aprender", instrumento, item, produto: null }));
    }
  }
  return `
    <article class="loja-pagina" data-loja-pagina>
      <h2 class="titulo-tela">Loja</h2>
      <p class="meta">Quem vende e constrói instrumentos — e onde aprender a tocar.</p>
      <label class="loja-busca" data-busca-caixa hidden>
        <span class="meta">Buscar instrumento, loja ou professor</span>
        <input type="search" data-loja-campo-busca placeholder="Ex.: berimbau, pandeiro…">
      </label>
      <div class="loja-filtros" role="group" aria-label="Filtrar a loja">
        <button type="button" class="ativo" data-loja-filtro="todos" aria-pressed="true">Tudo</button>
        <button type="button" data-loja-filtro="produtos" aria-pressed="false">Produtos</button>
        <button type="button" data-loja-filtro="servicos" aria-pressed="false">Serviços</button>
      </div>
      ${secaoLojasReais(catalogo)}
      ${
        cartoes.length
          ? `<ul class="loja-grade" data-loja-grade>${cartoes.join("")}</ul>
             <p class="aviso estado-vazio" data-loja-vazio hidden>Nada encontrado com esse filtro.</p>`
          : `<p class="aviso estado-vazio">Em breve: lojas, artesãos e professores cadastrados.</p>`
      }
    </article>`;
}

// Busca + filtro da Loja, só no aparelho (esconde/mostra cards).
export function ligarPaginaLoja(raiz) {
  const pagina = raiz?.querySelector?.("[data-loja-pagina]");
  if (!pagina) return;
  const campo = pagina.querySelector("[data-loja-campo-busca]");
  const vazio = pagina.querySelector("[data-loja-vazio]");
  let filtro = "todos";
  // v0.45: o filtro é Produtos ou Serviços (não Comprar/Aprender).
  const tipoDoFiltro = { produtos: "comprar", servicos: "aprender" };
  const aplicar = () => {
    const termo = String(campo?.value || "").trim().toLowerCase();
    let visiveis = 0;
    for (const cartao of pagina.querySelectorAll("[data-loja-card]")) {
      const mostra =
        (filtro === "todos" || cartao.dataset.lojaTipo === tipoDoFiltro[filtro]) &&
        (!termo || (cartao.dataset.lojaBusca || "").includes(termo));
      cartao.closest("li").hidden = !mostra;
      if (mostra) visiveis += 1;
    }
    // Lojas reais são produtos: somem no filtro Serviços.
    const secaoReais = pagina.querySelector("[data-lojas-reais-secao]");
    if (secaoReais) secaoReais.hidden = filtro === "servicos";
    if (vazio) vazio.hidden = visiveis > 0;
  };
  campo?.addEventListener("input", aplicar);
  for (const botao of pagina.querySelectorAll("[data-loja-filtro]")) {
    botao.addEventListener("click", () => {
      filtro = botao.dataset.lojaFiltro;
      for (const outro of pagina.querySelectorAll("[data-loja-filtro]")) {
        const ativo = outro === botao;
        outro.classList.toggle("ativo", ativo);
        outro.setAttribute("aria-pressed", String(ativo));
      }
      aplicar();
    });
  }
}


// Mini site da loja/profissional (v0.36): capa, sobre, produtos ou
// serviços, contato e link — só com dados do catálogo. Loja real
// cadastrada a partir de dados públicos não é parceria confirmada:
// o texto diz isso, sem selo Exemplo.
function cabecalhoMiniSite(item, subtitulo) {
  const lugar = [item.cidade, item.uf].filter(Boolean).join(" / ");
  return `
      <div class="ritmo-capa hero instrumento-hero mini-site-capa" data-mini-site>
        ${
          item.imagem
            ? `<img data-midia="${esc(item.imagem)}" alt=""><span data-midia-aviso hidden></span>`
            : capaGrafica(item, "ritmo-capa-grafica capa-grafica")
        }
        <div class="ritmo-capa-texto">
          <h2>${esc(item.nome)}</h2>
          <p class="hero-descricao">${item.exemplo ? `<span class="selo-exemplo">Exemplo</span> ` : ""}${esc(subtitulo)}${lugar ? ` · ${esc(lugar)}` : ""}</p>
        </div>
      </div>
      ${item.descricao ? `<h3 class="secao-titulo">Sobre</h3><p>${esc(item.descricao)}</p>` : ""}
      ${item.detalhes ? `<p>${esc(item.detalhes)}</p>` : ""}
      ${item.real ? `<p class="meta">Loja real, cadastrada a partir de dados públicos. Preços e disponibilidade: confira na loja.</p>` : ""}`;
}

function galeriaMiniSite(item) {
  const fotos = lista(item.galeria);
  if (!fotos.length) return "";
  return `<h3 class="secao-titulo">Fotos da loja</h3>
             <ul class="loja-grade galeria-loja" data-galeria-loja>${fotos
               .map((foto) => `<li><span class="produto-card galeria-foto">
                   <span class="produto-foto"><img data-midia="${esc(foto)}" alt="" loading="lazy"><span data-midia-aviso hidden></span></span>
                 </span></li>`)
               .join("")}</ul>
             <p class="meta ficha-credito">Fotos do site da loja.</p>`;
}

function rodapeMiniSite(item, rotuloLink) {
  return `
      ${item.contato ? `<p class="meta">Contato: ${esc(item.contato)}</p>` : ""}
      ${item.url ? `<p><a class="botao-principal" href="${esc(item.url)}" target="_blank" rel="noopener noreferrer">${rotuloLink}</a></p>` : ""}`;
}

function cartoesProdutos(item, instrumento) {
  const produtos = lista(item.produtos);
  if (!produtos.length) return "";
  return `<h3 class="secao-titulo">Produtos</h3>
             <ul class="loja-grade">${produtos
               .map((produto, indiceProduto) => {
                 const foto = produto.imagem || item.imagem || instrumento?.imagem || null;
                 const valor = produto.preco || produto.valor || "";
                 const href = instrumento
                   ? hrefProduto(instrumento, "comprar", item, produto, indiceProduto)
                   : (produto.url || item.url || "#/loja");
                 const externo = !instrumento && (produto.url || item.url);
                 return `<li><a class="produto-card" data-produto-card href="${esc(href)}"${externo ? ' target="_blank" rel="noopener noreferrer"' : ""}>
                   <span class="produto-foto">${foto
                     ? `<img data-midia="${esc(foto)}" alt="" loading="lazy"><span data-midia-aviso hidden></span>`
                     : ""}</span>
                   <span class="produto-texto">
                     <strong>${esc(produto.nome)}${item.exemplo || produto.exemplo ? ` <span class="selo-exemplo">Exemplo</span>` : ""}</strong>
                     <span class="meta">${esc(item.nome)}</span>
                     ${produto.descricao ? `<span class="meta produto-descricao">${esc(produto.descricao)}</span>` : ""}
                     ${valor ? `<span class="produto-valor">${esc(valor)}</span>` : ""}
                   </span>
                 </a></li>`;
               })
               .join("")}</ul>`;
}

function secaoLojasReais(catalogo) {
  const lojas = lista(catalogo?.lojas);
  if (!lojas.length) return "";
  const cartoes = lojas.map((loja) => {
    const lugar = [loja.cidade, loja.uf].filter(Boolean).join(" / ");
    return `<li><a class="produto-card" data-loja-real href="#/loja-real/${encodeURIComponent(loja.slug)}">
      <span class="produto-foto">${loja.imagem
        ? `<img data-midia="${esc(loja.imagem)}" alt="" loading="lazy"><span data-midia-aviso hidden></span>`
        : capaGrafica(loja, "ritmo-capa-grafica capa-grafica")}</span>
      <span class="produto-texto">
        <strong>${esc(loja.nome)}</strong>
        <span class="meta">Loja${lugar ? ` · ${esc(lugar)}` : ""}</span>
        ${loja.descricao ? `<span class="meta produto-descricao">${esc(loja.descricao)}</span>` : ""}
      </span>
    </a></li>`;
  }).join("");
  return `<section data-lojas-reais-secao><h3 class="secao-titulo">Lojas</h3><ul class="loja-grade" data-lojas-reais>${cartoes}</ul></section>`;
}

// Mini site da loja real, sem instrumento de origem (ex.: loja que
// só tem perfil em rede social, sem produto por instrumento).
export function renderLojaReal(catalogo, slug) {
  const item = lista(catalogo?.lojas).find((loja) => loja.slug === slug);
  if (!item) return `<p class="aviso">Loja não encontrada.</p>`;
  return `
    <article class="mini-loja mini-site">
      <p><a class="voltar" href="#/loja">‹ Loja</a></p>
      ${cabecalhoMiniSite(item, "Loja de instrumentos")}
      ${cartoesProdutos(item, null)}
      ${galeriaMiniSite(item)}
      ${rodapeMiniSite(item, "Abrir loja")}
    </article>`;
}

// Mini perfil do profissional/local que ensina o instrumento.
export function renderProfissional(catalogo, slugInstrumento, slug) {
  const instrumento = instrumentoVisivel(catalogo, slugInstrumento)
    ? porSlug(catalogo?.instrumentos).get(slugInstrumento) : null;
  const item = instrumento
    ? profissionaisDoInstrumento(instrumento).find((p) => p.slug === slug)
    : null;
  if (!instrumento || !item) return `<p class="aviso">Profissional não encontrado.</p>`;
  return `
    <article class="mini-perfil mini-site">
      <p><a class="voltar" href="#/instrumento/${encodeURIComponent(instrumento.slug)}">‹ ${esc(instrumento.nome)}</a></p>
      ${cabecalhoMiniSite(item, `Ensina ${instrumento.nome}`)}
      ${rodapeMiniSite(item, "Abrir página")}
    </article>`;
}

// Mini loja interna de quem vende ou fabrica o instrumento.
export function renderLoja(catalogo, slugInstrumento, slug) {
  const instrumento = instrumentoVisivel(catalogo, slugInstrumento)
    ? porSlug(catalogo?.instrumentos).get(slugInstrumento) : null;
  const item = instrumento
    ? lojasDoInstrumento(instrumento, catalogo).find((l) => l.slug === slug)
    : null;
  if (!instrumento || !item) return `<p class="aviso">Loja não encontrada.</p>`;
  return `
    <article class="mini-loja mini-site">
      <p><a class="voltar" href="#/instrumento/${encodeURIComponent(instrumento.slug)}">‹ ${esc(instrumento.nome)}</a></p>
      ${cabecalhoMiniSite(item, `Vende ou fabrica ${instrumento.nome}`)}
      ${cartoesProdutos(item, instrumento)}
      ${galeriaMiniSite(item)}
      ${rodapeMiniSite(item, "Abrir loja")}
    </article>`;
}

// ---------------------------------------------------------------------------
// Detalhe do produto/serviço (v0.19): página padrão ao tocar num
// card da Loja — galeria de fotos, nome, valor, descrição, dados
// (instrumento, loja/artesão ou professor, lugar) e ações para a
// mini loja/perfil e para o instrumento. Só dados do catálogo:
// exemplo continua marcado, sem contato/preço inventados.
// ---------------------------------------------------------------------------

function fotosDoProduto(produto, item, instrumento) {
  const brutas = [
    ...lista(produto?.imagens), ...lista(produto?.fotos),
    produto?.imagem,
    ...lista(item?.imagens), ...lista(item?.fotos),
    item?.imagem, instrumento?.imagem,
  ];
  const fotos = [];
  for (const bruta of brutas) {
    const caminho = typeof bruta === "string" ? bruta : bruta?.imagem || bruta?.src;
    if (caminho && !fotos.includes(caminho)) fotos.push(caminho);
  }
  return fotos;
}

export function renderProdutoDetalhe(catalogo, slugInstrumento, tipo, slugItem, referencia) {
  const instrumento = instrumentoVisivel(catalogo, slugInstrumento)
    ? porSlug(catalogo?.instrumentos).get(slugInstrumento) : null;
  const aprender = tipo === "aprender";
  const item = instrumento
    ? (aprender ? profissionaisDoInstrumento(instrumento) : lojasDoInstrumento(instrumento, catalogo))
        .find((i) => i.slug === slugItem)
    : null;
  if (!instrumento || !item) return `<p class="aviso">Produto não encontrado.</p>`;
  const produtos = aprender ? [] : lista(item.produtos);
  const produto = referencia == null
    ? null
    : produtos.find((prod, i) => referenciaProduto(prod, i) === String(referencia)) || null;
  if (referencia != null && !produto) return `<p class="aviso">Produto não encontrado.</p>`;

  const nome = produto?.nome || item.nome;
  const valor = produto?.preco || produto?.valor || item.preco || item.valor || "";
  const descricao = produto?.descricao || item.descricao || "";
  const detalhes = produto?.detalhes || item.detalhes || "";
  const exemplo = Boolean(item.exemplo || produto?.exemplo);
  const lugar = [item.cidade, item.uf].filter(Boolean).join(" / ");
  const fotos = fotosDoProduto(produto, item, instrumento);
  const rotuloTipo = aprender ? "Serviço · Aprender" : "Produto · Comprar";
  const hrefItem = aprender
    ? `#/profissional/${encodeURIComponent(instrumento.slug)}/${encodeURIComponent(item.slug)}`
    : `#/loja/${encodeURIComponent(instrumento.slug)}/${encodeURIComponent(item.slug)}`;

  const galeria = fotos.length
    ? `<div class="produto-galeria" data-produto-galeria aria-label="Fotos de ${esc(nome)}">${fotos
        .map((foto, i) => `<figure class="produto-galeria-foto">
            <img data-midia="${esc(foto)}" alt="${esc(nome)} — foto ${i + 1} de ${fotos.length}" ${i ? 'loading="lazy"' : ""}>
            <span data-midia-aviso hidden></span>
          </figure>`)
        .join("")}</div>
       ${fotos.length > 1 ? `<p class="meta produto-galeria-contador">${fotos.length} fotos — deslize para ver</p>` : ""}`
    : `<div class="produto-galeria produto-galeria-vazia" data-produto-galeria>${iconeInstrumento(instrumento.slug, instrumento.nome)}</div>`;

  const dados = [
    ["Tipo", rotuloTipo],
    ["Instrumento", instrumento.nome],
    [aprender ? "Professor / local" : "Loja / artesão", item.nome],
    ...(lugar ? [["Lugar", lugar]] : []),
    ...(exemplo ? [["Cadastro", "Exemplo — só para visualização"]] : []),
  ];

  return `
    <article class="produto-detalhe" data-produto-detalhe>
      <p><a class="voltar" href="#/loja">‹ Loja</a></p>
      ${galeria}
      <p class="meta produto-tipo">${esc(rotuloTipo)}${exemplo ? ` <span class="selo-exemplo">Exemplo</span>` : ""}</p>
      <h2 class="titulo-tela">${esc(nome)}</h2>
      ${valor ? `<p class="produto-valor produto-valor-grande" data-produto-valor>${esc(valor)}</p>` : ""}
      ${descricao ? `<p class="produto-descricao-completa">${esc(descricao)}</p>` : ""}
      ${detalhes ? `<p>${esc(detalhes)}</p>` : ""}
      <h3 class="secao-titulo">Dados</h3>
      <dl class="produto-dados">${dados
        .map(([rotulo, valorDado]) => `<div><dt>${esc(rotulo)}</dt><dd>${esc(valorDado)}</dd></div>`)
        .join("")}</dl>
      ${item.contato ? `<p class="meta">Contato: ${esc(item.contato)}</p>` : ""}
      <p class="produto-acoes">
        <a class="botao-principal" href="${hrefItem}">${aprender ? "Ver perfil" : "Ver loja"}</a>
        <a class="botao-secundario" href="#/instrumento/${encodeURIComponent(instrumento.slug)}">Ver ${esc(instrumento.nome)}</a>
        ${item.url ? `<a class="botao-secundario" href="${esc(item.url)}" target="_blank" rel="noopener noreferrer">${aprender ? "Abrir página" : "Abrir loja"}</a>` : ""}
      </p>
    </article>`;
}
