// Teste executando o artefato final (povaria-teste.html) em jsdom,
// com WebAudio, getUserMedia, MediaRecorder e AudioWorklet
// simulados: v0.15 — valor padrão de ajuste áudio −390 ms / vídeo
// 260 ms com check "Aplicar ajuste padrão" persistente, faixa nova
// nascendo com o padrão (e com 0 com o check desligado), etapa do
// vídeo abrindo em 260 e refinável, salvar vídeo fechando a janela
// e mostrando só aviso + progresso + cancelar (cancelar interrompe
// sem salvar; terminar exibe na lista), captura via AudioWorklet
// com fallback ScriptProcessor, notificações redesenhadas com
// swipe, regressão.
// Uso: node frontend/testes/teste-v15.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(
  "/home/hatch/workspace/jongo-site-tools/package.json",
);
const { JSDOM } = require("jsdom");
const { indexedDB, IDBKeyRange } = require("fake-indexeddb");

const html = readFileSync(
  "/home/hatch/workspace/your_files/app-povaria-teste-offline/povaria-teste.html",
  "utf8",
);

let ok = 0;
const falhas = [];
function checar(nome, condicao) {
  if (condicao) { ok += 1; console.log(`ok - ${nome}`); }
  else { falhas.push(nome); console.log(`FALHOU - ${nome}`); }
}
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

async function semearFaixa() {
  const pcm = new Int16Array(192000);
  pcm[1000] = 20000;
  await new Promise((resolve, reject) => {
    const pedido = indexedDB.open("povaria", 1);
    pedido.onupgradeneeded = () => pedido.result.createObjectStore("kv");
    pedido.onsuccess = () => {
      const tx = pedido.result.transaction("kv", "readwrite");
      tx.objectStore("kv").put([{
        id: "faixa-teste", nome: "Minha faixa teste",
        criadaEm: "2026-12-18T00:00:00.000Z", nivel: 0.9,
        pcm, sampleRate: 48000, ciclos: 1, duracaoCiclo: 4, ajusteMs: 0,
      }], "faixas:jongo:jongo-toque-de-referencia");
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    };
    pedido.onerror = () => reject(pedido.error);
  });
}
async function lerFaixas() {
  return new Promise((resolve, reject) => {
    const pedido = indexedDB.open("povaria", 1);
    pedido.onsuccess = () => {
      const tx = pedido.result.transaction("kv", "readonly");
      const get = tx.objectStore("kv").get("faixas:jongo:jongo-toque-de-referencia");
      get.onsuccess = () => resolve(get.result || []);
      get.onerror = () => reject(get.error);
    };
    pedido.onerror = () => reject(pedido.error);
  });
}

