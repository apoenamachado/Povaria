// Home, catálogo de ritmos e lista de instrumentos — sempre a partir
// dos dados locais (o pacote guardado no aparelho).
//
// Home elaborada: busca, escolha de visualização (grid / slide
// estilo catálogo; Lista saiu da Home na v0.50, pedido dele, e
// continua só em Favoritos) e seção de favoritos. Visualização e
// favoritos persistem no aparelho (localStorage).

import { avisar } from "../../shared/avisos.js";
import { capaGrafica, icone, iconeInstrumento } from "../../shared/icones.js";
import { esc, instrumentosVisiveis, lista, slugDe, variacoesDoRitmo } from "../../shared/util.js";
import { ritmosApagados } from "../desenvolvedor/desenvolvedor.js";

const CHAVE_VISUALIZACAO = "povaria:visualizacao"; // Home
// Modo de visualização independente por tela (v0.45, pedido
// dele): Home e Favoritos guardam a escolha separada.
const CHAVE_VISUALIZACAO_FAVORITOS = "povaria:visualizacao-favoritos";
const CHAVES_VISUALIZACAO = {
  home: CHAVE_VISUALIZACAO,
  favoritos: CHAVE_VISUALIZACAO_FAVORITOS,
};
const CHAVE_VISUALIZACAO_PADRAO = "povaria:visualizacaoPadrao";
const CHAVE_FAVORITOS = "povaria:favoritos"; // antigo: slugs de ritmo
// Favoritar é da VARIAÇÃO (v0.26, pedido dele): entradas
// "ritmoSlug/variacaoSlug". Favoritos antigos de ritmo migram
// para a primeira variação do ritmo (documentado nas Versões).
const CHAVE_FAVORITOS_VARIACOES = "povaria:favoritos-variacoes";
export const VISUALIZACOES = ["lista", "grid", "slide"];
// Home sem Lista (v0.50, pedido dele): só Grid e Slide. Favoritos
// não foi citado e mantém os três modos.
export const VISUALIZACOES_HOME = ["grid", "slide"];

function lerLocal(chave) {
  try {
    return typeof localStorage !== "undefined" ? localStorage.getItem(chave) : null;
  } catch {
    return null;
  }
}
function gravarLocal(chave, valor) {
  try {
    if (typeof localStorage !== "undefined") localStorage.setItem(chave, valor);
  } catch {
    // Sem persistência (modo privado etc.) a escolha vale na sessão.
  }
}

export function visualizacaoPadrao() {
  const salva = lerLocal(CHAVE_VISUALIZACAO_PADRAO);
  // Padrão de fábrica (v0.25, pedido dele): Slide. Só vale sem
  // preferência salva — escolha já feita não é sobrescrita.
  // Lista salva como padrão migra para Slide (v0.50): o modo não
  // existe mais na Home e a preferência guardada é corrigida.
  if (salva === "lista") {
    gravarLocal(CHAVE_VISUALIZACAO_PADRAO, "slide");
    if (lerLocal(CHAVE_VISUALIZACAO) === "lista") {
      gravarLocal(CHAVE_VISUALIZACAO, "slide");
    }
    return "slide";
  }
  return VISUALIZACOES_HOME.includes(salva) ? salva : "slide";
}

// Definir o padrão (Configurações) também vale já para a Home: ela
// abre nesse modo. O botão de ícones na Home troca na hora e guarda
// a escolha dela sem apagar o padrão configurado. Favoritos tem
// escolha própria (v0.45) e não é mexido pelo padrão da Home.
export function definirVisualizacaoPadrao(modo) {
  if (!VISUALIZACOES_HOME.includes(modo)) return;
  gravarLocal(CHAVE_VISUALIZACAO_PADRAO, modo);
  gravarLocal(CHAVE_VISUALIZACAO, modo);
}

export function visualizacaoAtual(escopo = "home") {
  const chave = CHAVES_VISUALIZACAO[escopo] || CHAVE_VISUALIZACAO;
  const salva = lerLocal(chave);
  if (escopo === "favoritos") {
    return VISUALIZACOES.includes(salva) ? salva : "slide";
  }
  // Quem estava em Lista na Home migra para Slide sem quebrar
  // (v0.50) e a escolha guardada já sai corrigida.
  if (salva === "lista") {
    gravarLocal(chave, "slide");
    return "slide";
  }
  return VISUALIZACOES_HOME.includes(salva) ? salva : visualizacaoPadrao();
}

export function favoritosAtuais() {
  try {
    const dados = JSON.parse(lerLocal(CHAVE_FAVORITOS_VARIACOES) || "[]");
    return Array.isArray(dados)
      ? dados.filter((s) => typeof s === "string" && s.includes("/"))
      : [];
  } catch {
    return [];
  }
}

