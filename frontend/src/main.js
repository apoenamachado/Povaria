// Povaria — ponto de entrada do PWA offline-first.
//
// Fluxo: lê sempre primeiro do aparelho (IndexedDB + Cache Storage). A
// rede entra só para (a) a primeira carga do catálogo, (b) verificar se
// há versão nova do pacote e (c) baixar o que mudou quando a pessoa
// ativa/atualiza o "Navegar offline".

import { renderCatalogo, ligarBusca } from "./modules/catalogo/catalogo.js";
import { renderFicha, renderInstrumento } from "./modules/fichas/fichas.js";
import { ligarPlayer } from "./modules/player/player.js";
import { renderRitmo } from "./modules/ritmo/ritmo.js";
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
import { esc, formatarBytes, formatarData, lista } from "./shared/util.js";

const $ = (seletor) => document.querySelector(seletor);
const conteudo = $("#conteudo");
const botaoOffline = $("#botao-offline");
const selo = $("#selo-offline");
const estadoLinha = $("#estado-linha");
const mensagem = $("#mensagem");

let catalogo = null;
let estado = null;
let manifestoLocal = null;
let objectUrlsAtuais = [];
let tokenRender = 0;
let controladorDownload = null;

// ---------------------------------------------------------------------------
// Estado e cabeçalho
// ---------------------------------------------------------------------------

function offlineAtivo() {
  return Boolean(estado?.offlineAtivo);
}

function temPacoteBaixado() {
  return Boolean(estado?.baixadoEm && manifestoLocal);
}

function mostrarMensagem(texto) {
  mensagem.textContent = texto || "";
  mensagem.hidden = !texto;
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
}

async function recarregarEstadoLocal() {
  [estado, manifestoLocal] = await Promise.all([
    lerEstado(),
    lerManifestoLocal(),
  ]);
  pintarCabecalho();
}

// ---------------------------------------------------------------------------
// Telas (roteador por hash, sempre dos dados locais)
// ---------------------------------------------------------------------------

async function renderizar() {
  const token = ++tokenRender;
  for (const url of objectUrlsAtuais) URL.revokeObjectURL(url);
  objectUrlsAtuais = [];

  if (!catalogo) {
    conteudo.innerHTML = `
      <p class="aviso">Ainda não há catálogo neste aparelho.</p>
      <p>Conecte-se à internet uma vez e toque em
      <strong>Navegar offline</strong> para baixar os ritmos — depois o
      Povaria funciona sem sinal.</p>`;
    return;
  }

  const rota = location.hash.replace(/^#\/?/, "");
  const [secao, ...resto] = rota.split("/").map(decodeURIComponent);
  let html;
  if (secao === "ritmo" && resto[0]) {
    html = renderRitmo(catalogo, resto[0]);
  } else if (secao === "instrumento" && resto[0]) {
    html = renderInstrumento(catalogo, resto[0]);
  } else if (secao === "ficha" && resto[0] && resto[1]) {
    html = renderFicha(catalogo, resto[0], resto[1]);
  } else {
    html = renderCatalogo(catalogo);
  }
  conteudo.innerHTML = html;
  ligarBusca(conteudo);

  const urls = await aplicarMidias(conteudo, { offlineAtivo: offlineAtivo() });
  if (token !== tokenRender) {
    for (const url of urls) URL.revokeObjectURL(url);
    return;
  }
  objectUrlsAtuais = urls;
  for (const secaoPlayer of conteudo.querySelectorAll("[data-player]")) {
    ligarPlayer(secaoPlayer);
  }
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
      catalogo = await baixarCatalogo();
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
    catalogo = resultado.catalogo;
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
      mostrarMensagem("Os dados já estão na versão mais recente.");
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

window.addEventListener("hashchange", renderizar);
window.addEventListener("online", () => {
  pintarCabecalho();
  verificarEOferecerAtualizacao();
});
window.addEventListener("offline", pintarCabecalho);

// ---------------------------------------------------------------------------
// Abertura
// ---------------------------------------------------------------------------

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
  catalogo = await lerCatalogoLocal();

  if (!catalogo && navigator.onLine) {
    // Primeira abertura online: busca só o catálogo (leve). Mídia só
    // baixa quando a pessoa ativa o "Navegar offline" — ou, no modo
    // online, conforme ela ouve/vê (o service worker guarda a cópia).
    try {
      catalogo = await baixarCatalogo();
    } catch {
      catalogo = null;
    }
  }

  await renderizar();
  pintarCabecalho();
  verificarEOferecerAtualizacao();
}

iniciar();