function instalarSimulados(window, registro, { worklet = true } = {}) {
  class ParamSimulado {
    constructor(valor = 1) { this.value = valor; }
    setTargetAtTime(alvo) { this.value = alvo; }
  }
  class BufferSimulado {
    constructor(canal, amostras, sampleRate) {
      this.numberOfChannels = canal;
      this.length = amostras;
      this.sampleRate = sampleRate;
      this.duration = amostras / sampleRate;
      this._dados = Array.from({ length: canal }, () => new Float32Array(amostras));
    }
    getChannelData(c) { return this._dados[c]; }
    copyToChannel(origem, c) { this._dados[c].set(origem.subarray(0, this.length)); }
  }
  class FonteSimulada {
    constructor() {
      this.buffer = null; this.loop = false; this.loopStart = 0; this.loopEnd = 0;
      this.playbackRate = new ParamSimulado(1);
      this.inicios = []; this.paradas = 0; this.ligacoes = [];
      registro.fontes.push(this);
    }
    connect(destino) { this.ligacoes.push(destino); }
    disconnect() {}
    start(quando = 0, deslocamento = 0) { this.inicios.push({ quando, deslocamento }); }
    stop() { this.paradas += 1; }
  }
  class GanhoSimulado {
    constructor() { this.gain = new ParamSimulado(1); this.ligacoes = []; registro.ganhos.push(this); }
    connect(destino) { this.ligacoes.push(destino); }
    disconnect(destino) {
      this.ligacoes = destino ? this.ligacoes.filter((d) => d !== destino) : [];
    }
  }
  class ContextoSimulado {
    constructor(opcoes) {
      registro.opcoesContexto = opcoes;
      this.currentTime = 100;
      this.sampleRate = 48000;
      this.state = "running";
      this.outputLatency = 0.01;
      this.baseLatency = 0.005;
      this.destination = { tipo: "alto-falante" };
      if (worklet) {
        this.audioWorklet = {
          addModule: async (url) => { registro.modulosWorklet.push(url); },
        };
      }
      registro.contexto = this;
    }
    async resume() { this.state = "running"; }
    createGain() { return new GanhoSimulado(); }
    createBufferSource() { return new FonteSimulada(); }
    createBuffer(canal, amostras, sampleRate) {
      return new BufferSimulado(canal, amostras, sampleRate);
    }
    createDelay(maximo) {
      const atraso = {
        maximo, delayTime: new ParamSimulado(0), ligacoes: [],
        connect(d) { this.ligacoes.push(d); }, disconnect() {},
      };
      registro.atrasos.push(atraso);
      return atraso;
    }
    async decodeAudioData(bytes) {
      const duracao = bytes.byteLength > 50000 ? 4.004 : 2.5;
      return new BufferSimulado(2, Math.round(duracao * this.sampleRate), this.sampleRate);
    }
    createMediaStreamSource(stream) {
      const fonte = { stream, ligacoes: [], connect(d) { this.ligacoes.push(d); }, disconnect() {} };
      registro.fontesMic.push(fonte);
      return fonte;
    }
    createMediaElementSource(elemento) {
      const fonte = { elemento, ligacoes: [], connect(d) { this.ligacoes.push(d); }, disconnect() {} };
      registro.fontesElemento.push(fonte);
      return fonte;
    }
    createMediaStreamDestination() {
      const destino = {
        stream: {
          getAudioTracks: () => [{ kind: "audio", origem: "mixer" }],
          getTracks: () => [{ kind: "audio", origem: "mixer" }],
        },
      };
      registro.destinosGravacao.push(destino);
      return destino;
    }
    createScriptProcessor(tamanho, canaisEntrada, canaisSaida) {
      const processador = {
        tamanho, canaisEntrada, canaisSaida, onaudioprocess: null,
        connect() {}, disconnect() {},
        empurrar(canais, playbackTime) {
          this.onaudioprocess?.({
            inputBuffer: {
              numberOfChannels: canais.length,
              getChannelData: (c) => canais[c],
            },
            playbackTime,
          });
        },
      };
      registro.processador = processador;
      return processador;
    }
  }
  window.AudioContext = ContextoSimulado;

  if (worklet) {
    window.AudioWorkletNode = class {
      constructor(ctx, nome, opcoes) {
        this.nome = nome;
        this.opcoes = opcoes || {};
        this.port = { onmessage: null, close() { this.fechada = true; } };
        registro.workletNos.push(this);
      }
      connect() {}
      disconnect() {}
      empurrar(canais, tempo) {
        this.port.onmessage?.({ data: { canais, tempo } });
      }
    };
  }

  window.MediaStream = class {
    constructor(trilhas = []) { this.trilhas = trilhas; }
    getTracks() { return this.trilhas; }
    getVideoTracks() { return this.trilhas.filter((t) => t.kind === "video"); }
    getAudioTracks() { return this.trilhas.filter((t) => t.kind === "audio"); }
  };

  window.MediaRecorder = class {
    static isTypeSupported(mime) {
      return mime.startsWith("video/webm") || mime.startsWith("audio/webm");
    }
    constructor(stream, opcoes) {
      this.stream = stream;
      this.opcoes = opcoes || {};
      this.mimeType = opcoes?.mimeType || "video/webm";
      this.state = "inactive";
      registro.recorders.push(this);
    }
    start() { this.state = "recording"; }
    stop() {
      this.state = "inactive";
      const conteudo = this.mimeType.startsWith("audio")
        ? "loop-simulado"
        : "video-simulado";
      this.ondataavailable?.({ data: new window.Blob([conteudo], { type: this.mimeType }) });
      this.onstop?.();
    }
  };

  window.HTMLVideoElement.prototype.captureStream = function () {
    registro.capturas.push(this);
    return new window.MediaStream([{ kind: "video", origem: "captureStream" }]);
  };
}

