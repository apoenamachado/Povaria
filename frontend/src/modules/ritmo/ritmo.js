// Página do ritmo (tela do loop): barra com o nome do ritmo e o
// ícone de detalhes, direto no mixer — sem card de nome/descrição.
// A descrição completa, como um mini site (história, locais,
// aprender, mestres, grupos), fica na página de detalhes do ritmo.

import { capaGrafica, icone, iconeInstrumento } from "../../shared/icones.js";
import {
  esc,
  lista,
  loopDaVariacao,
  porSlug,
  slugDe,
  variacoesDoRitmo,
} from "../../shared/util.js";
import { avisar } from "../../shared/avisos.js";
import {
  exportarRitmoZip,
  exportarVariacaoZip,
  modoDesenvolvedorAtivo,
} from "../desenvolvedor/desenvolvedor.js";
import { fichasDoRitmo, renderListaFichas } from "../fichas/fichas.js";
import { renderPlayer, stemsDoLoop } from "../player/player.js";
import { baixarArquivo } from "../videos/videos.js";

function loopsDoRitmo(catalogo, ritmo) {
  return lista(catalogo?.loops)
    .filter((loop) => slugDe(loop.ritmo) === ritmo.slug)
    .sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0));
}

function instrumentosDoRitmo(catalogo, loops) {
  const instrumentos = porSlug(catalogo?.instrumentos);
  const slugs = new Set();
  for (const loop of loops) {
    for (const stem of stemsDoLoop(catalogo, loop)) {
      const s = slugDe(stem.instrumento);
      if (s) slugs.add(s);
    }
  }
  return [...slugs].map((s) => instrumentos.get(s)).filter(Boolean);
}

// Tópico "Aprender" do detalhe do ritmo: pessoas ou locais onde
// aprender o ritmo (ritmo.aprender no catálogo), no mesmo padrão dos
// painéis do instrumento — exemplos marcados com selo.
function renderAprenderRitmo(ritmo) {
  const itens = lista(ritmo.aprender);
  if (!itens.length) {
    return `<p class="aviso estado-vazio">Em breve: pessoas e locais onde aprender.</p>`;
  }
  const linhas = itens
    .map((item) => {
      const lugar = [item.cidade, item.uf].filter(Boolean).join(" / ");
      return `<li><div class="linha-instrumento">
        <span class="linha-texto">
          <strong>${esc(item.nome)}${item.exemplo ? ` <span class="selo-exemplo">Exemplo</span>` : ""}</strong>
          ${item.descricao ? `<span class="meta">${esc(item.descricao)}</span>` : ""}
          ${lugar ? `<span class="meta">${esc(lugar)}</span>` : ""}
        </span>
      </div></li>`;
    })
    .join("");
  return `<ul class="lista-instrumentos">${linhas}</ul>`;
}


// Slide da página inteira (v0.19; fluidez refeita na v0.20 a pedido
// dele — "funciona, mas não de forma fluída"): abaixo do nome do
// ritmo, toda a área (nome da variação, loop/mixer, instrumentos)
// desliza como página ao trocar de variação — gesto horizontal na
// página inteira ou setas laterais. Pontos indicam a posição. O
// gesto ignora controles (sliders, botões, links, campos), para não
// brigar com o mixer nem com a rolagem vertical. Trocar de variação
// navega para #/ritmo/<ritmo>/<variação>, que para o loop atual
// (v0.11) e monta o mixer da variação escolhida, entrando
// deslizando do lado certo.
// Fluidez (v0.20): acompanhamento 1:1 com o dedo (sem amortecer),
// trava de direção cedo (8 px), transform via requestAnimationFrame
// (só transform, sem opacidade nem layout durante o arrasto),
// touch-action: pan-y no CSS para o navegador entregar o gesto
// horizontal em vez de disputá-lo com a rolagem, uma família de
// eventos por gesto (toque OU ponteiro — antes os dois escutavam e
// cada movimento era tratado duas vezes), flick curto também troca
// (velocidade), resistência elástica nas pontas e saída/entrada
// deslizando a largura da página.
const CHAVE_DIRECAO_SLIDE = "povaria:slide-variacao";

