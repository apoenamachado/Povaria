// Povaria — ponto de entrada do PWA offline-first.
//
// Fluxo: lê sempre primeiro do aparelho (IndexedDB + Cache Storage). A
// rede entra só para (a) a primeira carga do catálogo, (b) verificar se
// há versão nova do pacote e (c) baixar o que mudou quando a pessoa
// ativa/atualiza o "Navegar offline".

import {
  fecharTour,
  iniciarTour,
  ligarAjuda,
  ligarPerfil,
  ligarSobre,
  renderAjuda,
  renderAjudaRitmos,
  renderMenu,
  renderPerfil,
  renderSobre,
  renderTermos,
  renderVersaoTela,
  tourBoasVindasPendente,
} from "./modules/app/telas.js";
import {
  definirVisualizacaoPadrao,
  ligarBusca,
  ligarNotificacoes,
  marcarNotificacoesVistas,
  notificacoesNaoVistas,
  notificacoesVisiveis,
  renderCatalogo,
  renderFavoritos,
  renderHome,
  renderInstrumentos,
  renderNotificacoes,
  visualizacaoPadrao,
} from "./modules/catalogo/catalogo.js";
import {
  ligarPaginaLoja,
  renderFicha,
  renderInstrumento,
  renderLoja,
  renderLojaReal,
  renderPaginaLoja,
  renderProdutoDetalhe,
  renderProfissional,
} from "./modules/fichas/fichas.js";
import {
  contextoAudio,
  detectarBpmDoBuffer,
  ligarPlayer,
  pararTodosPlayers,
  prepararMidiaTelaRitmo,
} from "./modules/player/player.js";
import { ligarRitmo, renderRitmo, renderRitmoDetalhes } from "./modules/ritmo/ritmo.js";
import {
  definirLimiteVideo,
  ligarMeusArquivos,
  limiteVideoSegundos,
  renderMeusArquivos,
} from "./modules/videos/videos.js";
import {
  aplicarMidias,
  baixarCatalogo,
  baixarPacote,
  buscarManifestoRemoto,
  definirOfflineAtivo,
  diffManifestos,
  lerCatalogoLocal,
  lerEstado,
  lerManifestoLocal,
  midiasDoCatalogo,
  offlineAtivoEspelhado,
  verificarAtualizacao,
} from "./shared/pacote.js";
import { avisar, avisarProgresso } from "./shared/avisos.js";
import { detectarLatencia } from "./shared/latencia.js";
import {
  aplicarPadraoAjusteAudio,
  cameraVideo,
  ciclosMaximosExportar,
  definirCiclosMaximosExportar,
  definirCameraVideo,
  definirVolumeEntradaAudio,
  definirVolumeEntradaVideo,
  volumeEntradaAudio,
  volumeEntradaVideo,
  aplicarPadraoAjusteVideo,
  definirAplicarPadraoAjusteAudio,
  definirAplicarPadraoAjusteVideo,
  definirMicrofonePadrao,
  definirPassoAjusteFinoAudioMs,
  definirPassoAjusteFinoVideoMs,
  definirValorPadraoAjusteAudioMs,
  definirValorPadraoAjusteVideoMs,
  modoMicrofonePadrao,
  definirEspelharVideo,
  definirFormatoCompartilhamentoVideo,
  definirResolucaoVideo,
  espelharVideo,
  formatoCompartilhamentoVideo,
  resolucaoVideo,
  definirLoopAtivoNovasFaixas,
  loopAtivoNovasFaixas,
  definirExibirAjusteFino,
  exibirAjusteFino,
  definirManterTomAoAlterarBpm,
  manterTomAoAlterarBpm,
  definirMetronomoAtivo,
  metronomoAtivo,
  definirVolumeMetronomo,
  volumeMetronomo,
  definirSomMetronomo,
  somMetronomo,
  definirQualidadeExportarAudio,
  qualidadeExportarAudio,
  definirFadeInExportarAudio,
  fadeInExportarAudio,
  definirFadeOutExportarAudio,
  fadeOutExportarAudio,
  passoAjusteFinoAudioMs,
  passoAjusteFinoVideoMs,
  valorPadraoAjusteAudioMs,
  valorPadraoAjusteVideoMs,
} from "./shared/config.js";
import { listarMicrofones } from "./shared/microfone.js";
import {
  apagarRitmosDoAparelho,
  aplicarCatalogoImportado,
  aplicarPaleta,
  importarZipPovaria,
  limparCacheDoAparelho,
  limparPreferenciasLocais,
  modoDesenvolvedorAtivo,
  PALETAS_TEMA,
  paletaAtual,
} from "./modules/desenvolvedor/desenvolvedor.js";
import { esc, formatarBytes, formatarData, instrumentosVisiveis, lista } from "./shared/util.js";

const $ = (seletor) => document.querySelector(seletor);
const conteudo = $("#conteudo");
const botaoOffline = $("#botao-offline");
const selo = $("#selo-offline");
const estadoLinha = $("#estado-linha");

let catalogo = null;
let estado = null;
let manifestoLocal = null;
let objectUrlsAtuais = [];
let tokenRender = 0;
let controladorDownload = null;
let manterTourNaProximaRenderizacao = false;

// ---------------------------------------------------------------------------
// Estado e cabeçalho
// ---------------------------------------------------------------------------

function offlineAtivo() {
  return Boolean(estado?.offlineAtivo);
}

function temPacoteBaixado() {
  return Boolean(estado?.baixadoEm && manifestoLocal);
}

// Mensagens de salvar/erro/deletar vão para o sistema central de
// avisos (toast discreto acima do rodapé), não para o meio da
// tela (v0.16).
function mostrarMensagem(texto, tipo = "erro") {
  if (texto) avisar(texto, tipo);
}

function pintarCabecalho() {
  const ativo = offlineAtivo();
  selo.hidden = !ativo;
  botaoOffline.setAttribute("aria-pressed", String(ativo));
  botaoOffline.textContent = ativo
    ? "Navegar offline: ligado (tocar para desligar)"
    : temPacoteBaixado()
      ? "Navegar offline (já baixado)"
      : "Navegar offline";

  const partes = [navigator.onLine ? "Online" : "Sem conexão"];
  if (ativo) partes.push("navegando 100% do aparelho");
  if (estado?.geradoEm) partes.push(`dados de ${formatarData(estado.geradoEm)}`);
  if (estado?.tamanhoBaixado) {
    partes.push(`${formatarBytes(estado.tamanhoBaixado)} baixados`);
  }
  if (estado?.versao) partes.push(`versão ${estado.versao}`);
  estadoLinha.textContent = partes.join(" · ");

  $("#botao-gerenciar").hidden = !temPacoteBaixado();
  $("#botao-verificar").hidden = !temPacoteBaixado() || !navigator.onLine;
  pintarNotificacoes();
}

async function recarregarEstadoLocal() {
  [estado, manifestoLocal] = await Promise.all([
    lerEstado(),
    lerManifestoLocal(),
  ]);
  pintarCabecalho();
}

// Catálogo vigente: base embutida (build de teste) ou baixada,
// com a camada importada e a marca de Apagar Ritmos aplicadas
// (v0.30). Sem base e sem importado, null — ou, com rede e
// baixarSeOnline, a primeira abertura busca só o catálogo leve.
async function recarregarCatalogo({ baixarSeOnline = false } = {}) {
  let base = globalThis.__POVARIA_CATALOGO__ ||
    (await lerCatalogoLocal().catch(() => null));
  catalogo = await aplicarCatalogoImportado(base);
  if (!catalogo && baixarSeOnline && navigator.onLine) {
    try {
      base = await baixarCatalogo();
      catalogo = await aplicarCatalogoImportado(base);
    } catch {
      catalogo = null;
    }
  }
  return catalogo;
}