function criarDom(url, { tourFeito = false, erros = [], worklet = true } = {}) {
  const registro = {
    fontes: [], ganhos: [], fontesMic: [], fontesElemento: [],
    recorders: [], pedidosMidia: [], atrasos: [], downloads: [],
    blobs: new Map(), destinosGravacao: [], capturas: [],
    workletNos: [], modulosWorklet: [], processador: null,
  };
  const dom = new JSDOM(html, {
    url,
    runScripts: "dangerously",
    pretendToBeVisual: true,
    beforeParse(window) {
      window.addEventListener("error", (e) => erros.push(String(e.message)));
      const tocando = new WeakSet();
      Object.defineProperty(window.HTMLMediaElement.prototype, "paused", {
        configurable: true,
        get() { return !tocando.has(this); },
      });
      window.HTMLMediaElement.prototype.play = function () {
        tocando.add(this);
        this.dispatchEvent(new window.Event("play"));
        if (!this.hasAttribute("controls") && !this.hasAttribute("autoplay")) {
          setTimeout(() => this.dispatchEvent(new window.Event("ended")), 60);
        }
        return Promise.resolve();
      };
      window.HTMLMediaElement.prototype.pause = function () {
        tocando.delete(this);
        this.dispatchEvent(new window.Event("pause"));
      };
      window.scrollTo = () => {};
      let contadorBlob = 0;
      window.URL.createObjectURL = (blob) => {
        const urlBlob = `blob:simulado-${++contadorBlob}`;
        registro.blobs.set(urlBlob, blob);
        return urlBlob;
      };
      window.URL.revokeObjectURL = () => {};
      window.HTMLAnchorElement.prototype.click = function () {
        if (this.download) {
          registro.downloads.push({ nome: this.download, href: this.href });
        }
      };
      window.indexedDB = indexedDB;
      window.IDBKeyRange = IDBKeyRange;
      instalarSimulados(window, registro, { worklet });
      try {
        if (tourFeito) window.localStorage.setItem("povaria:tour-boas-vindas", "feito");
      } catch { /* segue */ }
      Object.defineProperty(window.navigator, "mediaDevices", {
        configurable: true,
        value: {
          getUserMedia: async (pedido) => {
            registro.pedidosMidia.push(pedido);
            const trilhas = [];
            if (pedido.video) trilhas.push({ kind: "video", stop() {} });
            if (pedido.audio) {
              trilhas.push({
                kind: "audio",
                stop() {},
                getSettings: () => ({ latency: 0.02, channelCount: 2, sampleRate: 48000 }),
              });
            }
            return {
              getTracks: () => trilhas,
              getVideoTracks: () => trilhas.filter((t) => t.kind === "video"),
              getAudioTracks: () => trilhas.filter((t) => t.kind === "audio"),
            };
          },
        },
      });
    },
  });
  return { dom, window: dom.window, document: dom.window.document, registro };
}

await semearFaixa();
const erros = [];
const { window, document, registro } = criarDom("https://povaria.local/", { erros });
await esperar(900);
document.querySelector("[data-tour-pular]")?.click();
await esperar(150);

// --- Versão 0.15 + sino regressão ---
window.location.hash = "#/versao";
await esperar(400);
checar("Versão atual 0.15-teste no topo do histórico",
  document.querySelector("[data-versao-atual]")?.textContent === "0.15-teste" &&
  document.querySelector(".lista-atualizacoes li strong")?.textContent === "v0.15-teste");
checar("sino SVG único com contador 8",
  document.querySelectorAll("#botao-notificacoes svg").length === 1 &&
  document.querySelector("#selo-notificacoes")?.textContent === "8");