// Abertura da página deslizante: seção, setas, janela, conteúdo e
// cabeçalho da variação. O player e os instrumentos entram em
// seguida e fecharPaginaVariacao() fecha as divs/section. Sem texto
// de descrição abaixo do nome da variação (v0.20, pedido dele): o
// texto completo continua no detalhe do ritmo, nos cards que abrem.
function renderAberturaPaginaVariacao(ritmo, variacoes, atual) {
  const indice = Math.max(0, variacoes.findIndex((v) => v.slug === atual?.slug));
  const varias = variacoes.length > 1;
  const setas = varias ? `
      <button type="button" class="ritmo-seta ritmo-seta-anterior" data-variacao-anterior
        aria-label="Variação anterior" ${indice === 0 ? "disabled" : ""}>‹</button>
      <button type="button" class="ritmo-seta ritmo-seta-proxima" data-variacao-proxima
        aria-label="Próxima variação" ${indice === variacoes.length - 1 ? "disabled" : ""}>›</button>` : "";
  const pontos = varias ? `
        <nav class="ritmo-pontos" aria-label="Posição entre as variações">${variacoes.map((v, i) => `
          <button type="button" class="ritmo-ponto${i === indice ? " ativo" : ""}"
            data-variacao-ponto="${esc(v.slug)}" data-variacao-indice="${i}"
            aria-label="Ir para ${esc(v.nome)}" ${i === indice ? 'aria-current="true"' : ""}></button>`).join("")}
        </nav>` : "";
  return `
    <section class="ritmo-pagina" data-ritmo-pagina data-variacoes
      data-ritmo="${esc(ritmo.slug)}" data-variacao-atual="${esc(atual?.slug || "")}"
      data-variacoes-lista="${esc(variacoes.map((v) => v.slug).join(","))}"
      data-variacao-indice="${indice}"
      aria-label="Variação ${esc(atual?.nome || "")} de ${esc(ritmo.nome)}${varias ? ": deslize para o lado ou use as setas para trocar de toque" : ""}">
      ${setas}
      <div class="ritmo-pagina-janela">
        <div class="ritmo-pagina-conteudo" data-ritmo-pagina-conteudo>
          ${atual ? `<div class="variacao-cabeca">
            <h3 class="variacao-nome" data-variacao-nome>${esc(atual.nome)}${atual.exemplo ? ` <span class="selo-exemplo">Exemplo</span>` : ""}</h3>
            ${pontos}
          </div>` : ""}`;
  // (v0.45) o indicador de variações fica ABAIXO do nome da
  // variação (CSS .variacao-cabeca em coluna), sem quebrar o título.
}

function fecharPaginaVariacao() {
  return `</div></div></section>`;
}