export function chaveFavoritoVariacao(ritmoSlug, variacaoSlug) {
  return `${ritmoSlug}/${variacaoSlug}`;
}

// Migração única (v0.26): favorito antigo de ritmo vira favorito
// da primeira variação dele; ritmo que não existe mais é
// descartado. A chave antiga é apagada para não migrar de novo.
export function migrarFavoritosAntigos(catalogo) {
  const bruto = lerLocal(CHAVE_FAVORITOS);
  if (bruto === null) return favoritosAtuais();
  let antigos = [];
  try {
    const dados = JSON.parse(bruto || "[]");
    antigos = Array.isArray(dados) ? dados.filter((x) => typeof x === "string") : [];
  } catch { antigos = []; }
  const migrados = [...favoritosAtuais()];
  for (const ritmoSlug of antigos) {
    const primeira = variacoesDoRitmo(catalogo, ritmoSlug)[0];
    if (!primeira) continue;
    const chave = chaveFavoritoVariacao(ritmoSlug, primeira.slug);
    if (!migrados.includes(chave)) migrados.push(chave);
  }
  gravarLocal(CHAVE_FAVORITOS_VARIACOES, JSON.stringify(migrados));
  try { localStorage.removeItem(CHAVE_FAVORITOS); } catch { /* segue */ }
  return migrados;
}

function ritmosOrdenados(catalogo) {
  return [...lista(catalogo?.ritmos)].sort(
    (a, b) => (a.ordem ?? 0) - (b.ordem ?? 0),
  );
}

// Coração da variação (v0.26): fica sobre o card (irmão do link,
// para não aninhar botão dentro de link).
function botaoFavoritoVariacao(ritmo, variacao, favoritos) {
  const chave = chaveFavoritoVariacao(ritmo.slug, variacao.slug);
  const ativo = favoritos.includes(chave);
  return `<button type="button" class="botao-favorito botao-favorito-variacao${ativo ? " ativo" : ""}"
    data-favoritar-variacao="${esc(chave)}" aria-pressed="${ativo}"
    aria-label="${ativo ? "Remover" : "Favoritar"} ${esc(variacao.nome)}, variação de ${esc(ritmo.nome)}"
    title="${ativo ? "Remover dos favoritos" : "Favoritar variação"}">${icone("coracao")}</button>`;
}

// Home e Ritmos com variações (v0.23, prévia aprovada): cada ritmo
// aparece como cabeçalho (ilustração pequena + nome + seta, toque
// abre o Detalhe do Ritmo) e, logo abaixo, os cards das variações
// dele — tocar numa variação cai direto na Tela de Ritmo com ela
// selecionada. A lista de variações muda com o modo de
// visualização: grid (card igual ao Slide, metade da largura —
// v0.46) ou slide na Home; lista (linhas simples) só em Favoritos
// (cards grandes deslizáveis, com pontos de posição).
// Imagem da variação (v0.24): cada variação pode ter imagem
// própria (campo opcional `imagem` nos dados); sem ela, cai para
// a ilustração do ritmo. Estrutura pronta para ele mandar uma
// imagem por variação — nenhuma arte nova inventada aqui.
function capaVariacao(ritmo, variacao, classe) {
  const capa = variacao?.imagem || ritmo.imagem_capa || ritmo.imagem;
  return capa
    ? `<span class="${classe}"><img data-midia="${esc(capa)}" alt="" loading="lazy"><span data-midia-aviso hidden></span></span>`
    : capaGrafica(ritmo, `${classe} capa-grafica`);
}