// --- Configurações: valor padrão −390/260 + checks ---
window.location.hash = "#/configuracoes";
await esperar(400);
const campoPadraoAudio = document.querySelector("[data-ajuste-padrao-audio-valor]");
const checkPadraoAudio = document.querySelector("[data-ajuste-padrao-audio-aplicar]");
const campoPadraoVideo = document.querySelector("[data-ajuste-padrao-video-valor]");
const checkPadraoVideo = document.querySelector("[data-ajuste-padrao-video-aplicar]");
checar("campos padrão −390 (áudio) e 260 (vídeo), checks ligados",
  campoPadraoAudio?.value === "-390" &&
  campoPadraoVideo?.value === "260" &&
  checkPadraoAudio?.checked === true &&
  checkPadraoVideo?.checked === true &&
  document.body.textContent.includes("Valor padrão de ajuste (ms)") &&
  document.body.textContent.includes("Aplicar ajuste padrão"));
// Passo de vídeo 100 ms para refinar na etapa.
document.querySelector("[data-ajuste-fino-video='100']")?.click();
await esperar(100);
// Campo livre persiste (troca e volta ao −390 dele).
campoPadraoAudio.value = "-400";
campoPadraoAudio.dispatchEvent(new window.Event("change", { bubbles: true }));
await esperar(50);
checar("campo livre de áudio persiste",
  window.localStorage.getItem("povaria:ajuste-padrao-audio-ms") === "-400");
campoPadraoAudio.value = "-390";
campoPadraoAudio.dispatchEvent(new window.Event("change", { bubbles: true }));
campoPadraoVideo.value = "260";
campoPadraoVideo.dispatchEvent(new window.Event("change", { bubbles: true }));
await esperar(50);
checar("valores padrão gravados −390/260",
  window.localStorage.getItem("povaria:ajuste-padrao-audio-ms") === "-390" &&
  window.localStorage.getItem("povaria:ajuste-padrao-video-ms") === "260");

// --- Faixa nova nasce com −390 (check ligado), captura worklet ---
window.location.hash = "#/ritmo/jongo";
await esperar(1000);
let secaoPlayer = document.querySelector("[data-player]");
let motor = secaoPlayer?.__motor;
document.querySelector("[data-tocar]")?.click();
await esperar(600);
let ctx = registro.contexto;
ctx.currentTime = motor.inicio + 1;
document.querySelector("[data-adicionar-faixa]")?.click();
await esperar(600);
const pedidoFaixa = registro.pedidosMidia.at(-1);
checar("captura sem processamento, 48 kHz, 16 bits e estéreo pedidos",
  pedidoFaixa?.audio?.echoCancellation === false &&
  pedidoFaixa?.audio?.noiseSuppression === false &&
  pedidoFaixa?.audio?.autoGainControl === false &&
  pedidoFaixa?.audio?.sampleRate?.ideal === 48000 &&
  pedidoFaixa?.audio?.sampleSize?.ideal === 16 &&
  pedidoFaixa?.audio?.channelCount?.ideal === 2);
checar("captura via AudioWorklet (módulo embutido, sem ScriptProcessor)",
  registro.modulosWorklet.length === 1 &&
  registro.workletNos.length === 1 &&
  registro.workletNos[0].nome === "povaria-captura" &&
  registro.workletNos[0].opcoes.channelInterpretation === "discrete" &&
  registro.processador === null);
const inicioCaptura = motor.inicio + 4 - 0.03;
const blocoEsq = new Float32Array(128);
const blocoDir = new Float32Array(128);
blocoEsq[0] = 0.25;
blocoDir[0] = 0.125;
registro.workletNos[0].empurrar([blocoEsq, blocoDir], inicioCaptura);
ctx.currentTime = motor.inicio + 8;
await esperar(300);
document.querySelector("[data-gravacao-parar]")?.click();
await esperar(500);
checar("parar a faixa para o loop e avisa o ajuste padrão aplicado",
  motor.tocando === false &&
  !document.querySelector("[data-gravacao-nome]")?.hidden &&
  document.querySelector("[data-gravacao-status]")?.textContent
    .includes("Ajuste padrão de -390 ms aplicado"));