export function ligarRitmo(raiz, catalogo = null) {
  ligarMenuDesenvolvedorRitmo(raiz, catalogo);
  const pagina = raiz?.querySelector?.("[data-ritmo-pagina]");
  if (!pagina) return;
  const conteudo = pagina.querySelector("[data-ritmo-pagina-conteudo]");
  const slugs = String(pagina.dataset.variacoesLista || "").split(",").filter(Boolean);
  const indiceAtual = Number(pagina.dataset.variacaoIndice || 0);
  if (!conteudo || slugs.length < 2) return;

  const larguraPagina = () =>
    pagina.clientWidth || conteudo.clientWidth || window.innerWidth || 360;

  // Entrada deslizando do lado de onde a página veio; ao terminar,
  // solta a classe (e o will-change) para não pesar a tela parada.
  try {
    const direcao = sessionStorage.getItem(CHAVE_DIRECAO_SLIDE);
    if (direcao === "proxima" || direcao === "anterior") {
      sessionStorage.removeItem(CHAVE_DIRECAO_SLIDE);
      conteudo.dataset.slideEntrada = direcao;
      const classe = direcao === "proxima" ? "entrando-da-direita" : "entrando-da-esquerda";
      conteudo.classList.add(classe);
      conteudo.addEventListener("animationend", () => conteudo.classList.remove(classe), { once: true });
      setTimeout(() => conteudo.classList.remove(classe), 400);
    }
  } catch { /* sem sessionStorage, entra sem animação */ }

  let navegando = false;
  // Saída deslizando a largura da página, na velocidade do gesto
  // (flick rápido sai rápido; seta/ponto sai em tempo padrão) e só
  // então navega — a página nova entra do lado oposto.
  const irPara = (indice, velocidade = 0) => {
    // Gravando áudio/vídeo, mudança de tela/variação fica bloqueada
    // (v0.50): seta, ponto e gesto esperam terminar/cancelar.
    if (globalThis.__POVARIA_BLOQUEIO_GRAVACAO__?.ativo) {
      voltarAoLugar();
      return;
    }
    if (navegando || indice < 0 || indice >= slugs.length || indice === indiceAtual) {
      voltarAoLugar();
      return;
    }
    navegando = true;
    const direcao = indice > indiceAtual ? "proxima" : "anterior";
    pagina.dataset.slideDirecao = direcao;
    try { sessionStorage.setItem(CHAVE_DIRECAO_SLIDE, direcao); } catch { /* idem */ }
    const largura = larguraPagina();
    const deslocamentoAtual = Math.abs(arrastoAtual);
    const restante = Math.max(0, largura - deslocamentoAtual);
    const duracao = velocidade > 0.05
      ? Math.round(Math.min(260, Math.max(120, restante / velocidade)))
      : 220;
    conteudo.classList.remove("arrastando-pagina", "voltando-pagina");
    conteudo.classList.add(direcao === "proxima" ? "saindo-para-esquerda" : "saindo-para-direita");
    conteudo.style.transition = `transform ${duracao}ms cubic-bezier(.32,.72,.35,1)`;
    conteudo.style.transform =
      `translate3d(${direcao === "proxima" ? -largura : largura}px,0,0)`;
    const destino = `#/ritmo/${encodeURIComponent(pagina.dataset.ritmo)}/${encodeURIComponent(slugs[indice])}`;
    setTimeout(() => { location.hash = destino; }, duracao);
  };

  // Volta ao lugar com animação curta e suave (arrasto que não
  // passou do limiar nem teve velocidade de flick).
  let arrastoAtual = 0;
  function voltarAoLugar() {
    if (!arrastoAtual && !conteudo.style.transform) return;
    arrastoAtual = 0;
    conteudo.classList.remove("arrastando-pagina");
    conteudo.classList.add("voltando-pagina");
    conteudo.style.transition = "";
    conteudo.style.transform = "";
    setTimeout(() => conteudo.classList.remove("voltando-pagina"), 260);
  }

  pagina.querySelector("[data-variacao-anterior]")?.addEventListener("click", () => irPara(indiceAtual - 1));
  pagina.querySelector("[data-variacao-proxima]")?.addEventListener("click", () => irPara(indiceAtual + 1));
  for (const ponto of pagina.querySelectorAll("[data-variacao-ponto]")) {
    ponto.addEventListener("click", () => irPara(Number(ponto.dataset.variacaoIndice)));
  }
  // Arrastar imagem não pode virar arrasto nativo do navegador.
  pagina.addEventListener("dragstart", (evento) => evento.preventDefault());

  // Gesto horizontal na página inteira: acompanha o dedo 1:1 e, ao
  // soltar, troca se passou do limiar ou se foi um flick (velocidade
  // alta mesmo com deslocamento curto); senão, volta ao lugar.
  // Controles do mixer (slider, botões, links, campos) ficam fora.
  let inicio = null; // {x, y, familia, horizontal, amostras:[{x,t}]}
  let quadroPendente = 0;
  const pontoDoEvento = (evento) => {
    const toque = evento.touches?.[0] || evento.changedTouches?.[0];
    const x = toque?.clientX ?? evento.clientX;
    const y = toque?.clientY ?? evento.clientY;
    return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
  };
  const agora = () =>
    (typeof performance !== "undefined" && performance.now ? performance.now() : Date.now());
  // Resistência elástica nas pontas: na primeira variação arrastar
  // para a direita (e na última, para a esquerda) move só um terço.
  const comResistencia = (dx) => {
    const naPonta =
      (indiceAtual === 0 && dx > 0) || (indiceAtual === slugs.length - 1 && dx < 0);
    return naPonta ? dx * 0.35 : dx;
  };
  const aplicarArrasto = () => {
    quadroPendente = 0;
    if (!inicio?.horizontal) return;
    conteudo.style.transform = `translate3d(${Math.round(arrastoAtual)}px,0,0)`;
    pagina.dataset.slideArrasto = String(Math.round(arrastoAtual));
  };
  const agendarArrasto = () => {
    if (quadroPendente) return;
    if (typeof requestAnimationFrame === "function") {
      quadroPendente = requestAnimationFrame(aplicarArrasto);
    } else {
      aplicarArrasto();
    }
  };
  const comecar = (familia) => (evento) => {
    // Uma família por gesto: o Android dispara ponteiro E toque para
    // o mesmo dedo; quem começou manda, a outra é ignorada.
    if (navegando || inicio) return;
    if (globalThis.__POVARIA_BLOQUEIO_GRAVACAO__?.ativo) return;
    if (evento.isPrimary === false) return;
    if (evento.target?.closest?.("input, button, a, select, textarea, [data-video-menu], .video-popup")) return;
    const ponto = pontoDoEvento(evento);
    if (ponto) {
      inicio = { ...ponto, familia, horizontal: false, amostras: [{ x: ponto.x, t: agora() }] };
    }
  };
  const mover = (familia) => (evento) => {
    if (!inicio || inicio.familia !== familia || navegando) return;
    const ponto = pontoDoEvento(evento);
    if (!ponto) return;
    const dx = ponto.x - inicio.x;
    const dy = ponto.y - inicio.y;
    if (!inicio.horizontal) {
      // Trava de direção cedo: 8 px já decidem, sem o dedo andar
      // "no vazio" antes de a página começar a acompanhar.
      if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { inicio = null; return; }
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy)) return;
      inicio.horizontal = true;
      conteudo.classList.remove("voltando-pagina");
      conteudo.classList.add("arrastando-pagina");
      conteudo.style.transition = "none";
      try { pagina.setPointerCapture?.(evento.pointerId); } catch { /* sem captura, segue */ }
    }
    evento.preventDefault?.();
    const t = agora();
    inicio.amostras.push({ x: ponto.x, t });
    while (inicio.amostras.length > 2 && t - inicio.amostras[0].t > 120) {
      inicio.amostras.shift();
    }
    arrastoAtual = comResistencia(dx);
    agendarArrasto();
  };
  const terminar = (familia) => (evento) => {
    if (!inicio || inicio.familia !== familia) return;
    const ponto = pontoDoEvento(evento);
    const dxBruto = ponto ? ponto.x - inicio.x : 0;
    const foiHorizontal = inicio.horizontal;
    // Velocidade do flick: última janela de ~120 ms do gesto.
    let velocidade = 0;
    const amostras = inicio.amostras;
    if (amostras.length > 1) {
      const primeira = amostras[0];
      const ultima = amostras[amostras.length - 1];
      const dt = ultima.t - primeira.t;
      if (dt > 0) velocidade = (ultima.x - primeira.x) / dt; // px/ms
    }
    inicio = null;
    if (quadroPendente && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(quadroPendente);
      quadroPendente = 0;
    }
    delete pagina.dataset.slideArrasto;
    if (!foiHorizontal) { arrastoAtual = 0; return; }
    // O clique que o navegador dispara ao soltar não pode abrir
    // link/botão embaixo do dedo depois de um arrasto de verdade.
    if (Math.abs(dxBruto) >= 12) {
      const suprimir = (clique) => {
        clique.preventDefault();
        clique.stopPropagation();
      };
      pagina.addEventListener("click", suprimir, { capture: true, once: true });
      setTimeout(() => pagina.removeEventListener("click", suprimir, { capture: true }), 350);
    }
    const limiar = Math.min(72, Math.max(48, larguraPagina() * 0.18));
    const flick = Math.abs(velocidade) >= 0.35 && Math.abs(dxBruto) >= 24 &&
      Math.sign(velocidade) === Math.sign(dxBruto);
    if (Math.abs(dxBruto) >= limiar || flick) {
      conteudo.classList.remove("arrastando-pagina");
      irPara(indiceAtual + (dxBruto < 0 ? 1 : -1), Math.abs(velocidade));
    } else {
      voltarAoLugar();
    }
  };
  pagina.addEventListener("touchstart", comecar("toque"), { passive: true });
  pagina.addEventListener("touchmove", mover("toque"), { passive: false });
  pagina.addEventListener("touchend", terminar("toque"), { passive: true });
  pagina.addEventListener("touchcancel", terminar("toque"), { passive: true });
  pagina.addEventListener("pointerdown", comecar("ponteiro"));
  pagina.addEventListener("pointermove", mover("ponteiro"));
  pagina.addEventListener("pointerup", terminar("ponteiro"));
  pagina.addEventListener("pointercancel", terminar("ponteiro"));
}

