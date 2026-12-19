// Teste executando o artefato final (povaria-teste.html) em jsdom,
// com WebAudio, getUserMedia/enumerateDevices, MediaRecorder e
// AudioWorklet simulados: v0.16 — Microfone padrão nas
// Configurações (conectado/nativo/específico detectado, deviceId
// exato nas capturas de faixa e vídeo, persistência), sistema
// central de avisos (toast) substituindo mensagens de
// salvar/erro/deletar, contador de ciclos com 4 luzes verdes ao
// lado do Play (acendem 1-2-3-4, zeram no ciclo, apagam na
// pausa), regressão (ajustes padrão, salvar vídeo com progresso,
// exportar, notificações, tour/sino).
// Uso: node frontend/testes/teste-v16.mjs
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
          enumerateDevices: async () => [
            { kind: "audioinput", deviceId: "default", groupId: "g1",
              label: "Default - Microfone interno do aparelho" },
            { kind: "audioinput", deviceId: "mic-nativo", groupId: "g1",
              label: "Microfone interno do aparelho" },
            { kind: "audioinput", deviceId: "mic-bt", groupId: "g2",
              label: "Fone Bluetooth Galaxy Buds" },
            { kind: "audioinput", deviceId: "mic-usb", groupId: "g3",
              label: "USB Audio Device" },
            { kind: "videoinput", deviceId: "cam", groupId: "g4",
              label: "Câmera frontal" },
          ],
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
const textosAvisos = () =>
  [...document.querySelectorAll("[data-aviso-central]")].map((a) => a.textContent);
const temAviso = (trecho, tipo) =>
  [...document.querySelectorAll("[data-aviso-central]")].some(
    (a) => a.textContent.includes(trecho) && (!tipo || a.dataset.tipo === tipo));

// --- Versão 0.16 + sino regressão ---
window.location.hash = "#/versao";
await esperar(400);
checar("Versão atual 0.16-teste no topo do histórico",
  document.querySelector("[data-versao-atual]")?.textContent === "0.16-teste" &&
  document.querySelector(".lista-atualizacoes li strong")?.textContent === "v0.16-teste");
checar("sino SVG único com contador 8",
  document.querySelectorAll("#botao-notificacoes svg").length === 1 &&
  document.querySelector("#selo-notificacoes")?.textContent === "8");

// --- Configurações: Microfone padrão + ajustes padrão regressão ---
window.location.hash = "#/configuracoes";
await esperar(500);
checar("Microfone padrão: conectado (fábrica) e nativo, conectado ativo",
  document.body.textContent.includes("Microfone padrão") &&
  document.body.textContent.includes("Usar o que estiver conectado") &&
  document.body.textContent.includes("Usar sempre o do aparelho nativo") &&
  document.querySelector("[data-microfone-modo='conectado']")?.classList.contains("ativo") &&
  !document.querySelector("[data-microfone-modo='nativo']")?.classList.contains("ativo"));
checar("ajustes padrão −390/260 seguem nas Configurações",
  document.querySelector("[data-ajuste-padrao-audio-valor]")?.value === "-390" &&
  document.querySelector("[data-ajuste-padrao-video-valor]")?.value === "260");
document.querySelector("[data-ajuste-fino-video='100']")?.click();
document.querySelector("[data-microfone-detectar]")?.click();
await esperar(400);
const botoesMic = [...document.querySelectorAll("[data-microfone-especifico]")];
checar("detectar lista 3 microfones físicos com nome e selo (sem alias/câmera)",
  botoesMic.length === 3 &&
  botoesMic.map((b) => b.dataset.microfoneEspecifico).join(",") === "mic-nativo,mic-bt,mic-usb" &&
  botoesMic[0].textContent.includes("Microfone interno") &&
  botoesMic[0].textContent.includes("nativo") &&
  botoesMic[1].textContent.includes("Bluetooth") &&
  botoesMic[1].textContent.includes("conectado"));
document.querySelector("[data-microfone-especifico='mic-usb']")?.click();
await esperar(100);
checar("escolher específico persiste e fica ativo",
  window.localStorage.getItem("povaria:microfone-modo") === "especifico" &&
  window.localStorage.getItem("povaria:microfone-device-id") === "mic-usb" &&
  document.querySelector("[data-microfone-especifico='mic-usb']")?.classList.contains("ativo"));
document.querySelector("[data-microfone-modo='conectado']")?.click();
await esperar(100);
checar("voltar para conectado persiste e limpa o específico",
  window.localStorage.getItem("povaria:microfone-modo") === "conectado" &&
  window.localStorage.getItem("povaria:microfone-device-id") === null &&
  document.querySelector("[data-microfone-modo='conectado']")?.classList.contains("ativo"));

// --- Ritmo: luzes do ciclo ---
window.location.hash = "#/ritmo/jongo";
await esperar(1000);
let secaoPlayer = document.querySelector("[data-player]");
let motor = secaoPlayer?.__motor;
const luzesAcesas = () =>
  document.querySelectorAll("[data-luz-ciclo].acesa").length;