document.querySelector("[data-gravacao-nome-campo]").value = "Faixa padrao";
document.querySelector("[data-gravacao-nome]")?.dispatchEvent(
  new window.Event("submit", { bubbles: true, cancelable: true }));
await esperar(700);
let faixas = await lerFaixas();
const faixaPadrao = faixas.find((f) => f.nome === "Faixa padrao");
let pico = 0;
for (const v of faixaPadrao?.pcm || []) pico = Math.max(pico, Math.abs(v));
checar("faixa nasce com ajuste −390, estéreo, pico com headroom sem clipar",
  faixaPadrao?.ajusteMs === -390 &&
  faixaPadrao?.canais === 2 &&
  faixaPadrao?.pcm?.length === 192000 * 2 &&
  pico > 30000 && pico <= 32767 &&
  Math.abs(faixaPadrao.pcm[0] - pico) < 2);
const linhaPadrao = document.querySelector(
  `[data-faixa-id='${faixaPadrao?.id}']`);
linhaPadrao?.querySelector("[data-info-instrumento]")?.click();
await esperar(100);
checar("detalhe da faixa mostra −390 ms (refinável/salvável)",
  linhaPadrao?.querySelector("[data-ajuste-valor]")?.textContent === "-390 ms" &&
  Boolean(linhaPadrao?.querySelector("[data-ajuste-salvar]")));

// --- Check desligado: faixa nova nasce com 0 ---
window.location.hash = "#/configuracoes";
await esperar(400);
const checkAudio2 = document.querySelector("[data-ajuste-padrao-audio-aplicar]");
checkAudio2.checked = false;
checkAudio2.dispatchEvent(new window.Event("change", { bubbles: true }));
await esperar(50);
checar("check de áudio desligado persiste",
  window.localStorage.getItem("povaria:ajuste-padrao-audio-aplicar") === "0");
window.location.hash = "#/ritmo/jongo";
await esperar(1000);
secaoPlayer = document.querySelector("[data-player]");
motor = secaoPlayer?.__motor;
ctx = registro.contexto;
document.querySelector("[data-tocar]")?.click();
await esperar(600);
ctx.currentTime = motor.inicio + 1;
document.querySelector("[data-adicionar-faixa]")?.click();
await esperar(600);
const inicioCaptura2 = motor.inicio + 4 - 0.03;
const bloco2 = new Float32Array(128);
bloco2[0] = 0.5;
registro.workletNos.at(-1).empurrar(
  [bloco2, new Float32Array(128)], inicioCaptura2);
ctx.currentTime = motor.inicio + 8;
await esperar(300);
document.querySelector("[data-gravacao-parar]")?.click();
await esperar(500);
document.querySelector("[data-gravacao-nome-campo]").value = "Faixa sem padrao";
document.querySelector("[data-gravacao-nome]")?.dispatchEvent(
  new window.Event("submit", { bubbles: true, cancelable: true }));
await esperar(700);
faixas = await lerFaixas();
checar("com o check desligado, faixa nova nasce com ajuste 0",
  faixas.find((f) => f.nome === "Faixa sem padrao")?.ajusteMs === 0);

// --- Vídeo: etapa abre em 260, refinável; salvar/cancelar ---
document.querySelector("[data-gravar-video]")?.click();
await esperar(700);
ctx.currentTime += 10;
await esperar(500);
ctx.currentTime += 3;
document.querySelector("[data-video-parar]")?.click();
await esperar(800);
const caixaAjuste = document.querySelector("[data-video-ajuste]");
checar("etapa do vídeo abre já com o padrão de 260 ms",
  Boolean(caixaAjuste) && !caixaAjuste.hidden &&
  document.querySelector("[data-video-ajuste-valor]")?.textContent === "260 ms" &&
  motor.tocando === false);