// Menu do modo desenvolvedor na Tela de Ritmo (v0.26): ao lado
// do ícone de Detalhe do Ritmo, Exportar Ritmo e Exportar esta
// variação — zip importável nas Configurações. Sem o modo
// ativo, o menu nem é renderizado.
function renderMenuDesenvolvedorRitmo(ritmo, variacao) {
  if (!modoDesenvolvedorAtivo()) return "";
  return `
        <span class="menu-dev-caixa">
          <button type="button" class="botao-detalhes botao-menu-dev" data-menu-dev-botao
             aria-haspopup="menu" aria-expanded="false"
             aria-label="Menu do desenvolvedor" title="Desenvolvedor">${icone("menu")}</button>
          <span class="menu-dev" data-menu-dev role="menu" hidden>
            <button type="button" role="menuitem" data-exportar-ritmo
              data-ritmo="${esc(ritmo.slug)}">${icone("baixar", "menu-item-icone")}Exportar Ritmo</button>
            <button type="button" role="menuitem" data-exportar-variacao
              data-ritmo="${esc(ritmo.slug)}" data-variacao="${esc(variacao?.slug || "")}"
              ${variacao ? "" : "disabled"}>${icone("slide", "menu-item-icone")}Exportar esta variação</button>
          </span>
        </span>`;
}