function cartaoVariacao(ritmo, variacao, visualizacao, favoritos = [], mostrarRitmo = false) {
  // Grid (v0.46, pedido dele): Home e Favoritos no mesmo
  // padrão — card igual ao do Slide (capa inteira + nome sobre
  // o degradê), metade da largura, sem descrição, só o nome
  // da variação. Slide mantém a descrição pequena.
  const selo = variacao.exemplo
    ? ` <span class="selo-exemplo">Exemplo</span>`
    : "";
  const descricaoSlide = visualizacao === "slide"
    ? variacao.descricao || ritmo.descricao || ""
    : "";
  const conteudo =
    visualizacao === "lista"
      ? `<span class="variacao-ponto" aria-hidden="true"></span>
         <span class="variacao-nome">${esc(variacao.nome)}${selo}${mostrarRitmo ? ` <span class="meta">${esc(ritmo.nome)}</span>` : ""}</span>
         <span class="linha-seta" aria-hidden="true">›</span>`
      : `${capaVariacao(ritmo, variacao, "variacao-capa")}
         <span class="variacao-hero-texto">
           <span class="variacao-nome">${esc(variacao.nome)}${selo}</span>
           ${descricaoSlide ? `<span class="variacao-descricao-slide">${esc(descricaoSlide)}</span>` : ""}
         </span>`;
  return `
      <li class="variacao-item" data-busca-variacao="${esc(
        `${variacao.nome} ${ritmo.nome} ${variacao.descricao || ""}`.toLowerCase(),
      )}">
        <a class="variacao-card" data-variacao-card
           data-ritmo="${esc(ritmo.slug)}" data-variacao="${esc(variacao.slug)}"
           href="#/ritmo/${encodeURIComponent(ritmo.slug)}/${encodeURIComponent(variacao.slug)}"
           aria-label="Tocar ${esc(variacao.nome)}, variação de ${esc(ritmo.nome)}">${conteudo}</a>
        ${botaoFavoritoVariacao(ritmo, variacao, favoritos)}
      </li>`;
}
function grupoRitmo(ritmo, favoritos, visualizacao, catalogo) {
  const variacoes = variacoesDoRitmo(catalogo, ritmo.slug);
  const meta = [ritmo.territorio, ritmo.matriz].filter(Boolean).map(esc).join(" · ");
  const pontos =
    visualizacao === "slide" && variacoes.length > 1
      ? `<div class="variacoes-pontos" role="group" aria-label="Variações de ${esc(ritmo.nome)}">
          ${variacoes
            .map(
              (variacao, indice) =>
                `<button type="button" data-variacao-ir="${indice}"
                   aria-label="Ver variação ${esc(variacao.nome)}"
                   class="${indice === 0 ? "ativo" : ""}"></button>`,
            )
            .join("")}
        </div>`
      : "";
  return `
    <section class="grupo-ritmo" data-grupo-ritmo="${esc(ritmo.slug)}" data-busca="${esc(
      // Busca também por variação/toque (v0.17): "Iúna" acha a
      // Capoeira, "Paulista" acha o Jongo.
      `${ritmo.nome} ${ritmo.descricao || ""} ${ritmo.territorio || ""} ${ritmo.matriz || ""} ${variacoes.map((v) => `${v.nome} ${v.descricao || ""}`).join(" ")}`.toLowerCase(),
    )}">
      <div class="grupo-ritmo-cabeca">
        <a class="grupo-ritmo-link" data-ritmo-detalhe="${esc(ritmo.slug)}"
           href="#/ritmo-detalhes/${encodeURIComponent(ritmo.slug)}"
           aria-label="Detalhe do Ritmo: ${esc(ritmo.nome)}">
          ${capaVariacao(ritmo, null, "grupo-ritmo-capa")}
          <span class="grupo-ritmo-texto">
            <strong>${esc(ritmo.nome)}</strong>
            ${meta ? `<span class="meta">${meta}</span>` : ""}
          </span>
          <span class="linha-seta" aria-hidden="true">›</span>
        </a>
      </div>
      <ul class="variacoes-home variacoes-${visualizacao}" data-variacoes-home
          data-modo="${visualizacao}" data-atual="0"
          aria-label="Variações de ${esc(ritmo.nome)}">${variacoes
            .map((variacao) => cartaoVariacao(ritmo, variacao, visualizacao, favoritos))
            .join("")}</ul>
      ${pontos}
    </section>`;
}

function listaRitmos(ritmos, visualizacao, favoritos, id = "", catalogo = null) {
  return `<div class="grupos-ritmos grupos-${visualizacao}"${id ? ` id="${id}"` : ""}>${ritmos
    .map((ritmo) => grupoRitmo(ritmo, favoritos, visualizacao, catalogo))
    .join("")}</div>`;
}

function seletorVisualizacao(visualizacao, escopo = "home") {
  const rotulos = { lista: "Lista", grid: "Grid", slide: "Slide" };
  const iconesModo = { lista: "lista", grid: "grade", slide: "slide" };
  const modos = escopo === "favoritos" ? VISUALIZACOES : VISUALIZACOES_HOME;
  return `<div class="visualizacao" role="group" aria-label="Tipo de visualização">
        ${modos.map(
          (modo) => `<button type="button" data-visualizacao="${modo}"
            data-visualizacao-escopo="${escopo}"
            aria-pressed="${modo === visualizacao}"
            aria-label="Ver em ${rotulos[modo].toLowerCase()}"
            title="${rotulos[modo]}"
            class="${modo === visualizacao ? "ativo" : ""}">${icone(iconesModo[modo])}</button>`,
        ).join("")}
      </div>`;
}

// ---------------------------------------------------------------------------
// Notícias e alertas (painel da Home + notificações)
//
// Cadastro no catálogo: catalogo.noticias = [{ slug, titulo, texto,
// imagem, tipo ("novidade" | "alerta"), ativa, ordem, exemplo,
// link: { tipo: "interno", destino: "#/ritmo/jongo" } |
//       { tipo: "externo", url: "https://…" } }].
// Tocar no cartão segue o link (interno navega no app; externo abre
// no navegador). Sem link, o cartão é só leitura. Só as ativas
// aparecem no painel e contam nas notificações.
// ---------------------------------------------------------------------------