document.querySelector("[data-video-ajuste-mais]")?.click();
await esperar(100);
checar("ajuste fino refina a partir do padrão (260 + 100 = 360 ms)",
  document.querySelector("[data-video-ajuste-valor]")?.textContent === "360 ms");
document.querySelector("[data-video-nome-campo]").value = "Vídeo padrao";
// Salvar: fecha a janela, fica só aviso + progresso + cancelar.
document.querySelector("[data-video-nome-form] .botao-gravar-salvar")?.click();
await esperar(250);
const caixaSalvando = document.querySelector("[data-video-salvando]");
const painelVideo = document.querySelector("[data-video-painel]");
checar("salvar fecha a janela e mostra só aviso, progresso e cancelar",
  caixaAjuste.hidden &&
  Boolean(caixaSalvando) && !caixaSalvando.hidden &&
  painelVideo.classList.contains("salvando") &&
  caixaSalvando.textContent.includes("Salvando o vídeo") &&
  document.querySelector("[data-video-salvando-progresso]")?.max === 100 &&
  Boolean(document.querySelector("[data-video-salvando-cancelar]")));
// Cancelar interrompe sem salvar e volta para a etapa.
document.querySelector("[data-video-salvando-cancelar]")?.click();
await esperar(800);
checar("cancelar interrompe, não salva e volta para a etapa de ajuste",
  caixaSalvando.hidden &&
  !painelVideo.classList.contains("salvando") &&
  !caixaAjuste.hidden &&
  document.querySelector("[data-video-status]")?.textContent
    .includes("Salvamento cancelado") &&
  !document.querySelector("[data-videos-ritmo] [data-video-item]"));
// Salvar de novo, até o fim: aviso fecha e vídeo aparece na lista.
document.querySelector("[data-video-nome-form] .botao-gravar-salvar")?.click();
let itemVideo = null;
for (let i = 0; i < 30; i++) {
  await esperar(300);
  itemVideo = document.querySelector("[data-videos-ritmo] [data-video-item]");
  if (itemVideo) break;
}
const fonteLoopRemix = registro.fontes.at(-1);
checar("terminar fecha o aviso, exibe o vídeo na lista, loop atrasado 360 ms",
  Boolean(itemVideo) &&
  caixaSalvando.hidden &&
  caixaAjuste.hidden &&
  document.querySelector("[data-video-status]")?.textContent
    .includes("salvo em Meus Vídeos") &&
  Math.abs(fonteLoopRemix.inicios.at(-1).quando - ctx.currentTime - 0.36) < 1e-9 &&
  fonteLoopRemix.inicios.at(-1).deslocamento === 0);

// --- Exportar Áudio regressão ---
await motor.carregar();
for (const canal of motor.canais) {
  if (!canal.buffer || canal.faixaId) continue;
  const dados = canal.buffer.getChannelData(0);
  for (let i = 0; i < dados.length; i++) {
    dados[i] = 0.4 * Math.sin((2 * Math.PI * 220 * i) / canal.buffer.sampleRate);
  }
}
document.querySelector("[data-exportar-ciclos]").value = "1";
document.querySelector("[data-exportar-audio]")?.click();
for (let i = 0; i < 40; i++) {
  await esperar(250);
  if (document.querySelector("[data-exportar-status]")?.textContent.includes("MP3 exportado")) break;
}
checar("Exportar Áudio gera MP3 para download",
  registro.downloads.some((d) => d.nome.endsWith(".mp3")) &&
  document.querySelector("[data-exportar-status]")?.textContent.includes("MP3 exportado"));

// --- Notificações redesenhadas, swipe mantido ---
window.location.hash = "#/notificacoes";
await esperar(600);
const itens = document.querySelectorAll("[data-notificacao]");
const css = document.querySelector("style").textContent;
checar("notificações redesenhadas: capa, título, resumo, ponto de nova",
  itens.length === 8 &&
  document.querySelectorAll(".notificacao-titulo").length === 8 &&
  document.querySelectorAll(".notificacao-resumo").length === 8 &&
  document.querySelectorAll(".notificacao-ponto").length === 8 &&
  document.querySelectorAll(".notificacao-capa").length > 0 &&
  Boolean(document.querySelector(".notificacoes-limpar")) &&
  !document.querySelector("[data-notificacao-apagar]") &&
  css.includes(".notificacao-ponto") &&
  css.includes("inset 4px 0 0 var(--amarelo)") &&
  css.includes("-webkit-line-clamp: 2") &&
  document.querySelector("#selo-notificacoes").hidden === true);