function ligarMenuDesenvolvedorRitmo(raiz, catalogo) {
  const botao = raiz?.querySelector?.("[data-menu-dev-botao]");
  const menu = raiz?.querySelector?.("[data-menu-dev]");
  if (!botao || !menu) return;
  botao.addEventListener("click", (evento) => {
    evento.stopPropagation();
    const abrir = menu.hidden;
    menu.hidden = !abrir;
    botao.setAttribute("aria-expanded", String(abrir));
  });
  const exportar = async (gerar) => {
    menu.hidden = true;
    botao.setAttribute("aria-expanded", "false");
    try {
      const { blob, nome, avisos } = await gerar();
      await baixarArquivo(blob, nome);
      avisar(`Zip exportado: ${nome} (Downloads).`, "sucesso");
      for (const aviso of avisos || []) avisar(aviso, "info");
    } catch (erro) {
      avisar(`Não consegui exportar: ${erro?.message || erro}`, "erro");
    }
  };
  menu.querySelector("[data-exportar-ritmo]")?.addEventListener("click", (e) => {
    const ritmoSlug = e.currentTarget.dataset.ritmo;
    exportar(() => exportarRitmoZip(catalogo, ritmoSlug));
  });
  menu.querySelector("[data-exportar-variacao]")?.addEventListener("click", (e) => {
    const { ritmo: ritmoSlug, variacao: variacaoSlug } = e.currentTarget.dataset;
    exportar(() => exportarVariacaoZip(catalogo, ritmoSlug, variacaoSlug));
  });
}