export function noticiasAtivas(catalogo) {
  return lista(catalogo?.noticias)
    .filter((noticia) => noticia.ativa !== false)
    .sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0));
}


function linkDaNoticia(noticia) {
  const link = noticia.link;
  if (!link) return null;
  if (link.tipo === "interno" && link.destino) {
    return { href: link.destino, externo: false };
  }
  if (link.tipo === "externo" && /^https?:\/\//.test(link.url || "")) {
    return { href: link.url, externo: true };
  }
  return null;
}

function envolverComLink(noticia, conteudo, classe) {
  const link = linkDaNoticia(noticia);
  if (!link) return conteudo;
  const atributos = link.externo
    ? ` href="${esc(link.href)}" target="_blank" rel="noopener" data-noticia-link="externo"`
    : ` href="${esc(link.href)}" data-noticia-link="interno"`;
  return `<a class="${classe}"${atributos} aria-label="${esc(noticia.titulo)}">${conteudo}</a>`;
}

function seloNoticia(noticia) {
  const tipo = noticia.tipo === "alerta" ? "Alerta" : "Novidade";
  return `<span class="noticia-tipo noticia-tipo-${noticia.tipo === "alerta" ? "alerta" : "novidade"}">${tipo}</span>${
    noticia.exemplo ? ` <span class="selo-exemplo">Exemplo</span>` : ""
  }`;
}

// Painel de notícias da Home: faixa baixa, sem margens laterais,
// ocupando toda a largura; as ativas se alternam sozinhas e também
// deslizam com o dedo (snap), com indicadores.
export function renderPainelNoticias(catalogo) {
  const noticias = noticiasAtivas(catalogo);
  if (!noticias.length) return "";
  const slides = noticias
    .map((noticia) => {
      const conteudo = `
        ${
          noticia.imagem
            ? `<img class="noticia-imagem" data-midia="${esc(noticia.imagem)}" alt="" loading="lazy"><span data-midia-aviso hidden></span>`
            : ""
        }
        <div class="noticia-texto">
          <p class="noticia-selos">${seloNoticia(noticia)}</p>
          <h2>${esc(noticia.titulo)}</h2>
          ${noticia.texto ? `<p class="noticia-resumo">${esc(noticia.texto)}</p>` : ""}
          ${linkDaNoticia(noticia) ? `<p class="noticia-abrir">${linkDaNoticia(noticia).externo ? "Abrir site ↗" : "Toque para ver ›"}</p>` : ""}
        </div>`;
      return `
      <article class="noticia" data-noticia="${esc(noticia.slug || "")}">
        ${envolverComLink(noticia, conteudo, "noticia-link")}
      </article>`;
    })
    .join("");
  const indicadores =
    noticias.length > 1
      ? `<div class="noticias-indicadores" role="group" aria-label="Notícias">
          ${noticias
            .map(
              (noticia, indice) =>
                `<button type="button" data-noticia-ir="${indice}"
                   aria-label="Ver notícia ${indice + 1}: ${esc(noticia.titulo)}"
                   class="${indice === 0 ? "ativo" : ""}"></button>`,
            )
            .join("")}
        </div>`
      : "";
  return `
    <section class="painel-noticias" data-painel-noticias data-atual="0"
             aria-label="Novidades e alertas">
      <div class="noticias-trilho" data-noticias-trilho>${slides}</div>
      ${indicadores}
    </section>`;
}

// Estado das notificações no aparelho (v0.12): vistas e apagadas
// persistem por slug; apagada não volta ao reabrir, e o contador do
// sino conta só as não vistas que ainda estão na lista.
const CHAVE_NOTIF_VISTAS = "povaria:notificacoes-vistas";
const CHAVE_NOTIF_APAGADAS = "povaria:notificacoes-apagadas";
function lerListaLocal(chave) {
  try {
    const dados = JSON.parse(lerLocal(chave) || "[]");
    return Array.isArray(dados) ? dados.filter((x) => typeof x === "string") : [];
  } catch { return []; }
}
export function notificacoesVistas() { return lerListaLocal(CHAVE_NOTIF_VISTAS); }
export function notificacoesApagadas() { return lerListaLocal(CHAVE_NOTIF_APAGADAS); }
export function notificacoesVisiveis(catalogo) {
  const apagadas = notificacoesApagadas();
  return noticiasAtivas(catalogo).filter((n) => !apagadas.includes(n.slug || ""));
}
export function notificacoesNaoVistas(catalogo) {
  const vistas = notificacoesVistas();
  return notificacoesVisiveis(catalogo).filter((n) => !vistas.includes(n.slug || ""));
}
export function marcarNotificacoesVistas(slugs) {
  const vistas = [...new Set([...notificacoesVistas(), ...slugs])];
  gravarLocal(CHAVE_NOTIF_VISTAS, JSON.stringify(vistas));
}
export function apagarNotificacao(slug) {
  const apagadas = [...new Set([...notificacoesApagadas(), slug])];
  gravarLocal(CHAVE_NOTIF_APAGADAS, JSON.stringify(apagadas));
}
export function limparNotificacoes(catalogo) {
  const apagadas = [...new Set([
    ...notificacoesApagadas(),
    ...notificacoesVisiveis(catalogo).map((n) => n.slug || ""),
  ])];
  gravarLocal(CHAVE_NOTIF_APAGADAS, JSON.stringify(apagadas));
}