function arrastar(item, dx) {
  const disparar = (tipo, x, y = 100) => {
    const evento = new window.MouseEvent(tipo, { bubbles: true, cancelable: true });
    Object.defineProperty(evento, "clientX", { value: x });
    Object.defineProperty(evento, "clientY", { value: y });
    Object.defineProperty(evento, "pointerId", { value: 1 });
    item.dispatchEvent(evento);
  };
  disparar("pointerdown", 300);
  disparar("pointermove", 300 + dx);
  disparar("pointerup", 300 + dx);
}
arrastar(itens[0], -30);
await esperar(300);
checar("arrasto curto não apaga e volta ao lugar",
  document.querySelectorAll("[data-notificacao]").length === 8 &&
  !itens[0].querySelector("[data-notificacao-conteudo]").style.transform);
const slugApagada = itens[0].dataset.notificacao;
arrastar(itens[0], -200);
await esperar(600);
checar("arrastar para a esquerda apaga a notificação",
  document.querySelectorAll("[data-notificacao]").length === 7 &&
  !document.querySelector(`[data-notificacao="${slugApagada}"]`) &&
  JSON.parse(window.localStorage.getItem("povaria:notificacoes-apagadas")).includes(slugApagada));
document.querySelector("[data-notificacoes-limpar]")?.click();
await esperar(600);
checar("Limpar todas continua funcionando",
  document.querySelectorAll("[data-notificacao]").length === 0);

// --- Regressão loop/mute/stop ---
window.location.hash = "#/ritmo/jongo";
await esperar(900);
const motor2 = document.querySelector("[data-player]")?.__motor;
document.querySelector("[data-tocar]")?.click();
await esperar(600);
const paradasAntes = registro.fontes.reduce((s, f) => s + f.paradas, 0);
document.querySelector("[data-mudo]")?.click();
await esperar(100);
checar("loop toca e mute não para fonte",
  motor2.tocando === true &&
  registro.fontes.reduce((s, f) => s + f.paradas, 0) === paradasAntes);
document.querySelector("[data-tocar]")?.click();
await esperar(200);
checar("pause para o loop", motor2.tocando === false);

// --- file:// sem AudioWorklet: fallback ScriptProcessor ---
const errosFile = [];
const file = criarDom("file:///android_asset/povaria-teste.html",
  { tourFeito: true, erros: errosFile, worklet: false });
await esperar(900);
checar("file:// home renderiza e sino SVG",
  Boolean(file.document.querySelector("[data-painel-noticias]")) &&
  file.document.querySelectorAll("#botao-notificacoes svg").length === 1);
file.window.location.hash = "#/ritmo/jongo";
await esperar(1000);
const motorFile = file.document.querySelector("[data-player]")?.__motor;
file.document.querySelector("[data-tocar]")?.click();
await esperar(600);
const ctxFile = file.registro.contexto;
ctxFile.currentTime = motorFile.inicio + 1;
file.document.querySelector("[data-adicionar-faixa]")?.click();
await esperar(600);
checar("sem AudioWorklet, captura cai para ScriptProcessor 4096 estéreo",
  file.registro.workletNos.length === 0 &&
  file.registro.processador?.tamanho === 4096 &&
  file.registro.processador?.canaisEntrada === 2);

checar("sem erros de JS", erros.length === 0 && errosFile.length === 0);
checar("sem código vazado", !document.body.textContent.includes("export function"));
console.log(`\n${ok} checagens OK, ${falhas.length} falhas`);
if (falhas.length) { console.log("FALHAS:", falhas.join("; ")); process.exit(1); }
process.exit(0);