// ---------------------------------------------------------------------------
// Telas (roteador por hash, sempre dos dados locais)
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Pilha de navegação (v0.52, correção do empilhamento de telas)
// ---------------------------------------------------------------------------
// Antes, cada "voltar" era um link fixo para a tela-mãe e EMPILHAVA
// uma entrada nova no histórico: Ritmo -> voltar -> Ritmos ->
// voltar do aparelho -> Ritmo de novo, em loop, e o caminho no
// topo nem sempre era a tela anterior real. Agora há uma pilha
// própria e coerente, espelhada em snapshots no history.state:
//   - avançar empilha uma vez; abrir a mesma tela de novo não
//     duplica nem re-renderiza;
//   - voltar (topo ou aparelho) retorna à anterior REAL e
//     desempilha, sem criar entrada nova;
//   - link para uma tela que já está na pilha volta até ela,
//     truncando o caminho (sem duplicar nem loop);
//   - aba inferior reseta a pilha para a raiz da aba, e o voltar
//     do aparelho na raiz não ressuscita a pilha anterior;
//   - link direto (deep link) sem anterior usa o voltar fixo da
//     tela como reserva, uma vez, e a pilha nasce dali.
const ROTAS_RAIZ_ABA = new Set([
  "#/", "#/favoritos", "#/meus-arquivos", "#/meus-videos",
  "#/instrumentos", "#/loja",
]);
function normalizarHashNavegacao(hash) {
  const bruto = String(hash || "");
  if (!bruto || bruto === "#" || bruto === "#/") return "#/";
  return bruto.startsWith("#/") ? bruto : `#/${bruto.replace(/^#/, "")}`;
}
let pilhaNavegacao = [normalizarHashNavegacao(location.hash)];
let indiceHistoricoNavegacao = 0;
let entradasAcimaNavegacao = 0;
let barreiraRaizAba = ROTAS_RAIZ_ABA.has(pilhaNavegacao[0]);
let ignorarProximoHashchange = false;
function snapshotNavegacao() {
  return {
    povariaPilha: [...pilhaNavegacao],
    povariaIndice: indiceHistoricoNavegacao,
  };
}
function gravarSnapshotNavegacao(empurrar) {
  try {
    if (empurrar) {
      indiceHistoricoNavegacao += 1;
      entradasAcimaNavegacao += 1;
      history.pushState(snapshotNavegacao(), "", pilhaNavegacao[pilhaNavegacao.length - 1]);
    } else {
      history.replaceState(snapshotNavegacao(), "", pilhaNavegacao[pilhaNavegacao.length - 1]);
    }
  } catch { /* histórico indisponível: a pilha em memória manda */ }
}
globalThis.__POVARIA_NAVEGACAO__ = {
  pilha: () => [...pilhaNavegacao],
  anterior: () => pilhaNavegacao[pilhaNavegacao.length - 2] || null,
  atual: () => pilhaNavegacao[pilhaNavegacao.length - 1],
};
// Sincroniza a pilha com uma troca de hash que não passou pelo
// clique interceptado (voltar do aparelho, location.hash no
// código, gesto de variação, tour).
function sincronizarPilhaComHash() {
  const destino = normalizarHashNavegacao(location.hash);
  const atual = pilhaNavegacao[pilhaNavegacao.length - 1];
  if (destino === atual) {
    if (history.state?.povariaIndice == null) gravarSnapshotNavegacao(false);
    return;
  }
  const estado = history.state;
  if (Array.isArray(estado?.povariaPilha) &&
      estado.povariaPilha[estado.povariaPilha.length - 1] === destino) {
    // Entrada nossa (voltar/avançar do aparelho): adota o snapshot.
    pilhaNavegacao = [...estado.povariaPilha];
    barreiraRaizAba = pilhaNavegacao.length === 1 &&
      ROTAS_RAIZ_ABA.has(pilhaNavegacao[0]);
    return;
  }
  // Entrada nova criada fora da interceptação.
  indiceHistoricoNavegacao += 1;
  entradasAcimaNavegacao += 1;
  const indiceNaPilha = pilhaNavegacao.indexOf(destino);
  if (ROTAS_RAIZ_ABA.has(destino)) {
    pilhaNavegacao = [destino];
    barreiraRaizAba = true;
  } else if (indiceNaPilha >= 0) {
    pilhaNavegacao = pilhaNavegacao.slice(0, indiceNaPilha + 1);
  } else {
    pilhaNavegacao.push(destino);
  }
  gravarSnapshotNavegacao(false);
}
function navegarInterno(destinoBruto, tipo, hrefReserva = null) {
  const destino = normalizarHashNavegacao(destinoBruto);
  const atual = pilhaNavegacao[pilhaNavegacao.length - 1];
  if (tipo === "voltar") {
    if (pilhaNavegacao.length > 1) {
      if (entradasAcimaNavegacao > 0) {
        history.back(); // popstate/hashchange desempilham e renderizam
      } else {
        pilhaNavegacao.pop();
        gravarSnapshotNavegacao(false);
        renderizar();
      }
      return;
    }
    if (!hrefReserva || normalizarHashNavegacao(hrefReserva) === atual) return;
    pilhaNavegacao = [normalizarHashNavegacao(hrefReserva)];
    barreiraRaizAba = ROTAS_RAIZ_ABA.has(pilhaNavegacao[0]);
    gravarSnapshotNavegacao(true);
    renderizar();
    return;
  }
  if (tipo === "aba") {
    if (destino === atual && pilhaNavegacao.length === 1) return;
    pilhaNavegacao = [destino];
    barreiraRaizAba = true;
    gravarSnapshotNavegacao(true);
    renderizar();
    return;
  }
  if (destino === atual && pilhaNavegacao.length === 1) return;
  if (ROTAS_RAIZ_ABA.has(destino)) {
    // Link para a raiz de uma aba (logo/Home, Loja etc.) reseta
    // a pilha igual ao toque na aba.
    if (destino === atual) return;
    pilhaNavegacao = [destino];
    barreiraRaizAba = true;
    gravarSnapshotNavegacao(true);
    renderizar();
    return;
  }
  if (destino === atual) return; // mesma tela: sem duplicar
  const indiceNaPilha = pilhaNavegacao.indexOf(destino);
  if (indiceNaPilha >= 0) {
    const passos = pilhaNavegacao.length - 1 - indiceNaPilha;
    if (entradasAcimaNavegacao >= passos) {
      history.go(-passos);
    } else {
      pilhaNavegacao = pilhaNavegacao.slice(0, indiceNaPilha + 1);
      gravarSnapshotNavegacao(false);
      renderizar();
    }
    return;
  }
  pilhaNavegacao.push(destino);
  gravarSnapshotNavegacao(true);
  renderizar();
}
// Intercepta links internos na fase de bolha (depois dos
// handlers da própria tela e do bloqueio de gravação, que é em
// captura e para a propagação): o destino entra na pilha uma
// vez só, em vez de o navegador empilhar hash sobre hash.
document.addEventListener("click", (evento) => {
  if (evento.defaultPrevented) return;
  if (globalThis.__POVARIA_BLOQUEIO_GRAVACAO__?.ativo) return;
  const link = evento.target?.closest?.('a[href^="#"]');
  if (!link || link.hasAttribute("download")) return;
  const href = link.getAttribute("href");
  if (!href || href === "#") return;
  evento.preventDefault();
  const tipo = link.hasAttribute("data-aba")
    ? "aba"
    : link.hasAttribute("data-appbar-voltar") || link.classList.contains("voltar")
      ? "voltar"
      : "link";
  navegarInterno(href, tipo, href);
});
window.addEventListener("popstate", (evento) => {
  if (globalThis.__POVARIA_BLOQUEIO_GRAVACAO__?.ativo) return;
  const estado = evento.state;
  const destino = normalizarHashNavegacao(location.hash);
  if (barreiraRaizAba && pilhaNavegacao.length === 1 &&
      destino !== pilhaNavegacao[0] &&
      estado?.povariaIndice != null &&
      estado.povariaIndice < indiceHistoricoNavegacao) {
    // Voltar do aparelho na raiz de uma aba: não ressuscita a
    // pilha de antes do reset; fica na raiz.
    gravarSnapshotNavegacao(true);
    ignorarProximoHashchange = true;
    return;
  }
  if (estado?.povariaIndice != null) {
    entradasAcimaNavegacao = Math.max(
      0, entradasAcimaNavegacao + (estado.povariaIndice - indiceHistoricoNavegacao));
    indiceHistoricoNavegacao = estado.povariaIndice;
  }
  if (Array.isArray(estado?.povariaPilha)) {
    pilhaNavegacao = [...estado.povariaPilha];
    barreiraRaizAba = pilhaNavegacao.length === 1 &&
      ROTAS_RAIZ_ABA.has(pilhaNavegacao[0]);
  }
  // A renderização vem do hashchange que acompanha o popstate;
  // sem troca de hash, renderiza aqui.
  if (destino === pilhaNavegacao[pilhaNavegacao.length - 1] &&
      !document.querySelector("#conteudo")?.childNodes.length) {
    renderizar();
  }
});

function pintarAbas(secao) {
  const aba =
    secao === "favoritos"
      ? "favoritos"
      : secao === "meus-arquivos" || secao === "meus-videos"
        ? "meus-arquivos"
        : secao === "loja" || secao === "loja-real" || secao === "profissional" || secao === "produto"
          ? "loja"
          : secao === "instrumentos" || secao === "instrumento"
            ? "instrumentos"
        : secao === "" || secao === undefined
          ? "home"
          : null;
  for (const link of document.querySelectorAll("[data-aba]")) {
    const ativa = link.dataset.aba === aba;
    link.classList.toggle("ativa", ativa);
    if (ativa) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
}


// Topo (v0.44/v0.45, pedido dele): o cabeçalho com a logo só
// aparece na Home. Nas outras telas o topo mostra o nome da tela
// atual, que sai do corpo (o .titulo-tela é movido para cá, sem
// duplicar) — exceto Ajuda, Configurações e Termos de Uso
// (v0.45): nelas o topo mantém o nome da tela e o corpo traz o
// nome do item como título, com o caminho na barra de voltar.
// Na Tela de Ritmo o topo diz "Ritmo" e o nome do ritmo vira
// cabeçalho Hero no corpo (foto + nome).
const TITULOS_TOPO = {
  menu: "Menu", perfil: "Perfil", sobre: "Sobre", versao: "Versões",
  versoes: "Versões", termos: "Termos de Uso", ajuda: "Ajuda",
  configuracoes: "Configurações", notificacoes: "Notificações",
  "meus-arquivos": "Arquivos", "meus-videos": "Arquivos",
  favoritos: "Favoritos", ritmos: "Ritmos", ritmo: "Ritmo",
  instrumentos: "Instrumentos", loja: "Loja",
};
function nomeDaRotaNavegacao(hash) {
  const [secao, ...resto] = normalizarHashNavegacao(hash)
    .replace(/^#\//, "").split("/").map((parte) => {
      try { return decodeURIComponent(parte); } catch { return parte; }
    });
  if (!secao) return "Home";
  if (secao === "ritmo" || secao === "ritmo-detalhes") {
    const ritmo = lista(catalogo?.ritmos).find((r) => r.slug === resto[0]);
    if (ritmo) return secao === "ritmo" ? `Ritmo ${ritmo.nome}` : ritmo.nome;
  }
  if (secao === "instrumento") {
    const instrumento = lista(catalogo?.instrumentos)
      .find((i) => i.slug === resto[0]);
    if (instrumento) return instrumento.nome;
  }
  return TITULOS_TOPO[secao] || secao;
}
function pintarTopo(secao, resto = []) {
  const marca = document.querySelector(".appbar-marca");
  const tituloTopo = document.querySelector("[data-appbar-titulo]");
  const voltarTopo = document.querySelector("[data-appbar-voltar]");
  if (!marca || !tituloTopo) return;
  // Voltar na barra de topo, antes do nome da tela (v0.47, pedido
  // dele): o link "voltar" que cada tela trazia no corpo sobe para
  // cá — mesmo destino e mesmo caminho no rótulo acessível — e sai
  // do corpo. Tela sem navegação de volta não mostra o botão.
  const aplicarVoltarTopo = (href, rotulo) => {
    if (!voltarTopo) return;
    voltarTopo.dataset.caminho = pilhaNavegacao
      .map((hash) => nomeDaRotaNavegacao(hash)).join(" › ");
    if (!href) {
      voltarTopo.hidden = true;
      delete voltarTopo.dataset.destino;
      return;
    }
    voltarTopo.hidden = false;
    voltarTopo.setAttribute("href", href);
    voltarTopo.dataset.destino = href;
    voltarTopo.setAttribute("aria-label", rotulo || "Voltar");
    voltarTopo.setAttribute("title", rotulo || "Voltar");
  };
  const conhecidas = new Set([...Object.keys(TITULOS_TOPO),
    "ritmo", "ritmo-detalhes", "instrumento", "ficha", "loja-real",
    "profissional", "produto"]);
  const ehHome = !secao || !conhecidas.has(secao);
  marca.hidden = !ehHome;
  tituloTopo.hidden = ehHome;
  if (ehHome) {
    aplicarVoltarTopo(null);
    tituloTopo.textContent = "";
    document.title = "POV Ritmos";
    return;
  }
  {
    const telaConfig = document.querySelector("#tela-configuracoes");
    const voltarCorpo = secao === "configuracoes"
      ? telaConfig?.querySelector("[data-config-voltar] a.voltar")
      : conteudo.querySelector("a.voltar");
    const anterior = pilhaNavegacao[pilhaNavegacao.length - 2] || null;
    if (anterior) {
      // Caminho no topo = anterior real da pilha (v0.52).
      aplicarVoltarTopo(anterior, `Voltar: ${nomeDaRotaNavegacao(anterior)}`);
      if (voltarCorpo && secao !== "configuracoes") {
        const pai = voltarCorpo.parentElement;
        if (pai && pai.tagName === "P" && pai.textContent.trim() ===
            voltarCorpo.textContent.trim()) pai.remove();
        else voltarCorpo.remove();
      } else if (voltarCorpo && secao === "configuracoes") {
        const pai = voltarCorpo.parentElement;
        if (pai) pai.hidden = true;
      }
    } else if (secao === "ritmo") {
      aplicarVoltarTopo("#/ritmos", "Voltar para ritmos");
    } else if (voltarCorpo && !(secao === "configuracoes" && !resto[0])) {
      const rotulo = (voltarCorpo.textContent || "")
        .replace(/^\s*[‹<]\s*/, "").trim();
      aplicarVoltarTopo(
        voltarCorpo.getAttribute("href") || "#/",
        rotulo ? `Voltar: ${rotulo}` : "Voltar",
      );
      const pai = voltarCorpo.parentElement;
      if (secao === "configuracoes") {
        // A tela de Configurações é fixa no HTML: só esconde o
        // voltar do corpo, sem remover (ele volta na subtela).
        if (pai) pai.hidden = true;
      } else if (pai && pai.tagName === "P" && pai.textContent.trim() ===
          voltarCorpo.textContent.trim()) pai.remove();
      else voltarCorpo.remove();
    } else {
      aplicarVoltarTopo(null);
    }
  }
  // Ajuda, Configurações e Termos (v0.45): topo com o nome da
  // tela; o título do corpo é o nome do item (subtela) e fica.
  const mantemTituloCorpo =
    secao === "ajuda" || secao === "termos" || secao === "configuracoes";
  let nome = TITULOS_TOPO[secao] || "";
  if (!mantemTituloCorpo) {
    // Nome da tela vindo do corpo (.titulo-tela), quando existe:
    // ele sai do corpo e fica somente no topo.
    const tituloCorpo = conteudo.querySelector(".titulo-tela");
    if (tituloCorpo) {
      nome = tituloCorpo.textContent.trim() || nome;
      tituloCorpo.remove();
    }
  }
  if (secao === "ritmo") {
    nome = "Ritmo";
  } else if (secao === "ritmo-detalhes") {
    const ritmo = lista(catalogo?.ritmos).find((r) => r.slug === resto[0]);
    if (ritmo) nome = ritmo.nome;
  }
  if (!nome) {
    // Detalhes (instrumento, ficha, loja, produto): o nome do item.
    nome = conteudo.querySelector("h2")?.textContent.trim() || "POV Ritmos";
  }
  tituloTopo.textContent = nome;
  document.title = `${nome} — POV Ritmos`;
}