// Cards de variações no DETALHE do ritmo (v0.18): tocar num card
// abre o card mostrando o texto completo da variação e o botão
// "Acessar o loop" — não navega direto.
export function renderCardsVariacoes(ritmo, variacoes) {
  if (!variacoes.length) return "";
  const itens = variacoes
    .map((variacao) => {
      const textoCompleto = [variacao.descricao, variacao.historia]
        .filter(Boolean)
        .map((texto) => `<p>${esc(texto)}</p>`)
        .join("");
      return `<li>
        <details class="variacao-card" data-variacao-card="${esc(variacao.slug)}">
          <summary class="variacao-card-resumo">
            <strong>${esc(variacao.nome)}${variacao.exemplo ? ` <span class="selo-exemplo">Exemplo</span>` : ""}</strong>
            <span class="linha-seta" aria-hidden="true">›</span>
          </summary>
          <div class="variacao-card-corpo">
            ${textoCompleto || `<p class="meta">Texto desta variação em breve.</p>`}
            <p><a class="botao-principal" data-variacao-acessar="${esc(variacao.slug)}"
               href="#/ritmo/${encodeURIComponent(ritmo.slug)}/${encodeURIComponent(variacao.slug)}">Acessar o loop</a></p>
          </div>
        </details>
      </li>`;
    })
    .join("");
  return `<h3 class="secao-titulo">Variações</h3>
      <ul class="lista-variacoes-cards" data-lista-variacoes>${itens}</ul>`;
}

export function renderRitmo(catalogo, slug, variacaoSlug = null) {
  const ritmo = porSlug(catalogo?.ritmos).get(slug);
  if (!ritmo) return `<p class="aviso">Ritmo não encontrado.</p>`;

  const variacoes = variacoesDoRitmo(catalogo, ritmo.slug);
  const variacao =
    variacoes.find((v) => v.slug === variacaoSlug) || variacoes[0] || null;
  const loop = loopDaVariacao(catalogo, variacao);
  const loops = loop ? [loop] : loopsDoRitmo(catalogo, ritmo);
  const listaInstrumentos = instrumentosDoRitmo(catalogo, loops);

  const capa = ritmo.imagem_capa || ritmo.imagem;
  // Hero (v0.47, pedido dele): foto, nome e descrição do ritmo
  // ocupando toda a largura, sem margem; o ícone do Detalhe do
  // Ritmo e o menu oculto do desenvolvedor moram dentro do Hero.
  // O voltar saiu daqui: fica na barra de topo, antes do nome da
  // tela (pintarTopo, em main.js).
  const descricaoHero = ritmo.descricao ||
    [ritmo.territorio, ritmo.matriz].filter(Boolean).join(" · ");
  return `
    <article class="ritmo">
      <div class="ritmo-capa hero ritmo-hero" data-ritmo-hero>
        ${capa
          ? `<img data-midia="${esc(capa)}" alt=""><span data-midia-aviso hidden></span>`
          : capaGrafica(ritmo, "ritmo-capa-grafica capa-grafica")}
        <div class="ritmo-hero-acoes">
          <a class="botao-detalhes" href="#/ritmo-detalhes/${encodeURIComponent(ritmo.slug)}"
             aria-label="Detalhes do ritmo ${esc(ritmo.nome)}" title="Detalhes do ritmo">${icone("info")}</a>
          ${renderMenuDesenvolvedorRitmo(ritmo, variacao)}
        </div>
        <div class="ritmo-capa-texto">
          <h2 class="ritmo-hero-nome">${esc(ritmo.nome)}</h2>
          ${descricaoHero ? `<p class="hero-descricao">${esc(descricaoHero)}</p>` : ""}
        </div>
      </div>
      ${renderAberturaPaginaVariacao(ritmo, variacoes, variacao)}
      ${loops.map((l) => renderPlayer(catalogo, l, variacao)).join("")}
      ${fecharPaginaVariacao()}
    </article>`;
}