// Tela aberta pelo sino: notícias/alertas ativos, marcando as já
// vistas; apagar arrastando para a esquerda, ou limpar todas.
export function renderNotificacoes(catalogo) {
  const noticias = notificacoesVisiveis(catalogo);
  const vistas = notificacoesVistas();
  if (!noticias.length) {
    return `
      <h2 class="titulo-tela">Notificações</h2>
      <div class="estado-vazio notificacoes-vazias">
        <img data-midia="midia/ritmos/jongo.jpg" alt="" loading="lazy">
        <span data-midia-aviso hidden></span>
        <p>Nenhuma novidade ou alerta no momento.</p>
      </div>`;
  }
  const itens = noticias
    .map((noticia) => {
      const vista = vistas.includes(noticia.slug || "");
      const conteudo = `
        ${
          noticia.imagem
            ? `<span class="notificacao-capa"><img data-midia="${esc(noticia.imagem)}" alt="" loading="lazy"><span data-midia-aviso hidden></span></span>`
            : ""
        }
        <span class="linha-texto notificacao-texto">
          <span class="noticia-selos notificacao-selos">${seloNoticia(noticia)}
            <span class="notificacao-estado">${vista ? "Vista" : "Nova"}</span></span>
          <strong class="notificacao-titulo">${esc(noticia.titulo)}</strong>
          ${noticia.texto ? `<span class="meta notificacao-resumo">${esc(noticia.texto)}</span>` : ""}
        </span>
        ${vista ? "" : `<span class="notificacao-ponto" aria-hidden="true"></span>`}`;
      // Sem botão de excluir (v0.14): apaga arrastando para a
      // esquerda — o fundo vermelho "Apagar" aparece atrás.
      return `
      <li class="notificacao${vista ? " vista" : " nao-vista"}" data-notificacao="${esc(noticia.slug || "")}" data-vista="${vista}">
        <span class="notificacao-fundo" aria-hidden="true">Apagar</span>
        <div class="notificacao-conteudo" data-notificacao-conteudo>
          ${envolverComLink(noticia, conteudo, "notificacao-link")}
        </div>
      </li>`;
    })
    .join("");
  return `
    <div class="secao-cabeca notificacoes-cabeca">
      <h2 class="titulo-tela">Notificações</h2>
      <button type="button" class="botao-texto notificacoes-limpar" data-notificacoes-limpar>Limpar todas</button>
    </div>
    <p class="meta notificacoes-dica">Arraste para a esquerda para apagar.</p>
    <ul class="lista-notificacoes">${itens}</ul>`;
}

export function ligarNotificacoes(raiz, catalogo, recarregar) {
  for (const item of raiz.querySelectorAll("[data-notificacao]")) {
    const conteudo = item.querySelector("[data-notificacao-conteudo]");
    // Apagar arrastando para a esquerda (v0.14): segue o dedo,
    // revelando o fundo "Apagar"; soltou além do limiar, apaga;
    // soltou antes, volta para o lugar. Arrastar não abre o link.
    let inicioX = null;
    let inicioY = null;
    let deslocamento = 0;
    let arrastou = false;
    const aplicar = (dx) => {
      deslocamento = Math.min(0, dx);
      if (conteudo) {
        conteudo.style.transform = deslocamento
          ? `translateX(${deslocamento}px)`
          : "";
      }
      item.classList.toggle("arrastando", deslocamento < 0);
    };
    item.addEventListener("pointerdown", (evento) => {
      inicioX = evento.clientX;
      inicioY = evento.clientY;
      arrastou = false;
      try { item.setPointerCapture?.(evento.pointerId); } catch { /* sem captura */ }
    });
    item.addEventListener("pointermove", (evento) => {
      if (inicioX === null) return;
      const dx = evento.clientX - inicioX;
      const dy = evento.clientY - inicioY;
      // Gesto vertical é rolagem da lista, não exclusão.
      if (!arrastou && Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 8) {
        inicioX = null;
        aplicar(0);
        return;
      }
      if (dx < -8) arrastou = true;
      if (arrastou) aplicar(dx);
    });
    const soltar = () => {
      if (inicioX === null) return;
      inicioX = null;
      const largura = item.getBoundingClientRect?.().width || 320;
      const limiar = -Math.max(80, largura * 0.4);
      if (deslocamento <= limiar) {
        aplicar(-largura);
        apagarNotificacao(item.dataset.notificacao);
        recarregar?.();
      } else {
        aplicar(0);
      }
    };
    item.addEventListener("pointerup", soltar);
    item.addEventListener("pointercancel", () => { inicioX = null; aplicar(0); });
    item.addEventListener("click", (evento) => {
      if (arrastou) {
        // O arrasto não pode virar toque no link da notificação.
        evento.preventDefault();
        evento.stopPropagation();
        arrastou = false;
        return;
      }
      marcarNotificacoesVistas([item.dataset.notificacao]);
    }, true);
  }
  raiz.querySelector("[data-notificacoes-limpar]")?.addEventListener("click", () => {
    limparNotificacoes(catalogo);
    avisar("Notificações limpas.", "sucesso");
    recarregar?.();
  });
}