async function renderizar() {
  if (ignorarProximoHashchange) {
    ignorarProximoHashchange = false;
    return;
  }
  // Gravação em curso bloqueia mudança de tela (v0.50): voltar do
  // aparelho ou hash trocado na mão não desmonta a Tela de Ritmo
  // gravando — restaura a rota da gravação e não renderiza nada.
  const bloqueioGravacao = globalThis.__POVARIA_BLOQUEIO_GRAVACAO__;
  if (bloqueioGravacao?.ativo) {
    if (bloqueioGravacao.restaurando) {
      bloqueioGravacao.restaurando = false;
      return;
    }
    if (location.hash !== bloqueioGravacao.hash) {
      bloqueioGravacao.restaurando = true;
      location.hash = bloqueioGravacao.hash;
      return;
    }
  }
  sincronizarPilhaComHash();
  const token = ++tokenRender;
  // Trocar de tela para o loop e cancela gravações em curso: nada
  // continua tocando com a tela do ritmo desmontada (v0.11).
  pararTodosPlayers();
  if (manterTourNaProximaRenderizacao) {
    manterTourNaProximaRenderizacao = false;
  } else {
    fecharTour();
  }
  for (const url of objectUrlsAtuais) URL.revokeObjectURL(url);
  objectUrlsAtuais = [];

  const rota = location.hash.replace(/^#\/?/, "");
  const [secao, ...resto] = rota.split("/").map(decodeURIComponent);
  pintarAbas(secao);
  $("#botao-busca")?.setAttribute("aria-expanded", "false");

  // Configurações é a tela do painel offline (montada no index).
  const telaConfig = $("#tela-configuracoes");
  if (secao === "configuracoes") {
    conteudo.hidden = true;
    telaConfig.hidden = false;
    // Lista de opções -> subtela só com a opção (v0.42).
    const slug = resto[0] || null;
    const grupos = [...telaConfig.querySelectorAll("[data-config-grupo]")];
    const alvo = slug
      ? grupos.find((g) => g.dataset.configSlug === slug)
      : null;
    const listaOpcoes = telaConfig.querySelector("[data-config-lista]");
    const voltar = telaConfig.querySelector("[data-config-voltar]");
    const titulo = telaConfig.querySelector("[data-config-titulo]");
    if (listaOpcoes) listaOpcoes.hidden = Boolean(alvo);
    if (voltar) voltar.hidden = !alvo;
    for (const grupo of grupos) {
      grupo.hidden = alvo
        ? grupo !== alvo
        : grupo.hasAttribute("data-grupo-desenvolvedor") &&
          !modoDesenvolvedorAtivo();
      if (alvo && grupo === alvo) {
        const corpo = grupo.querySelector("[data-config-grupo-corpo]");
        if (corpo) corpo.hidden = false;
        grupo.querySelector("[data-config-grupo-botao]")
          ?.setAttribute("aria-expanded", "true");
        const seta = grupo.querySelector("[data-config-grupo-seta]");
        if (seta) seta.textContent = "▾";
      }
    }
    if (!alvo) {
      for (const grupo of grupos) grupo.hidden = true;
      pintarGrupoDesenvolvedorLista();
    }
    if (titulo) {
      // Subtela: o corpo traz o nome do item como título; na
      // lista, o nome da tela já está no topo (v0.45).
      titulo.hidden = !alvo;
      titulo.textContent = alvo
        ? alvo.querySelector("[data-config-grupo-botao] span")
            ?.textContent || "Configurações"
        : "Configurações";
    }
    pintarTopo(secao, resto);
    pintarCabecalho();
    pintarPermissoes();
    window.scrollTo(0, 0);
    return;
  }
  telaConfig.hidden = true;
  conteudo.hidden = false;

  if (
    secao === "menu" ||
    secao === "perfil" ||
    secao === "sobre" ||
    secao === "versao" ||
    secao === "versoes" ||
    secao === "termos" ||
    secao === "ajuda"
  ) {
    conteudo.innerHTML =
      secao === "menu"
        ? renderMenu()
        : secao === "perfil"
          ? renderPerfil()
        : secao === "sobre"
          ? renderSobre()
          : secao === "versao" || secao === "versoes"
            ? renderVersaoTela()
              : secao === "termos"
                ? renderTermos(resto[0] ?? null)
                : resto[0]
                  ? renderAjudaRitmos(resto[0], resto[1] ?? null)
                  : renderAjuda();
    pintarTopo(secao, resto);
    ligarPerfil(conteudo);
    ligarSobre(conteudo, () => pintarGrupoDesenvolvedor());
    ligarAjuda(conteudo, abrirTour);
    window.scrollTo(0, 0);
    const urlsSobre = await aplicarMidias(conteudo, { offlineAtivo: offlineAtivo() });
    if (token !== tokenRender) {
      for (const url of urlsSobre) URL.revokeObjectURL(url);
      return;
    }
    objectUrlsAtuais = urlsSobre;
    return;
  }

  if (secao === "notificacoes") {
    conteudo.innerHTML = renderNotificacoes(catalogo);
    pintarTopo(secao, resto);
    ligarNotificacoes(conteudo, catalogo, () => renderizar());
    // Abrir a lista marca as exibidas como vistas (o contador zera);
    // o visual desta abertura ainda mostra quais eram novas.
    marcarNotificacoesVistas(notificacoesVisiveis(catalogo).map((n) => n.slug || ""));
    pintarNotificacoes();
    window.scrollTo(0, 0);
    const urls = await aplicarMidias(conteudo, { offlineAtivo: offlineAtivo() });
    if (token !== tokenRender) {
      for (const url of urls) URL.revokeObjectURL(url);
      return;
    }
    objectUrlsAtuais = urls;
    return;
  }

  // Meus Arquivos (v0.22, antes Meus Vídeos): áudios exportados e
  // vídeos gravados, em abas internas com busca. A rota antiga
  // #/meus-videos continua funcionando.
  if (secao === "meus-arquivos" || secao === "meus-videos") {
    conteudo.innerHTML = await renderMeusArquivos();
    pintarTopo(secao, resto);
    window.scrollTo(0, 0);
    const urlsMidia = await aplicarMidias(conteudo, { offlineAtivo: offlineAtivo() });
    const urlsVideo = await ligarMeusArquivos(conteudo, () => renderizar());
    if (token !== tokenRender) {
      for (const url of [...urlsMidia, ...urlsVideo]) URL.revokeObjectURL(url);
      return;
    }
    objectUrlsAtuais = [...urlsMidia, ...urlsVideo];
    abrirBuscaSePedido();
    return;
  }

  if (!catalogo) {
    pintarTopo(secao === "ritmo" || secao === "loja" ? secao : "", resto);
    conteudo.innerHTML = `
      <p class="aviso">Ainda não há catálogo neste aparelho.</p>
      <p>Conecte-se à internet uma vez e ative o
      <strong>Modo offline</strong> em Configurações para baixar os
      ritmos — depois o Povaria funciona sem sinal.</p>`;
    return;
  }

  let html;
  if (secao === "ritmo" && resto[0]) {
    html = renderRitmo(catalogo, resto[0], resto[1] || null);
  } else if (secao === "ritmo-detalhes" && resto[0]) {
    html = renderRitmoDetalhes(catalogo, resto[0]);
  } else if (secao === "profissional" && resto[0] && resto[1]) {
    html = renderProfissional(catalogo, resto[0], resto[1]);
  } else if (secao === "produto" && resto[0] && resto[1] && resto[2]) {
    html = renderProdutoDetalhe(catalogo, resto[0], resto[1], resto[2], resto[3] || null);
  } else if (secao === "loja-real" && resto[0]) {
    html = renderLojaReal(catalogo, resto[0]);
  } else if (secao === "loja" && resto[0] && resto[1]) {
    html = renderLoja(catalogo, resto[0], resto[1]);
  } else if (secao === "loja") {
    html = renderPaginaLoja(catalogo);
  } else if (secao === "favoritos") {
    html = renderFavoritos(catalogo);
  } else if (secao === "ritmos") {
    html = renderCatalogo(catalogo);
  } else if (secao === "instrumentos") {
    html = renderInstrumentos(catalogo);
  } else if (secao === "instrumento" && resto[0]) {
    html = renderInstrumento(catalogo, resto[0]);
  } else if (secao === "ficha" && resto[0] && resto[1]) {
    html = renderFicha(catalogo, resto[0], resto[1]);
  } else {
    html = renderHome(catalogo);
  }
  conteudo.innerHTML = html;
  pintarTopo(secao, resto);
  ligarBusca(conteudo, () => renderizar());
  ligarRitmo(conteudo, catalogo);
  ligarPaginaLoja(conteudo);
  window.scrollTo(0, 0);

  const urls = await aplicarMidias(conteudo, { offlineAtivo: offlineAtivo() });
  if (token !== tokenRender) {
    for (const url of urls) URL.revokeObjectURL(url);
    return;
  }
  objectUrlsAtuais = urls;
  // Abrir a Tela de Ritmo prepara câmera/áudio do zero (v0.30):
  // solta resíduo de stream/ponte da visita anterior e retoma o
  // AudioContext antes de ligar o player — a câmera em si só abre
  // no Gravar Vídeo.
  if (secao === "ritmo") {
    await prepararMidiaTelaRitmo();
    if (token !== tokenRender) return;
  }
  for (const secaoPlayer of conteudo.querySelectorAll("[data-player]")) {
    ligarPlayer(secaoPlayer);
  }
  abrirBuscaSePedido();
}

// ---------------------------------------------------------------------------
// Seleção de ritmos e download do pacote
// ---------------------------------------------------------------------------

let manifestoRemotoConhecido = null;

function slugsSelecionadosNaTela() {
  if ($("#selecao-todos").checked) return null;
  return [...document.querySelectorAll("#selecao-lista input:checked")].map(
    (input) => input.value,
  );
}

function atualizarEstimativa() {
  const linha = $("#selecao-estimativa");
  const manifesto = manifestoRemotoConhecido || manifestoLocal;
  if (!manifesto || !catalogo) {
    linha.textContent = "";
    return;
  }
  const selecionados = slugsSelecionadosNaTela();
  const desejados = selecionados
    ? midiasDoCatalogo(catalogo, selecionados)
    : null;
  const diff = diffManifestos(manifestoLocal, manifesto, desejados);
  const total = diff.bytesBaixar + diff.bytesManter;
  linha.textContent =
    `Pacote selecionado: ${formatarBytes(total)}` +
    (diff.bytesManter
      ? ` — ${formatarBytes(diff.bytesManter)} já estão no aparelho, baixar só ${formatarBytes(diff.bytesBaixar)}`
      : "");
}

async function abrirSelecao() {
  mostrarMensagem("");
  if (!catalogo) {
    if (!navigator.onLine) {
      mostrarMensagem(
        "Sem conexão e sem catálogo no aparelho: conecte-se uma vez para baixar.",
      );
      return;
    }
    try {
      catalogo = await aplicarCatalogoImportado(await baixarCatalogo());
      await renderizar();
    } catch {
      mostrarMensagem("Não consegui falar com o servidor para listar os ritmos.");
      return;
    }
  }

  // Manifesto remoto (JSON leve) só para estimar o tamanho; se falhar,
  // a estimativa usa o manifesto local.
  if (navigator.onLine) {
    try {
      manifestoRemotoConhecido = await buscarManifestoRemoto();
    } catch {
      manifestoRemotoConhecido = null;
    }
  }

  const jaSelecionados = estado?.ritmosSelecionados || null;
  $("#selecao-todos").checked = !jaSelecionados;
  $("#selecao-lista").innerHTML = lista(catalogo.ritmos)
    .map((ritmo) => {
      const marcado = !jaSelecionados || jaSelecionados.includes(ritmo.slug);
      return `<li><label>
        <input type="checkbox" value="${esc(ritmo.slug)}" ${marcado ? "checked" : ""}>
        ${esc(ritmo.nome)}
      </label></li>`;
    })
    .join("");
  for (const input of document.querySelectorAll(
    "#selecao-lista input, #selecao-todos",
  )) {
    input.addEventListener("change", atualizarEstimativa);
  }
  $("#selecao").hidden = false;
  atualizarEstimativa();
  $("#selecao").scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function fecharSelecao() {
  $("#selecao").hidden = true;
}

function pintarProgresso(progresso) {
  const caixa = $("#progresso");
  const barra = $("#progresso-barra");
  const texto = $("#progresso-texto");
  caixa.hidden = false;
  if (progresso.fase === "verificando") {
    texto.textContent = "Verificando a versão do pacote…";
    barra.removeAttribute("value");
  } else if (progresso.fase === "catalogo") {
    texto.textContent = "Baixando o catálogo…";
    barra.removeAttribute("value");
  } else if (progresso.fase === "baixando") {
    const { arquivosFeitos, arquivosTotal, bytesFeitos, bytesTotal } = progresso;
    barra.value = bytesTotal
      ? Math.min(100, Math.round((bytesFeitos / bytesTotal) * 100))
      : 100;
    texto.textContent = arquivosTotal
      ? `Baixando ${arquivosFeitos} de ${arquivosTotal} arquivos — ` +
        `${formatarBytes(Math.min(bytesFeitos, bytesTotal))} de ${formatarBytes(bytesTotal)}` +
        (progresso.arquivoAtual ? ` (${progresso.arquivoAtual})` : "")
      : "Tudo já estava no aparelho, nada para baixar.";
  } else if (progresso.fase === "removendo") {
    texto.textContent = "Removendo mídias que saíram do pacote…";
  } else if (progresso.fase === "concluido") {
    barra.value = 100;
    texto.textContent =
      `Pronto: ${progresso.arquivosTotal} arquivo(s) baixado(s)` +
      (progresso.reaproveitados
        ? `, ${progresso.reaproveitados} reaproveitado(s) do aparelho`
        : "") +
      (progresso.removidos ? `, ${progresso.removidos} removido(s)` : "") +
      ".";
  }
}

async function executarDownload(ritmosSelecionados) {
  mostrarMensagem("");
  fecharSelecao();
  $("#atualizacao").hidden = true;
  botaoOffline.disabled = true;
  controladorDownload = new AbortController();
  try {
    const resultado = await baixarPacote({
      ritmosSelecionados,
      signal: controladorDownload.signal,
      onProgress: pintarProgresso,
    });
    // Baixar o pacote não ressuscita ritmo apagado nem apaga o
    // importado: a camada e a marca valem sobre o baixado.
    catalogo = await aplicarCatalogoImportado(resultado.catalogo);
    await recarregarEstadoLocal();
    await renderizar();
    setTimeout(() => {
      $("#progresso").hidden = true;
    }, 4000);
  } catch (erro) {
    $("#progresso").hidden = true;
    if (erro?.name === "AbortError") {
      mostrarMensagem(
        "Download cancelado. O que já baixou ficou guardado e não será baixado de novo.",
        "info",
      );
    } else {
      mostrarMensagem(
        `Não consegui baixar o pacote (${erro?.message || erro}). ` +
          "Confira a conexão e tente de novo — o que já baixou não se perde.",
      );
    }
    await recarregarEstadoLocal();
  } finally {
    botaoOffline.disabled = false;
    controladorDownload = null;
  }
}

// ---------------------------------------------------------------------------
// Verificação de versão nova (rede só para isso)
// ---------------------------------------------------------------------------

async function verificarEOferecerAtualizacao({ silencioso = true } = {}) {
  if (!navigator.onLine || !temPacoteBaixado()) return;
  try {
    const resultado = await verificarAtualizacao();
    if (resultado.temNovaVersao) {
      $("#atualizacao-texto").textContent =
        `Há uma versão nova dos dados (${resultado.versaoRemota}` +
        (resultado.geradoEm
          ? `, de ${formatarData(resultado.geradoEm)}`
          : "") +
        `). Atualizar baixa só o que mudou: cerca de ` +
        `${formatarBytes(resultado.bytesEstimados)} em ` +
        `${resultado.arquivosNovos} arquivo(s).`;
      $("#atualizacao").hidden = false;
    } else if (!silencioso) {
      mostrarMensagem("Os dados já estão na versão mais recente.", "sucesso");
    }
  } catch {
    if (!silencioso) {
      mostrarMensagem("Não consegui verificar a versão agora.");
    }
  }
}

// ---------------------------------------------------------------------------
// Botões e eventos
// ---------------------------------------------------------------------------

botaoOffline.addEventListener("click", async () => {
  mostrarMensagem("");
  if (offlineAtivo()) {
    // Desligar volta ao modo online sem apagar o pacote baixado.
    estado = await definirOfflineAtivo(false);
    pintarCabecalho();
    await renderizar();
    return;
  }
  if (temPacoteBaixado()) {
    // Reativar é instantâneo: nada é baixado de novo. Se houver versão
    // nova, o aviso de atualização aparece à parte.
    estado = await definirOfflineAtivo(true);
    pintarCabecalho();
    await renderizar();
    verificarEOferecerAtualizacao();
    return;
  }
  await abrirSelecao();
});

$("#botao-baixar").addEventListener("click", () => {
  const selecionados = slugsSelecionadosNaTela();
  if (selecionados && !selecionados.length) {
    mostrarMensagem("Marque pelo menos um ritmo para baixar.");
    return;
  }
  executarDownload(selecionados);
});
$("#botao-fechar-selecao").addEventListener("click", fecharSelecao);
$("#botao-gerenciar").addEventListener("click", abrirSelecao);
$("#botao-cancelar").addEventListener("click", () =>
  controladorDownload?.abort(),
);
$("#botao-atualizar").addEventListener("click", () =>
  executarDownload(estado?.ritmosSelecionados ?? null),
);
$("#botao-verificar").addEventListener("click", () =>
  verificarEOferecerAtualizacao({ silencioso: false }),
);

// Grupos das Configurações colapsáveis (v0.25, pedido dele):
// tocar no título do grupo oculta/exibe o corpo dele; a escolha
// fica guardada no aparelho. De fábrica, todos abertos.
const CHAVE_CONFIG_GRUPOS_FECHADOS = "povaria:config-grupos-fechados";
function gruposConfigFechados() {
  try {
    const dados = JSON.parse(localStorage.getItem(CHAVE_CONFIG_GRUPOS_FECHADOS) || "[]");
    return Array.isArray(dados) ? dados.filter((x) => typeof x === "string") : [];
  } catch { return []; }
}
function pintarGruposConfig() {
  const fechados = gruposConfigFechados();
  for (const grupo of document.querySelectorAll("[data-config-grupo]")) {
    const aberto = !fechados.includes(grupo.dataset.configGrupo);
    const corpo = grupo.querySelector("[data-config-grupo-corpo]");
    const botao = grupo.querySelector("[data-config-grupo-botao]");
    const seta = grupo.querySelector("[data-config-grupo-seta]");
    if (corpo) corpo.hidden = !aberto;
    if (botao) botao.setAttribute("aria-expanded", String(aberto));
    if (seta) seta.textContent = aberto ? "▾" : "▸";
  }
}
for (const grupo of document.querySelectorAll("[data-config-grupo]")) {
  grupo.querySelector("[data-config-grupo-botao]")?.addEventListener("click", () => {
    const nome = grupo.dataset.configGrupo;
    const fechados = gruposConfigFechados();
    const novos = fechados.includes(nome)
      ? fechados.filter((x) => x !== nome)
      : [...fechados, nome];
    try {
      localStorage.setItem(CHAVE_CONFIG_GRUPOS_FECHADOS, JSON.stringify(novos));
    } catch { /* vale só nesta abertura */ }
    pintarGruposConfig();
  });
}
pintarGruposConfig();

// Permissões (v0.41, pedido dele): estado do microfone e da
// câmera quando o aparelho informa (navigator.permissions); os
// demais itens explicam o uso sem prometer estado que o app não
// tem como saber. Atualiza ao abrir as Configurações.
async function pintarPermissoes() {
  const rotulos = {
    granted: "Permitido",
    denied: "Negado",
    prompt: "Pergunta ao usar",
  };
  for (const [nome, item] of [
    ["microphone", "microfone"],
    ["camera", "camera"],
  ]) {
    const estado = document.querySelector(
      `[data-permissao="${item}"] [data-permissao-estado]`,
    );
    if (!estado) continue;
    try {
      const resultado = await navigator.permissions.query({ name: nome });
      estado.textContent = rotulos[resultado.state] || "Pergunta ao usar";
      resultado.onchange = () => {
        estado.textContent = rotulos[resultado.state] || "Pergunta ao usar";
      };
    } catch {
      estado.textContent = "Pergunta ao usar";
    }
  }
}

// Visualização padrão dos ritmos (Configurações)
function pintarVisualizacaoPadrao() {
  const atual = visualizacaoPadrao();
  for (const botao of document.querySelectorAll("[data-visualizacao-padrao]")) {
    const ativo = botao.dataset.visualizacaoPadrao === atual;
    botao.classList.toggle("ativo", ativo);
    botao.setAttribute("aria-pressed", String(ativo));
  }
}
for (const botao of document.querySelectorAll("[data-visualizacao-padrao]")) {
  botao.addEventListener("click", () => {
    definirVisualizacaoPadrao(botao.dataset.visualizacaoPadrao);
    pintarVisualizacaoPadrao();

  });
}
pintarVisualizacaoPadrao();

// Tempo limite para vídeo (Configurações), persistente no aparelho.
function pintarLimiteVideo() {
  const atual = limiteVideoSegundos();
  for (const botao of document.querySelectorAll("[data-video-limite]")) {
    const ativo = Number(botao.dataset.videoLimite) === atual;
    botao.classList.toggle("ativo", ativo);
    botao.setAttribute("aria-pressed", String(ativo));
  }
}
for (const botao of document.querySelectorAll("[data-video-limite]")) {
  botao.addEventListener("click", () => {
    definirLimiteVideo(Number(botao.dataset.videoLimite));
    pintarLimiteVideo();
  });
}
pintarLimiteVideo();

// Ajuste fino separado em áudio e vídeo (Configurações, v0.14):
// opções de 10, 100 ou 1000 ms, padrão 10 ms, persistentes.
function pintarAjusteFino() {
  const atualAudio = passoAjusteFinoAudioMs();
  for (const botao of document.querySelectorAll("[data-ajuste-fino-audio]")) {
    const ativo = Number(botao.dataset.ajusteFinoAudio) === atualAudio;
    botao.classList.toggle("ativo", ativo);
    botao.setAttribute("aria-pressed", String(ativo));
  }
  const atualVideo = passoAjusteFinoVideoMs();
  for (const botao of document.querySelectorAll("[data-ajuste-fino-video]")) {
    const ativo = Number(botao.dataset.ajusteFinoVideo) === atualVideo;
    botao.classList.toggle("ativo", ativo);
    botao.setAttribute("aria-pressed", String(ativo));
  }
}
for (const botao of document.querySelectorAll("[data-ajuste-fino-audio]")) {
  botao.addEventListener("click", () => {
    definirPassoAjusteFinoAudioMs(Number(botao.dataset.ajusteFinoAudio));
    pintarAjusteFino();
  });
}
for (const botao of document.querySelectorAll("[data-ajuste-fino-video]")) {
  botao.addEventListener("click", () => {
    definirPassoAjusteFinoVideoMs(Number(botao.dataset.ajusteFinoVideo));
    pintarAjusteFino();
  });
}
pintarAjusteFino();

// Valor padrão de ajuste + check "Aplicar ajuste padrão" (v0.15;
// 0 ms de fábrica nos dois desde a v0.32, sem sobrescrever valor
// já salvo): campo livre e check persistentes no aparelho.
function pintarAjustePadrao() {
  const campoAudio = document.querySelector("[data-ajuste-padrao-audio-valor]");
  const checkAudio = document.querySelector("[data-ajuste-padrao-audio-aplicar]");
  const campoVideo = document.querySelector("[data-ajuste-padrao-video-valor]");
  const checkVideo = document.querySelector("[data-ajuste-padrao-video-aplicar]");
  if (campoAudio) campoAudio.value = String(valorPadraoAjusteAudioMs());
  if (checkAudio) checkAudio.checked = aplicarPadraoAjusteAudio();
  if (campoVideo) campoVideo.value = String(valorPadraoAjusteVideoMs());
  if (checkVideo) checkVideo.checked = aplicarPadraoAjusteVideo();
}
for (const [seletor, definir] of [
  ["[data-ajuste-padrao-audio-valor]", definirValorPadraoAjusteAudioMs],
  ["[data-ajuste-padrao-video-valor]", definirValorPadraoAjusteVideoMs],
]) {
  document.querySelector(seletor)?.addEventListener("change", (evento) => {
    evento.target.value = String(definir(evento.target.value));
  });
}
for (const [seletor, definir] of [
  ["[data-ajuste-padrao-audio-aplicar]", definirAplicarPadraoAjusteAudio],
  ["[data-ajuste-padrao-video-aplicar]", definirAplicarPadraoAjusteVideo],
]) {
  document.querySelector(seletor)?.addEventListener("change", (evento) => {
    definir(evento.target.checked);
  });
}
pintarAjustePadrao();

// Detectar latência (v0.31, pedido dele): botão ao lado de cada
// campo "Valor padrão de ajuste (ms)". Mede a latência deste
// aparelho (cliques pelo alto-falante ouvidos pelo microfone,
// no caminho de captura de cada gravação) e grava o valor no
// campo, com o sinal da convenção dele (áudio negativo, vídeo
// positivo). Andamento em aviso com progresso e Cancelar;
// resultado também no texto abaixo do botão e na notificação
// padrão. Sem ouvir os cliques (fone conectado), nada é
// gravado. O valor continua editável na mão depois.
let medicaoLatenciaEmCurso = null;
async function medirLatenciaDoCampo(tipo) {
  if (medicaoLatenciaEmCurso) return;
  const botao = document.querySelector(`[data-detectar-latencia-${tipo}]`);
  const outro = document.querySelector(
    `[data-detectar-latencia-${tipo === "audio" ? "video" : "audio"}]`,
  );
  const estado = document.querySelector(`[data-latencia-${tipo}-estado]`);
  const controle = { cancelado: false };
  medicaoLatenciaEmCurso = controle;
  if (botao) { botao.disabled = true; botao.textContent = "Medindo…"; }
  if (outro) outro.disabled = true;
  if (estado) {
    estado.textContent =
      "Medindo… tire o fone de ouvido e suba o volume: o app vai tocar cliques e ouvir pelo microfone.";
  }
  const progresso = avisarProgresso("Medindo latência…", {
    aoCancelar: () => { controle.cancelado = true; },
  });
  try {
    const resultado = await detectarLatencia(tipo, contextoAudio(), {
      controle,
      aoAndamento: (fracao, texto) => {
        progresso.atualizar(fracao, texto);
        if (estado && texto) estado.textContent = texto;
      },
    });
    const definir = tipo === "audio"
      ? definirValorPadraoAjusteAudioMs
      : definirValorPadraoAjusteVideoMs;
    const gravado = definir(resultado.ajusteMs);
    pintarAjustePadrao();
    const rotulo = tipo === "audio" ? "áudio" : "vídeo";
    const mensagem =
      `Latência de ${rotulo} medida: ${resultado.latenciaMs} ms ` +
      `(${resultado.cliquesAchados} cliques, ${resultado.caminho}). ` +
      `Valor padrão de ajuste gravado: ${gravado} ms.`;
    if (estado) estado.textContent = mensagem;
    progresso.concluir(mensagem);
  } catch (erro) {
    const mensagem = erro?.message || "Não consegui medir a latência.";
    if (estado) estado.textContent = mensagem;
    if (erro?.codigo === "cancelado") progresso.falhar(mensagem, "info");
    else progresso.falhar(mensagem);
  } finally {
    medicaoLatenciaEmCurso = null;
    if (botao) { botao.disabled = false; botao.textContent = "Detectar latência"; }
    if (outro) outro.disabled = false;
  }
}
for (const tipo of ["audio", "video"]) {
  document
    .querySelector(`[data-detectar-latencia-${tipo}]`)
    ?.addEventListener("click", () => medirLatenciaDoCampo(tipo));
}

// Volume de entrada (áudio/vídeo) e câmera (v0.21), persistentes.
function pintarVolumeECamera() {
  const va = document.querySelector("[data-volume-entrada-audio]");
  const vv = document.querySelector("[data-volume-entrada-video]");
  if (va) va.value = String(volumeEntradaAudio());
  if (vv) vv.value = String(volumeEntradaVideo());
  const oa = document.querySelector("[data-volume-audio-valor]");
  const ov = document.querySelector("[data-volume-video-valor]");
  if (oa) oa.textContent = `${volumeEntradaAudio()}%`;
  if (ov) ov.textContent = `${volumeEntradaVideo()}%`;
  for (const botao of document.querySelectorAll("[data-camera-video]")) {
    const ativo = botao.dataset.cameraVideo === cameraVideo();
    botao.classList.toggle("ativo", ativo);
    botao.setAttribute("aria-pressed", String(ativo));
  }
}
document.querySelector("[data-volume-entrada-audio]")?.addEventListener("input", (e) => {
  definirVolumeEntradaAudio(e.target.value); pintarVolumeECamera();
});
document.querySelector("[data-volume-entrada-video]")?.addEventListener("input", (e) => {
  definirVolumeEntradaVideo(e.target.value); pintarVolumeECamera();
});
for (const botao of document.querySelectorAll("[data-camera-video]")) {
  botao.addEventListener("click", () => { definirCameraVideo(botao.dataset.cameraVideo); pintarVolumeECamera(); });
}
pintarVolumeECamera();

// Qualidade do vídeo (v0.27, pedido dele): resolução, espelhado
// e formato de compartilhamento — guardados no aparelho e
// aplicados na gravação (câmera, prévia/gravação espelhada e
// formato do arquivo novo).
function pintarQualidadeVideo() {
  for (const botao of document.querySelectorAll("[data-video-resolucao]")) {
    const ativo = botao.dataset.videoResolucao === resolucaoVideo();
    botao.classList.toggle("ativo", ativo);
    botao.setAttribute("aria-pressed", String(ativo));
  }
  for (const botao of document.querySelectorAll("[data-video-espelhado]")) {
    const ativo = (botao.dataset.videoEspelhado === "1") === espelharVideo();
    botao.classList.toggle("ativo", ativo);
    botao.setAttribute("aria-pressed", String(ativo));
  }
  for (const botao of document.querySelectorAll("[data-video-formato]")) {
    const ativo = botao.dataset.videoFormato === formatoCompartilhamentoVideo();
    botao.classList.toggle("ativo", ativo);
    botao.setAttribute("aria-pressed", String(ativo));
  }
}
for (const botao of document.querySelectorAll("[data-video-resolucao]")) {
  botao.addEventListener("click", () => {
    definirResolucaoVideo(botao.dataset.videoResolucao);
    pintarQualidadeVideo();
  });
}
for (const botao of document.querySelectorAll("[data-video-espelhado]")) {
  botao.addEventListener("click", () => {
    definirEspelharVideo(botao.dataset.videoEspelhado === "1");
    pintarQualidadeVideo();
  });
}
for (const botao of document.querySelectorAll("[data-video-formato]")) {
  botao.addEventListener("click", () => {
    definirFormatoCompartilhamentoVideo(botao.dataset.videoFormato);
    pintarQualidadeVideo();
  });
}
pintarQualidadeVideo();

// Ciclos máximos de loop ao exportar (v0.22), padrão 30.
function pintarCiclosMaximos() {
  const campo = document.querySelector("[data-ciclos-maximos-exportar]");
  if (campo) campo.value = String(ciclosMaximosExportar());
}
document.querySelector("[data-ciclos-maximos-exportar]")
  ?.addEventListener("change", (e) => {
    e.target.value = String(definirCiclosMaximosExportar(e.target.value));
  });
pintarCiclosMaximos();

// Loop ativo para novas faixas (v0.33, pedido dele):
// Configurações > Áudio, desligado de fábrica — faixa nova nasce
// com o seletor Loop desmarcado; ligado, nasce repetindo. Só vale
// para faixa nova, sem tocar nas existentes.
function pintarLoopNovasFaixas() {
  const check = document.querySelector("[data-loop-ativo-novas-faixas]");
  if (check) check.checked = loopAtivoNovasFaixas();
}
document.querySelector("[data-loop-ativo-novas-faixas]")
  ?.addEventListener("change", (e) => {
    definirLoopAtivoNovasFaixas(e.target.checked);
    pintarLoopNovasFaixas();
  });
pintarLoopNovasFaixas();

// Exibir Ajuste Fino (v0.35, pedido dele): Configurações > Áudio,
// desligado de fábrica — o bloco de ajuste fino fica oculto no
// detalhe da faixa; o botão Ajustar Áudio continua visível.
function pintarExibirAjusteFino() {
  const check = document.querySelector("[data-exibir-ajuste-fino]");
  if (check) check.checked = exibirAjusteFino();
}
document.querySelector("[data-exibir-ajuste-fino]")
  ?.addEventListener("change", (e) => {
    definirExibirAjusteFino(e.target.checked);
    pintarExibirAjusteFino();

// Manter tom ao alterar BPM (v0.48, alternativa nativa):
// Configurações > Áudio, ligado de fábrica nesta versão de teste;
// desligado volta o playbackRate (BPM e tom juntos). Vale na
// próxima abertura da Tela de Ritmo e ao trocar o BPM nela.
function pintarManterTomBpm() {
  const check = document.querySelector("[data-manter-tom-bpm]");
  if (check) check.checked = manterTomAoAlterarBpm();
}
document.querySelector("[data-manter-tom-bpm]")
  ?.addEventListener("change", (e) => {
    definirManterTomAoAlterarBpm(e.target.checked);
    pintarManterTomBpm();
  });
pintarManterTomBpm();
  });
pintarExibirAjusteFino();


// Metrônomo (v0.51, pedido dele): item próprio nas
// Configurações — ativo, volume e som do click das 4 bolinhas.
function pintarMetronomoConfig() {
  const ativo = document.querySelector("[data-metronomo-ativo]");
  if (ativo) ativo.checked = metronomoAtivo();
  const volume = document.querySelector("[data-metronomo-volume]");
  if (volume) volume.value = String(volumeMetronomo());
  const saida = document.querySelector("[data-metronomo-volume-valor]");
  if (saida) saida.textContent = `${volumeMetronomo()}%`;
  const som = document.querySelector("[data-metronomo-som]");
  if (som) som.value = somMetronomo();
}
document.querySelector("[data-metronomo-ativo]")
  ?.addEventListener("change", (e) => {
    definirMetronomoAtivo(e.target.checked);
    pintarMetronomoConfig();
  });
document.querySelector("[data-metronomo-volume]")
  ?.addEventListener("input", (e) => {
    definirVolumeMetronomo(e.target.value);
    pintarMetronomoConfig();
  });
document.querySelector("[data-metronomo-som]")
  ?.addEventListener("change", (e) => {
    definirSomMetronomo(e.target.value);
    pintarMetronomoConfig();
  });
pintarMetronomoConfig();

// Exportar áudio (v0.51, pedido dele): Configurações > Áudio >
// Exportar áudio — qualidade 64/128/192 kbps e fade in/out com
// ativo/inativo e duração, aplicados no MP3 gerado.
function pintarExportarAudioConfig() {
  for (const botao of document.querySelectorAll("[data-exportar-qualidade]")) {
    const ativo = Number(botao.dataset.exportarQualidade) === qualidadeExportarAudio();
    botao.classList.toggle("ativo", ativo);
    botao.setAttribute("aria-pressed", String(ativo));
  }
  const fadeIn = fadeInExportarAudio();
  const fadeOut = fadeOutExportarAudio();
  const ci = document.querySelector("[data-exportar-fade-in-ativo]");
  const vi = document.querySelector("[data-exportar-fade-in-valor]");
  const co = document.querySelector("[data-exportar-fade-out-ativo]");
  const vo = document.querySelector("[data-exportar-fade-out-valor]");
  if (ci) ci.checked = fadeIn.ativo;
  if (vi) vi.value = String(fadeIn.segundos);
  if (co) co.checked = fadeOut.ativo;
  if (vo) vo.value = String(fadeOut.segundos);
}
for (const botao of document.querySelectorAll("[data-exportar-qualidade]")) {
  botao.addEventListener("click", () => {
    definirQualidadeExportarAudio(botao.dataset.exportarQualidade);
    pintarExportarAudioConfig();
  });
}
function ligarFadeExportar(ativoSel, valorSel, definir, ler) {
  const ativo = document.querySelector(ativoSel);
  const valor = document.querySelector(valorSel);
  ativo?.addEventListener("change", () => {
    definir(ativo.checked, ler().segundos);
    pintarExportarAudioConfig();
  });
  valor?.addEventListener("change", () => {
    definir(ler().ativo, valor.value);
    pintarExportarAudioConfig();
  });
}
ligarFadeExportar(
  "[data-exportar-fade-in-ativo]", "[data-exportar-fade-in-valor]",
  definirFadeInExportarAudio, fadeInExportarAudio,
);
ligarFadeExportar(
  "[data-exportar-fade-out-ativo]", "[data-exportar-fade-out-valor]",
  definirFadeOutExportarAudio, fadeOutExportarAudio,
);
pintarExportarAudioConfig();

// Microfone padrão (Configurações, v0.16): "usar o que estiver
// conectado" ou "usar sempre o do aparelho nativo", e — quando o
// aparelho expõe mais de um microfone identificável — escolher um
// específico pelo nome. Vale para gravar faixa e vídeo.
function pintarMicrofonePadrao() {
  const escolha = modoMicrofonePadrao();
  for (const botao of document.querySelectorAll("[data-microfone-modo]")) {
    const ativo = botao.dataset.microfoneModo === escolha.tipo;
    botao.classList.toggle("ativo", ativo);
    botao.setAttribute("aria-pressed", String(ativo));
  }
  for (const botao of document.querySelectorAll("[data-microfone-especifico]")) {
    const ativo =
      escolha.tipo === "especifico" &&
      botao.dataset.microfoneEspecifico === escolha.deviceId;
    botao.classList.toggle("ativo", ativo);
    botao.setAttribute("aria-pressed", String(ativo));
  }
}
for (const botao of document.querySelectorAll("[data-microfone-modo]")) {
  botao.addEventListener("click", () => {
    definirMicrofonePadrao(botao.dataset.microfoneModo);
    pintarMicrofonePadrao();
  });
}
async function detectarMicrofones({ pedirPermissao = false } = {}) {
  const listaEl = document.querySelector("[data-microfone-lista]");
  const nota = document.querySelector("[data-microfone-nota]");
  if (!listaEl) return;
  let microfones = await listarMicrofones();
  const semNomes = !microfones.length || microfones.every((m) => !m.rotulo);
  if (pedirPermissao && semNomes && navigator.mediaDevices?.getUserMedia) {
    // Sem permissão já concedida os nomes vêm vazios: pede uma vez
    // (toque da pessoa em "Detectar"), solta na hora e lista de novo.
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      for (const trilha of stream.getTracks()) trilha.stop();
      microfones = await listarMicrofones();
    } catch {
      if (nota) {
        nota.textContent =
          "Permissão de microfone negada: sem ela o aparelho não mostra os nomes. " +
          "A escolha acima continua valendo, com o padrão do aparelho como reserva.";
      }
      return;
    }
  }
  if (!microfones.length) {
    listaEl.innerHTML = "";
    if (nota) {
      nota.textContent =
        "O aparelho não expôs microfones identificáveis aqui. " +
        "A escolha acima continua valendo: sem identificação, a gravação usa o padrão do aparelho.";
    }
    pintarMicrofonePadrao();
    return;
  }
  const seloTipo = { nativo: "nativo", conectado: "conectado", desconhecido: "detectado" };
  listaEl.innerHTML = microfones
    .map(
      (m, i) => `<button type="button" data-microfone-especifico="${esc(m.deviceId)}"
        aria-pressed="false">
        <span>${esc(m.rotulo || `Microfone ${i + 1}`)}</span>
        <span class="microfone-selo">${seloTipo[m.tipo] || "detectado"}</span>
      </button>`,
    )
    .join("");
  for (const botao of listaEl.querySelectorAll("[data-microfone-especifico]")) {
    botao.addEventListener("click", () => {
      definirMicrofonePadrao("especifico", botao.dataset.microfoneEspecifico);
      pintarMicrofonePadrao();
    });
  }
  if (nota) {
    nota.textContent = microfones.some((m) => !m.rotulo)
      ? "Alguns nomes vieram genéricos do aparelho. Toque num microfone para usá-lo sempre, ou volte para uma das opções acima."
      : "Toque num microfone para usá-lo sempre, ou volte para uma das opções acima.";
  }
  pintarMicrofonePadrao();
}
document
  .querySelector("[data-microfone-detectar]")
  ?.addEventListener("click", () => detectarMicrofones({ pedirPermissao: true }));
pintarMicrofonePadrao();
detectarMicrofones();

// Tema Claro/Escuro (Configurações), persistente no aparelho.
// Padrão: claro — a paleta flat colorida aparece inteira; o escuro
// mantém as mesmas cores chapadas sobre fundo marrom/roxo escuro.
const CHAVE_TEMA = "povaria:tema";
function temaAtual() {
  try {
    return localStorage.getItem(CHAVE_TEMA) === "escuro" ? "escuro" : "claro";
  } catch {
    return "claro";
  }
}
function aplicarTema(tema) {
  document.documentElement.dataset.tema = tema;
  try {
    localStorage.setItem(CHAVE_TEMA, tema);
  } catch {
    // Sem persistência o tema vale só nesta abertura.
  }
  for (const botao of document.querySelectorAll("[data-tema-opcao]")) {
    const ativo = botao.dataset.temaOpcao === tema;
    botao.classList.toggle("ativo", ativo);
    botao.setAttribute("aria-pressed", String(ativo));
  }
}
for (const botao of document.querySelectorAll("[data-tema-opcao]")) {
  botao.addEventListener("click", () => aplicarTema(botao.dataset.temaOpcao));
}
aplicarTema(temaAtual());

// Modo desenvolvedor (v0.26): grupo nas Configurações só com o
// modo ativo; Tema em slide de thumbnails (v0.27, 8 paletas);
// Importar Ritmo / Variação por zip, com erro mostrado na tela
// e no aviso.
function pintarGrupoDesenvolvedor() {
  pintarGrupoDesenvolvedorLista();
  pintarPaleta();
}
function pintarGrupoDesenvolvedorLista() {
  const opcao = document.querySelector("[data-config-opcao-dev]");
  if (opcao) opcao.hidden = !modoDesenvolvedorAtivo();
}
// Thumbnail de cada tema: miniatura do app na paleta (barra,
// fundo, linhas de texto e botão de destaque), em slide
// deslizável; tocar aplica na hora.
function montarTemasSlide() {
  const trilho = document.querySelector("[data-temas-slide]");
  if (!trilho || trilho.dataset.montado) return;
  trilho.dataset.montado = "1";
  trilho.innerHTML = PALETAS_TEMA.map((paleta) => {
    const a = paleta.amostras;
    return `<button type="button" class="tema-thumbnail"
        data-paleta-opcao="${esc(paleta.slug)}" aria-pressed="false"
        aria-label="Aplicar o tema ${esc(paleta.nome)}">
      <span class="tema-mini" aria-hidden="true" style="background:${a.fundo}">
        <span class="tema-mini-barra" style="background:${a.barra}"></span>
        <span class="tema-mini-corpo">
          <span class="tema-mini-linha" style="background:${a.texto}"></span>
          <span class="tema-mini-linha curta" style="background:${a.texto};opacity:.55"></span>
          <span class="tema-mini-botao" style="background:${a.destaque}"></span>
        </span>
      </span>
      <span class="tema-thumbnail-nome">${esc(paleta.nome)}
        <span class="selo-exemplo" data-tema-atual hidden>Atual</span></span>
    </button>`;
  }).join("");
  for (const botao of trilho.querySelectorAll("[data-paleta-opcao]")) {
    botao.addEventListener("click", () => {
      aplicarPaleta(botao.dataset.paletaOpcao);
      pintarPaleta();
    });
  }
}
function pintarPaleta() {
  montarTemasSlide();
  const atual = paletaAtual();
  for (const botao of document.querySelectorAll("[data-paleta-opcao]")) {
    const ativo = botao.dataset.paletaOpcao === atual;
    botao.classList.toggle("ativo", ativo);
    botao.setAttribute("aria-pressed", String(ativo));
    const seloAtual = botao.querySelector("[data-tema-atual]");
    if (seloAtual) seloAtual.hidden = !ativo;
  }
}
aplicarPaleta(paletaAtual());
pintarGrupoDesenvolvedor();

async function importarArquivoDesenvolvedor(arquivo, tipoEsperado) {
  const resultado = document.querySelector("[data-importar-resultado]");
  const mostrar = (texto, erro = false) => {
    if (resultado) {
      resultado.hidden = false;
      resultado.textContent = texto;
      resultado.classList.toggle("importar-erro", erro);
    }
    // Notificação padrão sempre (v0.28, pedido dele): sucesso
    // ou erro aparece no aviso que some sozinho, além da caixa
    // de resultado detalhada.
    avisar(texto, erro ? "erro" : "sucesso", null, { forcar: true });
  };
  try {
    const resumo = await importarZipPovaria(arquivo, tipoEsperado, catalogo);
    // Recarrega o catálogo com a camada importada (e a marca de
    // Apagar Ritmos, se ativa: só o importado volta) e redesenha.
    await recarregarCatalogo();
    pintarNotificacoes();
    const detalhe = resumo.formato === "povaria-ritmo"
      ? `Ritmo "${resumo.ritmoNome}" ${resumo.ritmoAtualizado ? "atualizado" : "adicionado"}`
      : `Variação ${resumo.variacoes.join(", ")} do ritmo "${resumo.ritmoNome}" importada`;
    mostrar(
      `${detalhe}` +
      (resumo.faixasImportadas
        ? `, com ${resumo.faixasImportadas} faixa(s) adicionada(s).`
        : "."),
    );
  } catch (erro) {
    mostrar(erro?.message || String(erro), true);
  }
}
for (const [seletor, tipo] of [
  ["[data-importar-ritmo]", "povaria-ritmo"],
  ["[data-importar-variacao]", "povaria-variacao"],
]) {
  document.querySelector(seletor)?.addEventListener("change", async (evento) => {
    const arquivo = evento.target.files?.[0];
    evento.target.value = "";
    if (arquivo) await importarArquivoDesenvolvedor(arquivo, tipo);
  });
}
// Importar no aparelho (v0.27): o seletor de arquivo dentro do
// WebView não abria/não devolvia o zip, então o botão chama a
// ponte nativa PovariaNativo.escolherArquivo(tipo), que abre o
// seletor do Android e devolve o conteúdo no evento
// "povaria-arquivo". Sem a ponte (navegador), cai para o input
// de arquivo comum.
for (const [seletorBotao, seletorInput, tipo] of [
  ["[data-importar-ritmo-botao]", "[data-importar-ritmo]", "povaria-ritmo"],
  ["[data-importar-variacao-botao]", "[data-importar-variacao]", "povaria-variacao"],
]) {
  document.querySelector(seletorBotao)?.addEventListener("click", () => {
    const ponte = globalThis.PovariaNativo;
    if (ponte?.escolherArquivo) {
      try {
        ponte.escolherArquivo(tipo);
        return;
      } catch { /* cai para o input abaixo */ }
    }
    document.querySelector(seletorInput)?.click();
  });
}
window.addEventListener("povaria-arquivo", async (evento) => {
  const detalhe = evento.detail || {};
  const tipo = detalhe.tipo === "povaria-variacao"
    ? "povaria-variacao" : "povaria-ritmo";
  const resultado = document.querySelector("[data-importar-resultado]");
  const mostrarResultado = (texto, erro = false) => {
    if (resultado) {
      resultado.hidden = false;
      resultado.textContent = texto;
      resultado.classList.toggle("importar-erro", erro);
    }
    avisar(texto, erro ? "erro" : "info", null, { forcar: true });
  };
  if (detalhe.cancelado) {
    mostrarResultado("Importação cancelada — nenhum arquivo escolhido.");
    return;
  }
  if (detalhe.erro || !detalhe.base64) {
    mostrarResultado(
      `Não consegui ler o arquivo escolhido${detalhe.erro ? `: ${detalhe.erro}` : "."}`,
      true,
    );
    return;
  }
  try {
    const bin = atob(detalhe.base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const arquivo = new Blob([bytes], { type: "application/zip" });
    arquivo.name = detalhe.nome || "povaria.zip";
    await importarArquivoDesenvolvedor(arquivo, tipo);
  } catch (erro) {
    mostrarResultado(
      `Não consegui ler o arquivo escolhido: ${erro?.message || erro}`,
      true,
    );
  }
});


// Scripts do desenvolvedor (v0.54, pedido dele): Detectar BPM
// de um arquivo saiu do painel Ações e mora aqui. Mede a
// pulsação do arquivo escolhido; não altera nenhum loop.
{
  const entrada = document.querySelector("[data-detectar-bpm-entrada]");
  document.querySelector("[data-detectar-bpm-arquivo]")
    ?.addEventListener("click", () => entrada?.click());
  entrada?.addEventListener("change", async () => {
    const arquivo = entrada.files?.[0];
    entrada.value = "";
    if (!arquivo) return;
    const resultado = document.querySelector(
      "[data-detectar-bpm-arquivo-resultado]");
    const mostrar = (texto, erro = false) => {
      if (resultado) {
        resultado.hidden = false;
        resultado.textContent = texto;
        resultado.classList.toggle("importar-erro", erro);
      }
      avisar(texto, erro ? "erro" : "sucesso", null, { forcar: true });
    };
    try {
      const ctx = contextoAudio();
      if (!ctx) throw new Error("áudio não disponível neste aparelho");
      const buffer = await ctx.decodeAudioData(await arquivo.arrayBuffer());
      const r = detectarBpmDoBuffer(buffer, { modo: "livre" });
      const rivais = r.candidatos.slice(1, 4)
        .map((c) => `${c.bpm.toFixed(1)} BPM`).join(", ");
      mostrar(
        `BPM detectado no arquivo "${arquivo.name}": ` +
        `${r.bpm.toFixed(1)} BPM (confiança ${r.confiancaRotulo}, ` +
        `${Math.round(r.confianca * 100)}%).` +
        (rivais ? ` Candidatos rivais: ${rivais}.` : "") +
        (r.avisos.length ? ` ${r.avisos.join(" ")}` : ""));
    } catch (erro) {
      mostrar(`Não consegui detectar o BPM: ${erro?.message || erro}.`, true);
    }
  });
}

// Limpeza do modo desenvolvedor (v0.30, pedido dele): Limpar
// Cache e Apagar Ritmos, com confirmação em janela por cima
// (diálogo claro do que some, sem volta) e notificação padrão ao
// concluir. As telas refletem na hora, sem reiniciar o app.
function repintarConfiguracoes() {
  pintarGruposConfig();
  pintarVisualizacaoPadrao();
  pintarLimiteVideo();
  pintarAjusteFino();
  pintarAjustePadrao();
  pintarVolumeECamera();
  pintarQualidadeVideo();
  pintarCiclosMaximos();
  pintarMicrofonePadrao();
  aplicarTema(temaAtual());
  aplicarPaleta(paletaAtual());
  pintarGrupoDesenvolvedor();
  pintarCabecalho();
  pintarNotificacoes();
}

const LIMPEZAS_DESENVOLVEDOR = {
  cache: {
    titulo: "Limpar Cache?",
    confirmar: "Limpar tudo",
    texto:
      "Apaga tudo que o app criou neste aparelho, em todo o tempo:\n" +
      "• catálogo baixado, modo offline e mídias em cache;\n" +
      "• faixas gravadas, vídeos e áudios exportados registrados em Arquivos;\n" +
      "• ritmos e variações importados;\n" +
      "• favoritos, perfil, notificações vistas e todas as preferências (tema, ajustes, microfone, modo desenvolvedor).\n\n" +
      "O app volta como na primeira abertura, com os ritmos de fábrica — inclusive o tour de boas-vindas na próxima abertura. " +
      "Arquivos já salvos em Downloads NÃO são apagados. Não dá para desfazer.",
    sucesso:
      "Cache limpo: o app voltou como na primeira abertura, com os ritmos de fábrica. Arquivos em Downloads continuam lá.",
    executar: () => limparCacheDoAparelho(),
    baixarSeOnline: true,
  },
  ritmos: {
    titulo: "Apagar Ritmos?",
    confirmar: "Apagar mesmo",
    texto:
      "Apaga do app todos os dados de ritmo: ritmos, variações, loops e informações — incluindo os importados por zip e o pacote offline baixado. Os favoritos de variação também somem.\n\n" +
      "Home, busca e Favoritos ficam vazios até você importar um zip de ritmo (traz só ele). Para voltar aos ritmos de fábrica, use Limpar Cache — que apaga também gravações registradas e preferências.\n\n" +
      "Suas faixas, vídeos, áudios exportados, preferências e arquivos em Downloads continuam. Não dá para desfazer.",
    sucesso:
      "Ritmos apagados: Home, Ritmos, busca e Favoritos estão vazios. Importe um zip de ritmo ou use Limpar Cache para voltar aos de fábrica.",
    executar: () => apagarRitmosDoAparelho(),
    baixarSeOnline: false,
  },
};
let limpezaPendente = null;
let limpezaEmCurso = false;

function fecharConfirmacaoLimpeza() {
  const janela = document.querySelector("[data-confirmacao-limpeza]");
  if (janela) janela.hidden = true;
  limpezaPendente = null;
}
function abrirConfirmacaoLimpeza(tipo) {
  const limpeza = LIMPEZAS_DESENVOLVEDOR[tipo];
  const janela = document.querySelector("[data-confirmacao-limpeza]");
  if (!limpeza || !janela || limpezaEmCurso) return;
  limpezaPendente = tipo;
  janela.querySelector("[data-confirmacao-titulo]").textContent = limpeza.titulo;
  janela.querySelector("[data-confirmacao-texto]").textContent = limpeza.texto;
  const confirmar = janela.querySelector("[data-confirmacao-confirmar]");
  confirmar.textContent = limpeza.confirmar;
  confirmar.disabled = false;
  janela.querySelector("[data-confirmacao-cancelar]").disabled = false;
  janela.hidden = false;
  // Foco no Cancelar: ação destrutiva não nasce selecionada.
  janela.querySelector("[data-confirmacao-cancelar]")?.focus?.();
}
async function executarLimpezaConfirmada() {
  const tipo = limpezaPendente;
  const limpeza = LIMPEZAS_DESENVOLVEDOR[tipo];
  if (!limpeza || limpezaEmCurso) return;
  limpezaEmCurso = true;
  const janela = document.querySelector("[data-confirmacao-limpeza]");
  const confirmar = janela?.querySelector("[data-confirmacao-confirmar]");
  if (confirmar) {
    confirmar.disabled = true;
    confirmar.textContent = "Apagando…";
  }
  const cancelar = janela?.querySelector("[data-confirmacao-cancelar]");
  if (cancelar) cancelar.disabled = true;
  // Nada continua tocando, baixando ou salvando por cima da
  // limpeza: loop para, download cancela e tarefas em background
  // (salvar vídeo/exportar áudio) são canceladas pelo aviso.
  pararTodosPlayers();
  fecharTour({ marcarFeito: false });
  controladorDownload?.abort();
  for (const botao of document.querySelectorAll("[data-aviso-cancelar]")) {
    botao.click();
  }
  let erroLimpeza = null;
  try {
    await limpeza.executar();
  } catch (erro) {
    erroLimpeza = erro;
  }
  // Estado em memória zerado e telas repintadas na hora.
  estado = null;
  manifestoLocal = null;
  manifestoRemotoConhecido = null;
  fecharSelecao();
  $("#progresso").hidden = true;
  $("#atualizacao").hidden = true;
  const listaMicrofones = document.querySelector("[data-microfone-lista]");
  if (listaMicrofones && tipo === "cache") listaMicrofones.innerHTML = "";
  const notaMicrofone = document.querySelector("[data-microfone-nota]");
  if (notaMicrofone && tipo === "cache") notaMicrofone.textContent = "";
  const resultadoImportar = document.querySelector("[data-importar-resultado]");
  if (resultadoImportar && tipo === "cache") resultadoImportar.hidden = true;
  try {
    await recarregarEstadoLocal();
    await recarregarCatalogo({ baixarSeOnline: limpeza.baixarSeOnline });
    repintarConfiguracoes();
    await renderizar();
    repintarConfiguracoes();
    // Pintar os padrões grava tema/paleta/espelho de novo; o
    // Limpar Cache termina com o armazenamento local vazio.
    if (tipo === "cache") limparPreferenciasLocais();
  } catch (erro) {
    erroLimpeza = erroLimpeza || erro;
  } finally {
    // A janela nunca fica presa em "Apagando…", mesmo se a
    // repintura falhar: fecha e libera para tentar de novo.
    fecharConfirmacaoLimpeza();
    limpezaEmCurso = false;
  }
  const resultado = document.querySelector("[data-limpeza-resultado]");
  if (erroLimpeza) {
    const texto =
      `A limpeza não terminou (${erroLimpeza?.message || erroLimpeza}). ` +
      "Confira o que restou e tente de novo.";
    if (resultado) {
      resultado.hidden = false;
      resultado.textContent = texto;
      resultado.classList.add("importar-erro");
    }
    avisar(texto, "erro", null, { forcar: true });
    return;
  }
  if (resultado) {
    resultado.hidden = false;
    resultado.textContent = limpeza.sucesso;
    resultado.classList.remove("importar-erro");
  }
  avisar(limpeza.sucesso, "sucesso", null, { forcar: true });
}
document.querySelector("[data-limpar-cache]")
  ?.addEventListener("click", () => abrirConfirmacaoLimpeza("cache"));
document.querySelector("[data-apagar-ritmos]")
  ?.addEventListener("click", () => abrirConfirmacaoLimpeza("ritmos"));
document.querySelector("[data-confirmacao-confirmar]")
  ?.addEventListener("click", executarLimpezaConfirmada);
document.querySelector("[data-confirmacao-cancelar]")
  ?.addEventListener("click", () => {
    if (!limpezaEmCurso) fecharConfirmacaoLimpeza();
  });
document.querySelector("[data-confirmacao-fechar]")
  ?.addEventListener("click", () => {
    if (!limpezaEmCurso) fecharConfirmacaoLimpeza();
  });
document.querySelector("[data-confirmacao-limpeza]")
  ?.addEventListener("click", (evento) => {
    if (evento.target === evento.currentTarget && !limpezaEmCurso) {
      fecharConfirmacaoLimpeza();
    }
  });
document.addEventListener("keydown", (evento) => {
  if (evento.key === "Escape" && !limpezaEmCurso &&
      !document.querySelector("[data-confirmacao-limpeza]")?.hidden) {
    fecharConfirmacaoLimpeza();
  }
});

// Sino de notificações na barra superior: contador de notícias e
// alertas ativos; tocar abre a lista.
function pintarNotificacoes() {
  // Sino vetorial (SVG) de tamanho fixo: a imagem ilustrada quebrava
  // a barra superior no aparelho (quadrado roxo recortado em círculo
  // + contador sobreposto), então saiu de vez na v0.12.
  const total = notificacoesNaoVistas(catalogo).length;
  const seloNotificacoes = $("#selo-notificacoes");
  if (seloNotificacoes) {
    seloNotificacoes.hidden = total === 0;
    seloNotificacoes.textContent = total ? String(total) : "";
  }
  const botao = $("#botao-notificacoes");
  if (botao) {
    botao.setAttribute(
      "aria-label",
      total ? `Notificações (${total} nova${total > 1 ? "s" : ""})` : "Notificações",
    );
  }
}
$("#botao-notificacoes")?.addEventListener("click", () => {
  location.hash = "#/notificacoes";
});

// Busca atrás da lupa (v0.40, pedido dele): o campo não fica
// visível o tempo inteiro em tela nenhuma. A lupa no topo abre e
// fecha o campo de busca da tela atual (Home,
// Instrumentos, Loja, Arquivos); numa tela sem busca, leva
// para a Home já com o campo aberto.
const botaoBusca = $("#botao-busca");
function alternarBusca(abrir = null) {
  const caixas = [...document.querySelectorAll("#conteudo [data-busca-caixa]")];
  if (!caixas.length) return false;
  const mostrar = abrir ?? caixas[0].hidden;
  for (const caixa of caixas) caixa.hidden = !mostrar;
  botaoBusca?.setAttribute("aria-expanded", String(mostrar));
  if (mostrar) caixas[0].querySelector("input")?.focus?.();
  return true;
}
function abrirBuscaSePedido() {
  try {
    if (sessionStorage.getItem("povaria:abrir-busca") === "1") {
      sessionStorage.removeItem("povaria:abrir-busca");
      alternarBusca(true);
    }
  } catch { /* sem sessionStorage, a lupa abre na tela */ }
}
botaoBusca?.addEventListener("click", () => {
  if (alternarBusca()) return;
  try { sessionStorage.setItem("povaria:abrir-busca", "1"); } catch { /* idem */ }
  location.hash = "#/";
});

window.addEventListener("hashchange", renderizar);
// Arquivo salvo em background com Meus Arquivos aberto: recarrega
// a tela preservando aba e busca, para o arquivo novo aparecer.
window.addEventListener("povaria:arquivo-salvo", async () => {
  const rota = location.hash.replace(/^#\/?/, "");
  if (rota !== "meus-arquivos" && rota !== "meus-videos") return;
  const aba = document.querySelector("[data-arquivos-aba].ativo")?.dataset.arquivosAba;
  const busca = document.querySelector("[data-arquivos-busca]")?.value || "";
  await renderizar();
  if (aba) document.querySelector(`[data-arquivos-aba="${aba}"]`)?.click();
  const campo = document.querySelector("[data-arquivos-busca]");
  if (campo && busca) {
    const caixa = campo.closest("[data-busca-caixa]");
    if (caixa) caixa.hidden = false;
    campo.value = busca;
    campo.dispatchEvent(new Event("input", { bubbles: true }));
  }
});
window.addEventListener("online", () => {
  pintarCabecalho();
  verificarEOferecerAtualizacao();
});
window.addEventListener("offline", pintarCabecalho);


// Menu superior (v0.42): o botão do topo é link para a tela de
// menus (#/menu), na lógica do Instagram — sem dropdown.

// ---------------------------------------------------------------------------
// Tour de boas-vindas (primeira abertura + botões na Ajuda)
// ---------------------------------------------------------------------------

async function navegarParaTour(rota) {
  if (location.hash === rota) return;
  manterTourNaProximaRenderizacao = true;
  location.hash = rota;
  for (let tentativa = 0; tentativa < 50; tentativa++) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    if (!manterTourNaProximaRenderizacao) break;
  }
}

async function abrirTour(trecho = "completo") {
  const primeiroRitmo = lista(catalogo?.ritmos)[0];
  const primeiroInstrumento = instrumentosVisiveis(catalogo)[0];
  if (!primeiroRitmo) return;
  await iniciarTour({
    trecho,
    ritmoSlug: primeiroRitmo.slug,
    instrumentoSlug: primeiroInstrumento?.slug,
    navegar: navegarParaTour,
  });
}

// ---------------------------------------------------------------------------
// Abertura
// ---------------------------------------------------------------------------


// Splash screen (v0.41, pedido dele): logo, montagem com as
// imagens dos ritmos e slogan, ao abrir o app. Sai sozinha em
// cerca de 1,4 s ou ao tocar; o tour de boas-vindas só começa
// depois dela.
async function mostrarSplash() {
  const splash = document.querySelector("[data-splash]");
  if (!splash) return;
  try {
    await aplicarMidias(document.querySelector(".appbar"), { offlineAtivo: offlineAtivo() });
    await aplicarMidias(splash, { offlineAtivo: offlineAtivo() });
  } catch { /* sem imagem, a splash segue com logo e slogan */ }
  await new Promise((resolve) => {
    const sair = () => { clearTimeout(tempo); resolve(); };
    const tempo = setTimeout(sair, 1400);
    splash.addEventListener("click", sair, { once: true });
  });
  splash.classList.add("splash-saindo");
  await new Promise((resolve) => setTimeout(resolve, 250));
  splash.remove();
}

async function iniciar() {
  // Selo já na primeira pintura, antes do IndexedDB responder.
  selo.hidden = !offlineAtivoEspelhado();

  if ("serviceWorker" in navigator) {
    try {
      await navigator.serviceWorker.register("service-worker.js");
    } catch {
      // Sem service worker o app ainda funciona; só não fica instalável
      // nem guarda o app shell (exige HTTPS ou localhost).
    }
  }

  await recarregarEstadoLocal();
  // Build de teste em arquivo único: catálogo embutido no próprio
  // HTML, sem depender de fetch nem de servidor. Camada importada
  // (v0.26) e marca de Apagar Ritmos (v0.30) sobre a base.
  // Primeira abertura online sem catálogo: busca só o catálogo
  // (leve). Mídia só baixa quando a pessoa ativa o "Navegar
  // offline" — ou, no modo online, conforme ela ouve/vê (o
  // service worker guarda a cópia).
  await recarregarCatalogo({ baixarSeOnline: true });

  await renderizar();
  pintarCabecalho();
  await mostrarSplash();
  verificarEOferecerAtualizacao();
  // Tour ativo só na primeira abertura: ao concluir ou pular, fica
  // inativo e só volta pelo botão Tour Ritmos da Ajuda.
  if (tourBoasVindasPendente() && catalogo) {
    await abrirTour("completo");
  }
}

iniciar();