checar("4 luzes verdes ao lado do Play, apagadas com o loop parado",
  document.querySelectorAll("[data-luz-ciclo]").length === 4 &&
  Boolean(document.querySelector(".player-topo [data-luzes-ciclo]")) &&
  luzesAcesas() === 0 &&
  document.querySelector("[data-luzes-ciclo]")?.getAttribute("aria-label")
    .includes("parado"));
document.querySelector("[data-tocar]")?.click();
await esperar(600);
let ctx = registro.contexto;
const sequencia = [];
for (const desloc of [0.5, 1.5, 2.5, 3.5, 4.5]) {
  ctx.currentTime = motor.inicio + desloc;
  await esperar(140);
  sequencia.push(luzesAcesas());
}
checar("luzes acendem 1-2-3-4 e zeram/recomeçam no fim do ciclo",
  sequencia.join(",") === "1,2,3,4,1" &&
  document.querySelector("[data-luzes-ciclo]")?.getAttribute("aria-label")
    .includes("tempo 1 de 4"));
document.querySelector("[data-tocar]")?.click();
await esperar(250);
checar("pausa apaga as luzes e para o loop",
  motor.tocando === false && luzesAcesas() === 0);

// --- Faixa com microfone conectado (deviceId exato) + toast salvar ---
document.querySelector("[data-tocar]")?.click();
await esperar(600);
ctx.currentTime = motor.inicio + 1;
document.querySelector("[data-adicionar-faixa]")?.click();
await esperar(700);
const pedidoFaixa = registro.pedidosMidia.at(-1);
checar("faixa grava no microfone conectado (deviceId exato mic-bt, alta qualidade)",
  pedidoFaixa?.audio?.deviceId?.exact === "mic-bt" &&
  pedidoFaixa?.audio?.echoCancellation === false &&
  pedidoFaixa?.audio?.sampleRate?.ideal === 48000 &&
  pedidoFaixa?.audio?.channelCount?.ideal === 2 &&
  registro.workletNos.length === 1);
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
document.querySelector("[data-gravacao-nome-campo]").value = "Faixa mic";
document.querySelector("[data-gravacao-nome]")?.dispatchEvent(
  new window.Event("submit", { bubbles: true, cancelable: true }));
await esperar(700);
const faixas = await lerFaixas();
checar("faixa nasce com −390 e salvar vira aviso central de sucesso",
  faixas.find((f) => f.nome === "Faixa mic")?.ajusteMs === -390 &&
  temAviso("Faixa “Faixa mic” salva no mixer.", "sucesso") &&
  Boolean(document.querySelector(".avisos-centrais")));

// --- Exportar Áudio: sucesso em toast ---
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
  if (temAviso("MP3 exportado", "sucesso")) break;
}
checar("Exportar Áudio gera MP3 e avisa no sistema central",
  registro.downloads.some((d) => d.nome.endsWith(".mp3")) &&
  temAviso("MP3 exportado", "sucesso") &&
  !document.querySelector("[data-exportar-status]")?.textContent.includes("MP3 exportado"));

// --- Vídeo com microfone nativo + salvar/cancelar em toast ---
window.location.hash = "#/configuracoes";
await esperar(500);
document.querySelector("[data-microfone-modo='nativo']")?.click();
await esperar(100);
checar("modo nativo persiste",
  window.localStorage.getItem("povaria:microfone-modo") === "nativo" &&
  document.querySelector("[data-microfone-modo='nativo']")?.classList.contains("ativo"));
window.location.hash = "#/ritmo/jongo";
await esperar(1000);
secaoPlayer = document.querySelector("[data-player]");
motor = secaoPlayer?.__motor;
ctx = registro.contexto;
document.querySelector("[data-gravar-video]")?.click();
await esperar(800);
const pedidoVideo = registro.pedidosMidia.at(-1);
checar("vídeo grava no microfone nativo (deviceId exato mic-nativo)",
  pedidoVideo?.audio?.deviceId?.exact === "mic-nativo" &&
  Boolean(pedidoVideo?.video));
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
document.querySelector("[data-video-nome-campo]").value = "Vídeo mic";
document.querySelector("[data-video-nome-form] .botao-gravar-salvar")?.click();
await esperar(250);
const caixaSalvando = document.querySelector("[data-video-salvando]");
checar("salvar fecha a janela e mostra só aviso, progresso e cancelar",
  caixaAjuste.hidden &&
  Boolean(caixaSalvando) && !caixaSalvando.hidden &&
  Boolean(document.querySelector("[data-video-salvando-cancelar]")));
document.querySelector("[data-video-salvando-cancelar]")?.click();
await esperar(800);
checar("cancelar interrompe, volta à etapa e avisa no sistema central",
  caixaSalvando.hidden &&
  !caixaAjuste.hidden &&
  temAviso("Salvamento cancelado", "info") &&
  !document.querySelector("[data-videos-ritmo] [data-video-item]"));