// Favoritos (v0.42, alteração estrutural pedida por ele): aba
// própria no lugar da aba Ritmos. Favorita-se somente a
// Variação, nunca o ritmo; a aba lista apenas as variações
// favoritas, sem agrupar por ritmo, nos mesmos modos da Home:
// Lista, Grid ou Slide. Favorito antigo de ritmo migra para a
// primeira variação dele (migrarFavoritosAntigos) e não quebra.
export function renderFavoritos(catalogo) {
  const visualizacao = visualizacaoAtual("favoritos");
  const favoritos = migrarFavoritosAntigos(catalogo);
  const itens = [];
  for (const chave of favoritos) {
    const [ritmoSlug, variacaoSlug] = chave.split("/");
    const ritmo = lista(catalogo?.ritmos).find((r) => r.slug === ritmoSlug);
    if (!ritmo) continue;
    const variacao = variacoesDoRitmo(catalogo, ritmoSlug)
      .find((v) => v.slug === variacaoSlug);
    if (!variacao) continue;
    itens.push(cartaoVariacao(ritmo, variacao, visualizacao, favoritos, true));
  }
  return `
    <div class="secao-cabeca favoritos-cabeca">
      <h2 class="titulo-tela">Favoritos</h2>
      ${seletorVisualizacao(visualizacao, "favoritos")}
    </div>
    <label class="busca favoritos-busca" data-busca-caixa hidden>
      <span class="sr-only">Buscar nos favoritos</span>
      <input type="search" id="busca-favoritos" placeholder="Buscar nos favoritos…" autocomplete="off">
    </label>
    ${itens.length
      ? `<ul class="variacoes-home variacoes-${visualizacao} favoritos-lista"
           data-favoritos-lista data-modo="${visualizacao}"
           aria-label="Variações favoritas">${itens.join("")}</ul>`
      : `<p class="aviso" data-favoritos-vazio>Nenhuma variação favorita ainda.
         Toque no coração do card de uma variação, na Home, para
         guardar o toque aqui.</p>`}
    <p class="aviso" id="busca-favoritos-vazia" hidden>Nenhum favorito encontrado para essa busca.</p>`;
}

// Sem nenhum ritmo (v0.30): estado vazio honesto, com busca
// presente e o caminho de volta — importar um zip de ritmo ou
// Limpar Cache para os ritmos de fábrica. Favoritos não aparecem
// (não há variação para favoritar) e nada quebra.
function avisoSemRitmos() {
  return ritmosApagados()
    ? `<p class="aviso" data-sem-ritmos>Nenhum ritmo neste aparelho: os ritmos foram apagados no modo desenvolvedor. Importe um zip de ritmo em Configurações &gt; Desenvolvedor para trazer um de volta, ou use Limpar Cache para voltar aos ritmos de fábrica.</p>`
    : `<p class="aviso" data-sem-ritmos>Nenhum ritmo no catálogo ainda.</p>`;
}

export function renderHome(catalogo) {
  const ritmos = ritmosOrdenados(catalogo);
  const visualizacao = visualizacaoAtual();
  const favoritos = migrarFavoritosAntigos(catalogo);
  return `
    ${renderPainelNoticias(catalogo)}
    <label class="busca home-busca" data-busca-caixa hidden>
      <span class="sr-only">Buscar ritmo</span>
      <input type="search" id="busca-home" placeholder="Buscar ritmo, variação, território…" autocomplete="off">
    </label>
    <div class="secao-cabeca">
      <h3>Ritmos</h3>
      ${seletorVisualizacao(visualizacao)}
    </div>
    ${ritmos.length
      ? listaRitmos(ritmos, visualizacao, favoritos, "lista-ritmos-home", catalogo)
      : avisoSemRitmos()}
    <p class="aviso" id="busca-vazia" hidden>Nenhum ritmo encontrado.</p>`;
}