// Detalhes do ritmo como mini site: descrição completa, história,
// locais, mestres, grupos, professores e instrumentos — só com o que
// existe no catálogo; onde falta dado, estado vazio honesto.
export function renderRitmoDetalhes(catalogo, slug) {
  const ritmo = porSlug(catalogo?.ritmos).get(slug);
  if (!ritmo) return `<p class="aviso">Ritmo não encontrado.</p>`;

  const loops = loopsDoRitmo(catalogo, ritmo);
  const listaInstrumentos = instrumentosDoRitmo(catalogo, loops);
  // Links para a Tela de Ritmo já com a variação padrão (v0.52):
  // sem isso, #/ritmo/<slug> e #/ritmo/<slug>/<variação> eram
  // duas entradas da mesma tela na pilha.
  const primeiraVariacao = variacoesDoRitmo(catalogo, ritmo.slug)[0];
  const hrefRitmo = primeiraVariacao
    ? `#/ritmo/${encodeURIComponent(ritmo.slug)}/${encodeURIComponent(primeiraVariacao.slug)}`
    : `#/ritmo/${encodeURIComponent(ritmo.slug)}`;
  const mestres = fichasDoRitmo(catalogo, "pessoas", ritmo);
  const grupos = fichasDoRitmo(catalogo, "grupos", ritmo);
  const professores = fichasDoRitmo(catalogo, "professores", ritmo);
  const locais = fichasDoRitmo(catalogo, "espacos", ritmo);

  const vazio = (texto) => `<p class="aviso estado-vazio">${texto}</p>`;

  return `
    <article class="ritmo ritmo-detalhes">
      <p><a class="voltar" href="${hrefRitmo}">‹ ${esc(ritmo.nome)}</a></p>
      <h3 class="secao-titulo">Sobre o ritmo</h3>
      ${ritmo.descricao_completa || ritmo.descricao ? `<p>${esc(ritmo.descricao_completa || ritmo.descricao)}</p>` : vazio("Descrição em breve.")}
      ${ritmo.historia ? `<h3 class="secao-titulo">História</h3><p>${esc(ritmo.historia)}</p>` : ""}
      ${
        ritmo.territorio || ritmo.patrimonio
          ? `<h3 class="secao-titulo">Território e patrimônio</h3>
             ${ritmo.territorio ? `<p>${esc(ritmo.territorio)}</p>` : ""}
             ${ritmo.patrimonio ? `<p class="meta">${esc(ritmo.patrimonio)}</p>` : ""}`
          : ""
      }
      ${renderCardsVariacoes(ritmo, variacoesDoRitmo(catalogo, ritmo.slug))}
      <h3 class="secao-titulo">Mestres e mestras</h3>
      ${mestres.length ? renderListaFichas("", "pessoas", mestres) : vazio("Em breve: mestres e mestras cadastrados.")}
      <h3 class="secao-titulo">Grupos</h3>
      ${grupos.length ? renderListaFichas("", "grupos", grupos) : vazio("Em breve: grupos cadastrados.")}
      <h3 class="secao-titulo">Locais</h3>
      ${locais.length ? renderListaFichas("", "espacos", locais) : vazio("Em breve: locais cadastrados.")}
      <h3 class="secao-titulo">Aprender</h3>
      ${renderAprenderRitmo(ritmo)}
      ${
        professores.length
          ? `<h3 class="secao-titulo">Professores</h3>${renderListaFichas("", "professores", professores)}`
          : ""
      }
      ${
        listaInstrumentos.length
          ? `<h3 class="secao-titulo">Instrumentos</h3>
             <ul class="chips-instrumentos">${listaInstrumentos
               .map(
                 (instrumento) => `
                 <li><a href="#/instrumento/${encodeURIComponent(instrumento.slug)}">
                   ${instrumento.imagem ? `<img data-midia="${esc(instrumento.imagem)}" alt="" loading="lazy"><span data-midia-aviso hidden></span>` : iconeInstrumento(instrumento.slug, instrumento.nome)}
                   <span>${esc(instrumento.nome)}</span>
                 </a></li>`,
               )
               .join("")}</ul>`
          : ""
      }
      ${ritmo.fonte ? `<p class="meta">Fonte das informações: <a href="${esc(ritmo.fonte_url || "#")}" target="_blank" rel="noopener noreferrer">${esc(ritmo.fonte)}</a></p>` : ""}
      <p class="acoes-ritmo">
        <a class="botao-principal" href="${hrefRitmo}">Tocar o loop</a>
      </p>
    </article>`;
}