document.querySelector("[data-video-nome-form] .botao-gravar-salvar")?.click();
let itemVideo = null;
for (let i = 0; i < 30; i++) {
  await esperar(300);
  itemVideo = document.querySelector("[data-videos-ritmo] [data-video-item]");
  if (itemVideo) break;
}
checar("terminar exibe o vídeo na lista e avisa sucesso no sistema central",
  Boolean(itemVideo) &&
  caixaSalvando.hidden &&
  caixaAjuste.hidden &&
  temAviso("Vídeo “Vídeo mic” salvo em Meus Vídeos.", "sucesso"));

// --- Apagar vídeo: confirmação continua diálogo, deletar vira toast ---
itemVideo.querySelector("[data-video-opcoes]")?.click();
await esperar(100);
itemVideo.querySelector("[data-video-apagar]")?.click();
await esperar(100);
checar("apagar pede confirmação em diálogo (não vira toast)",
  !itemVideo.querySelector("[data-video-confirmar]")?.hidden);
itemVideo.querySelector("[data-video-apagar-confirmar]")?.click();
await esperar(700);
checar("vídeo apagado some da lista e avisa no sistema central",
  !document.querySelector("[data-videos-ritmo] [data-video-item]") &&
  temAviso("Vídeo “Vídeo mic” apagado.", "sucesso"));

// --- Notificações: limpar todas avisa; perfil salvar avisa ---
window.location.hash = "#/notificacoes";
await esperar(600);
checar("notificações seguem listadas (8)",
  document.querySelectorAll("[data-notificacao]").length === 8);
document.querySelector("[data-notificacoes-limpar]")?.click();
await esperar(600);
checar("Limpar todas apaga e avisa no sistema central",
  document.querySelectorAll("[data-notificacao]").length === 0 &&
  temAviso("Notificações limpas.", "sucesso"));
window.location.hash = "#/perfil";
await esperar(500);
document.querySelector("[data-perfil-form]")?.dispatchEvent(
  new window.Event("submit", { bubbles: true, cancelable: true }));
await esperar(200);
// Fila: já havia 3 avisos visíveis; o do perfil entra quando um sai.
for (let i = 0; i < 20 && !temAviso("Perfil salvo neste aparelho.", "sucesso"); i++) {
  await esperar(300);
}
checar("salvar perfil avisa no sistema central (fila anda), sem mensagem no meio da tela",
  temAviso("Perfil salvo neste aparelho.", "sucesso") &&
  !document.querySelector("[data-perfil-aviso]"));

// --- Regressão loop/mute/stop + luzes ---
window.location.hash = "#/ritmo/jongo";
await esperar(900);
const motor2 = document.querySelector("[data-player]")?.__motor;
document.querySelector("[data-tocar]")?.click();
await esperar(600);
ctx.currentTime = motor2.inicio + 0.5;
const paradasAntes = registro.fontes.reduce((s, f) => s + f.paradas, 0);
document.querySelector("[data-mudo]")?.click();
await esperar(150);
checar("loop toca, mute não para fonte e luzes acompanham",
  motor2.tocando === true &&
  registro.fontes.reduce((s, f) => s + f.paradas, 0) === paradasAntes &&
  luzesAcesas() >= 1);
document.querySelector("[data-tocar]")?.click();
await esperar(250);
checar("pause para o loop e apaga as luzes",
  motor2.tocando === false && luzesAcesas() === 0);

// --- file:// sem AudioWorklet: fallback + microfone ---
const errosFile = [];
const file = criarDom("file:///android_asset/povaria-teste.html",
  { tourFeito: true, erros: errosFile, worklet: false });
await esperar(900);
checar("file:// home renderiza, sino SVG e painel de microfone existe",
  Boolean(file.document.querySelector("[data-painel-noticias]")) &&
  file.document.querySelectorAll("#botao-notificacoes svg").length === 1 &&
  Boolean(file.document.querySelector("[data-microfone-modo='nativo']")));
file.window.location.hash = "#/ritmo/jongo";
await esperar(1000);
const motorFile = file.document.querySelector("[data-player]")?.__motor;
file.document.querySelector("[data-tocar]")?.click();
await esperar(600);
const ctxFile = file.registro.contexto;
ctxFile.currentTime = motorFile.inicio + 1;
file.document.querySelector("[data-adicionar-faixa]")?.click();
await esperar(700);
checar("sem AudioWorklet, captura cai para ScriptProcessor 4096 estéreo",
  file.registro.workletNos.length === 0 &&
  file.registro.processador?.tamanho === 4096 &&
  file.registro.processador?.canaisEntrada === 2 &&
  file.registro.pedidosMidia.at(-1)?.audio?.deviceId?.exact === "mic-bt");

checar("sem erros de JS", erros.length === 0 && errosFile.length === 0);
checar("sem código vazado", !document.body.textContent.includes("export function"));
console.log(`\n${ok} checagens OK, ${falhas.length} falhas`);
if (falhas.length) { console.log("FALHAS:", falhas.join("; ")); process.exit(1); }
process.exit(0);