export function renderCatalogo(catalogo) {
  const ritmos = ritmosOrdenados(catalogo);
  const visualizacao = visualizacaoAtual();
  return `
    <div class="secao-cabeca">
      <h2 class="titulo-tela">Ritmos</h2>
      ${seletorVisualizacao(visualizacao)}
    </div>
    <label class="busca" data-busca-caixa hidden>
      <span class="sr-only">Buscar ritmo</span>
      <input type="search" id="busca-ritmos" placeholder="Buscar ritmo, variação, território…" autocomplete="off">
    </label>
    ${ritmos.length
      ? listaRitmos(ritmos, visualizacao, migrarFavoritosAntigos(catalogo), "lista-ritmos", catalogo)
      : avisoSemRitmos()}
    <p class="aviso" id="busca-vazia" hidden>Nenhum ritmo encontrado.</p>`;
}

export function renderInstrumentos(catalogo) {
  // v0.52: só instrumento que aparece em algum Ritmo; cadastrado
  // sem ritmo não é exibido (nem na busca desta lista).
  const instrumentos = [...instrumentosVisiveis(catalogo)].sort((a, b) =>
    String(a.nome).localeCompare(String(b.nome), "pt-BR"),
  );
  if (!instrumentos.length)
    return `<p class="aviso">Nenhum instrumento no catálogo ainda.</p>`;
  // Cards compactos, só com o nome (v0.41, pedido dele): sem
  // descrição na lista — ela continua no detalhe do instrumento.
  const itens = instrumentos
    .map(
      (instrumento) => `
      <li data-busca-instrumento="${esc(
        `${instrumento.nome} ${instrumento.descricao || ""}`.toLowerCase(),
      )}">
        <a class="instrumento-card" data-instrumento-card
           href="#/instrumento/${encodeURIComponent(instrumento.slug)}">
          <span class="instrumento-card-icone">${
            instrumento.imagem
              ? `<img data-midia="${esc(instrumento.imagem)}" alt="" loading="lazy"><span data-midia-aviso hidden></span>`
              : iconeInstrumento(instrumento.slug, instrumento.nome)
          }</span>
          <strong>${esc(instrumento.nome)}</strong>
        </a>
      </li>`,
    )
    .join("");
  return `
    <h2 class="titulo-tela">Instrumentos</h2>
    <label class="busca" data-busca-caixa hidden>
      <span class="sr-only">Filtrar instrumentos</span>
      <input type="search" id="busca-instrumentos" placeholder="Filtrar instrumento…" autocomplete="off">
    </label>
    <ul class="instrumentos-grade">${itens}</ul>
    <p class="aviso" id="busca-instrumentos-vazia" hidden>Nenhum instrumento encontrado.</p>`;
}

function ligarFiltro(campo, itens, vazia, atributo) {
  if (!campo) return;
  campo.addEventListener("input", () => {
    // Sem acento dos dois lados: "iuna" acha "Toque Iúna".
    const semAcento = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const termo = semAcento(campo.value.trim().toLowerCase());
    let visiveis = 0;
    for (const item of itens) {
      const mostra = !termo || semAcento(item.dataset[atributo] || "").includes(termo);
      item.hidden = !mostra;
      if (mostra) visiveis += 1;
    }
    if (vazia) vazia.hidden = visiveis > 0;
  });
}

// Carrossel do painel de notícias: alterna sozinho a cada 4,5 s,
// pausa enquanto o dedo está na tela e acompanha o deslize manual
// nos indicadores. Um único temporizador por vez (a Home re-renderiza
// ao favoritar/trocar visualização).
let temporizadorNoticias = null;

function ligarPainelNoticias(raiz) {
  if (temporizadorNoticias) {
    clearInterval(temporizadorNoticias);
    temporizadorNoticias = null;
  }
  const painel = raiz.querySelector("[data-painel-noticias]");
  if (!painel) return;
  const trilho = painel.querySelector("[data-noticias-trilho]");
  const slides = [...painel.querySelectorAll(".noticia")];
  const indicadores = [...painel.querySelectorAll("[data-noticia-ir]")];
  if (!trilho || slides.length < 2) return;

  let atual = 0;
  let pausado = false;
  const mostrar = (indice) => {
    atual = ((indice % slides.length) + slides.length) % slides.length;
    painel.dataset.atual = String(atual);
    trilho.scrollLeft = atual * trilho.clientWidth;
    indicadores.forEach((botao, i) =>
      botao.classList.toggle("ativo", i === atual),
    );
  };
  for (const botao of indicadores) {
    botao.addEventListener("click", () =>
      mostrar(Number(botao.dataset.noticiaIr) || 0),
    );
  }
  trilho.addEventListener("scroll", () => {
    if (!trilho.clientWidth) return;
    const indice = Math.round(trilho.scrollLeft / trilho.clientWidth);
    if (indice !== atual && indice >= 0 && indice < slides.length) {
      atual = indice;
      painel.dataset.atual = String(atual);
      indicadores.forEach((botao, i) =>
        botao.classList.toggle("ativo", i === atual),
      );
    }
  });
  for (const evento of ["touchstart", "pointerdown", "mouseenter"]) {
    painel.addEventListener(evento, () => { pausado = true; }, { passive: true });
  }
  for (const evento of ["touchend", "pointerup", "mouseleave"]) {
    painel.addEventListener(evento, () => { pausado = false; }, { passive: true });
  }
  temporizadorNoticias = setInterval(() => {
    if (!pausado && painel.isConnected) mostrar(atual + 1);
  }, 4500);
}

// Liga busca da Home/Ritmos, filtro de Instrumentos, botões de
// visualização, favoritos e o painel de notícias. Ao
// favoritar/desfavoritar ou trocar a visualização, pede a
// re-renderização da tela (recarregar) para a seção Favoritos e o
// modo escolhido refletirem na hora.
// Slide de variações por ritmo (v0.23): pontos de posição clicáveis
// e sincronizados com o deslize do dedo.
function ligarSlidesVariacoes(raiz) {
  for (const grupo of raiz.querySelectorAll("[data-grupo-ritmo]")) {
    const trilho = grupo.querySelector(".variacoes-slide");
    if (!trilho) continue;
    const itens = [...trilho.querySelectorAll(".variacao-item")];
    const pontos = [...grupo.querySelectorAll("[data-variacao-ir]")];
    if (itens.length < 2) continue;
    const mostrar = (indice) => {
      const atual = Math.max(0, Math.min(indice, itens.length - 1));
      trilho.dataset.atual = String(atual);
      const largura = itens[0]?.getBoundingClientRect?.().width || trilho.clientWidth;
      if (largura) trilho.scrollLeft = atual * (largura + 12);
      pontos.forEach((ponto, i) => ponto.classList.toggle("ativo", i === atual));
    };
    for (const ponto of pontos) {
      ponto.addEventListener("click", () =>
        mostrar(Number(ponto.dataset.variacaoIr) || 0),
      );
    }
    trilho.addEventListener("scroll", () => {
      const largura = itens[0]?.getBoundingClientRect?.().width || 0;
      if (!largura) return;
      const indice = Math.round(trilho.scrollLeft / (largura + 12));
      if (indice >= 0 && indice < itens.length && String(indice) !== trilho.dataset.atual) {
        trilho.dataset.atual = String(indice);
        pontos.forEach((ponto, i) => ponto.classList.toggle("ativo", i === indice));
      }
    });
  }
}

export function ligarBusca(raiz, recarregar) {
  ligarPainelNoticias(raiz);
  ligarSlidesVariacoes(raiz);
  ligarFiltro(
    raiz.querySelector("#busca-home") || raiz.querySelector("#busca-ritmos"),
    [...raiz.querySelectorAll("[data-busca]")],
    raiz.querySelector("#busca-vazia"),
    "busca",
  );
  // Busca de Favoritos filtra na própria tela (v0.46): sem
  // campo aqui, a lupa caía na Home.
  ligarFiltro(
    raiz.querySelector("#busca-favoritos"),
    [...raiz.querySelectorAll("[data-favoritos-lista] .variacao-item")],
    raiz.querySelector("#busca-favoritos-vazia"),
    "buscaVariacao",
  );
  ligarFiltro(
    raiz.querySelector("#busca-instrumentos"),
    [...raiz.querySelectorAll("[data-busca-instrumento]")],
    raiz.querySelector("#busca-instrumentos-vazia"),
    "buscaInstrumento",
  );
  for (const botao of raiz.querySelectorAll("[data-visualizacao]")) {
    botao.addEventListener("click", () => {
      gravarLocal(
        CHAVES_VISUALIZACAO[botao.dataset.visualizacaoEscopo] ||
          CHAVE_VISUALIZACAO,
        botao.dataset.visualizacao,
      );
      if (recarregar) recarregar();
    });
  }
  for (const botao of raiz.querySelectorAll("[data-favoritar-variacao]")) {
    botao.addEventListener("click", (evento) => {
      evento.preventDefault();
      evento.stopPropagation();
      const chave = botao.dataset.favoritarVariacao;
      const favoritos = favoritosAtuais();
      const novos = favoritos.includes(chave)
        ? favoritos.filter((s) => s !== chave)
        : [...favoritos, chave];
      gravarLocal(CHAVE_FAVORITOS_VARIACOES, JSON.stringify(novos));
      if (recarregar) recarregar();
    });
  }
}
