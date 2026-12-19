// Teste executando o artefato final (povaria-teste.html) em jsdom,
// com WebAudio/getUserMedia/MediaRecorder e ponte nativa
// PovariaGravacao simulados: v0.21 — usabilidade: faixa/vídeo sem iniciar
// de imediato (Gravar conta 1 ciclo e vira Parar), rótulos simples,
// ajuste fino em uma linha, Configurações agrupadas com volume de
// entrada e câmera, Sobre maior, Versões expansíveis, Ajuda/tour
// por aba, Termos de Uso e regressão.
// Uso: node frontend/testes/teste-v21.mjs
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
      tx.objectStore("kv").put([{
        id: "video-antigo", nome: "Vídeo antigo", ritmo: "jongo",
        ritmoNome: "Jongo", capaRitmo: null,
        criadoEm: "2026-12-17T00:00:00.000Z",
        blob: new Blob(["video-antigo"], { type: "video/webm" }),
        mimeType: "video/webm", duracaoSegundos: 12, miniatura: null,
      }], "videos:meus");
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

function criarDom(url, { tourFeito = false, erros = [], worklet = true, ponte = "ok" } = {}) {
  const registro = {
    fontes: [], ganhos: [], fontesMic: [], fontesElemento: [],
    recorders: [], pedidosMidia: [], atrasos: [], downloads: [],
    blobs: new Map(), destinosGravacao: [], capturas: [],
    workletNos: [], modulosWorklet: [], processador: null,
    ponte: { iniciar: [], parar: 0, cancelar: 0, pedirPermissao: 0 },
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
      if (ponte) {
        // PCM16 estéreo simulado: 8 s a 48 kHz, impulso 0,3 a cada 0,5 s.
        const quadros = 48000 * 8;
        const pcm = new Int16Array(quadros * 2);
        for (let t = 0; t < quadros; t += 24000) {
          pcm[t * 2] = Math.round(0.3 * 32767);
          pcm[t * 2 + 1] = Math.round(0.3 * 32767);
        }
        const bytes = new Uint8Array(pcm.buffer);
        let bin = "";
        for (let i = 0; i < bytes.length; i += 32768) {
          bin += String.fromCharCode(...bytes.subarray(i, i + 32768));
        }
        const base64 = window.btoa(bin);
        window.PovariaGravacao = {
          disponivel: () => true,
          temPermissao: () => true,
          pedirPermissao: () => { registro.ponte.pedirPermissao += 1; },
          iniciar: (taxa, canais, modo, rotulo) => {
            registro.ponte.iniciar.push({ taxa, canais, modo, rotulo });
            return ponte === "ok" ? `ok:${taxa}:${canais}` : "erro:audio-record";
          },
          parar: () => { registro.ponte.parar += 1; return base64; },
          cancelar: () => { registro.ponte.cancelar += 1; },
          gravando: () => false,
        };
      }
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
const ir = async (hash, ms = 700) => { window.location.hash = hash; await esperar(ms); };

// Menu: Versões, Ajuda, Termos de Uso (nessa ordem)
const menuItens = [...document.querySelectorAll("#menu a")].map((a) => a.textContent.trim());
checar("menu superior: Versões, Ajuda e Termos de Uso após Ajuda",
  menuItens.join("|") === "Perfil|Configurações|Sobre|Versões|Ajuda|Termos de Uso");

// Versões expansíveis
await ir("#/versoes", 400);
const versoes = [...document.querySelectorAll("[data-versao-item]")];
checar("Versões: 0.21 no topo, cada uma abre/fecha (details)",
  document.querySelector("[data-versao-atual]")?.textContent === "0.21-teste" &&
  versoes[0]?.querySelector("summary")?.textContent.includes("v0.21-teste") &&
  versoes[0]?.open === true && versoes[1]?.open === false &&
  versoes.length >= 15);
versoes[1].querySelector("summary").click();
checar("clicar numa versão exibe as descrições", versoes[1].open === true);

// Sobre maior
await ir("#/sobre", 400);
checar("Sobre com texto maior sobre o aplicativo",
  document.body.textContent.replace(/\s+/g," ").includes("se aprende tocando junto") &&
  document.body.textContent.replace(/\s+/g," ").includes("funciona offline") &&
  document.body.textContent.includes("aquele que enxerga longe"));

// Termos de Uso
await ir("#/termos", 400);
checar("Termos de Uso: uso, gravações, mestres, exemplos, privacidade, limites",
  document.querySelector("[data-termos]") &&
  document.querySelector("#conteudo").textContent.includes("Suas gravações") &&
  document.body.textContent.includes("mestres e comunidades") &&
  document.body.textContent.includes("selo Exemplo") &&
  document.body.textContent.includes("Privacidade e dados no aparelho") &&
  document.querySelector("#conteudo").textContent.includes("Limitação") === false &&
  document.body.textContent.includes("não respondemos por perdas") &&
  !/CNPJ|LTDA/i.test(document.querySelector("#conteudo").textContent));

// Ajuda por aba
await ir("#/ajuda", 400);
const abasAjuda = [...document.querySelectorAll("[data-ajuda-aba]")].map((a) => a.dataset.ajudaAba);
checar("Ajuda lista as 5 telas da aba inferior",
  abasAjuda.join() === "home,ritmos,meus-videos,instrumentos,loja");
for (const aba of abasAjuda) {
  await ir(`#/ajuda/${aba}`, 350);
  checar(`Ajuda ${aba} com tópicos e botão de tour próprio`,
    document.querySelector(`[data-ajuda-tela="${aba}"]`) &&
    document.querySelectorAll(".ajuda-topico").length >= 3 &&
    document.querySelector(`[data-tour-aba="${aba}"]`));
}
// Tour da Loja sem cobrir o recurso
await ir("#/ajuda/loja", 350);
document.querySelector("[data-tour-aba='loja']").click();
await esperar(1200);
checar("tour da Loja abre na Loja, cartão posicionado longe do alvo",
  window.location.hash === "#/loja" &&
  document.querySelector(".tour")?.dataset.tour === "loja" &&
  ["topo", "baixo"].includes(document.querySelector(".tour")?.dataset.posicao) &&
  document.querySelector(".tour-destaque"));
document.querySelector("[data-tour-pular]")?.click();
await esperar(150);

// Configurações agrupadas + volume + câmera
await ir("#/configuracoes", 500);
const grupos = [...document.querySelectorAll("[data-config-grupo]")].map((g) => g.dataset.configGrupo);
checar("Configurações agrupadas por funcionalidade",
  grupos.join("|") === "aparência|áudio|vídeo|microfone padrão|offline");
const grupoAudio = document.querySelector("[data-config-grupo='áudio']");
const grupoVideo = document.querySelector("[data-config-grupo='vídeo']");
checar("Áudio: ajuste fino + volume de entrada; Vídeo: ajuste, limite, volume, câmera",
  grupoAudio.querySelector("[data-ajuste-fino-audio]") &&
  grupoAudio.querySelector("[data-volume-entrada-audio]") &&
  grupoVideo.querySelector("[data-ajuste-fino-video]") &&
  grupoVideo.querySelector("[data-video-limite]") &&
  grupoVideo.querySelector("[data-volume-entrada-video]") &&
  grupoVideo.querySelector("[data-camera-video='frontal']") &&
  grupoVideo.querySelector("[data-camera-video='traseira']"));
const volA = document.querySelector("[data-volume-entrada-audio]");
volA.value = "50";
volA.dispatchEvent(new window.Event("input", { bubbles: true }));
const volV = document.querySelector("[data-volume-entrada-video]");
volV.value = "120";
volV.dispatchEvent(new window.Event("input", { bubbles: true }));
document.querySelector("[data-camera-video='traseira']").click();
await esperar(100);
checar("volume de entrada e câmera persistem",
  window.localStorage.getItem("povaria:volume-entrada-audio") === "50" &&
  window.localStorage.getItem("povaria:volume-entrada-video") === "120" &&
  window.localStorage.getItem("povaria:camera-video") === "traseira" &&
  document.querySelector("[data-volume-audio-valor]")?.textContent === "50%" &&
  document.querySelector("[data-camera-video='traseira']")?.classList.contains("ativo"));
// Detectar microfones exibe a lista
document.querySelector("[data-microfone-detectar]").click();
await esperar(400);
checar("detectar microfones exibe os reconhecidos",
  document.querySelectorAll("[data-microfone-especifico]").length === 3);

// Tela de Ritmo: faixa de áudio sem iniciar de imediato
await ir("#/ritmo/jongo", 900);
checar("rótulo Adicionar faixa de áudio e botões simples da faixa salva",
  document.querySelector("[data-adicionar-faixa]")?.textContent.includes("Adicionar faixa de áudio") &&
  document.querySelector("[data-renomear-faixa]")?.textContent.trim() === "Renomear" &&
  document.querySelector("[data-excluir-faixa]")?.textContent.trim() === "Excluir" &&
  document.querySelector("[data-ajuste-salvar]")?.textContent.trim() === "Salvar");
checar("ajuste fino em uma linha (CSS nowrap + flex)",
  html.includes(".faixa-ajuste-botoes { flex-wrap: nowrap; }"));
const pedidosAntes = registro.pedidosMidia.length;
const ponteAntes = registro.ponte.iniciar.length;
document.querySelector("[data-adicionar-faixa]").click();
await esperar(300);
checar("abrir o painel NÃO grava nem pede microfone",
  !document.querySelector("[data-gravacao-painel]").hidden &&
  registro.pedidosMidia.length === pedidosAntes &&
  registro.ponte.iniciar.length === ponteAntes &&
  document.querySelector("[data-gravacao-iniciar]")?.textContent.includes("Gravar"));
document.querySelector("[data-gravacao-iniciar]").click();
await esperar(900);
const botaoGravar = document.querySelector("[data-gravacao-iniciar]");
checar("Gravar conta 1 ciclo em destaque e o botão vira Parar (cor muda)",
  botaoGravar.textContent.includes("Parar") &&
  botaoGravar.classList.contains("gravando") &&
  botaoGravar.dataset.estado === "gravando" &&
  (document.querySelector("[data-gravacao-contagem]")?.textContent.includes("1 ciclo") ||
   document.querySelector("[data-gravacao-status]")?.textContent.includes("Gravando")) &&
  registro.ponte.iniciar.length === ponteAntes + 1);
registro.contexto.currentTime += 5;
botaoGravar.click();
await esperar(600);
checar("Parar encerra, loop para e pede nome (Salvar simples)",
  botaoGravar.textContent.includes("Gravar") &&
  !document.querySelector("[data-gravacao-nome]").hidden &&
  document.querySelector("[data-gravacao-nome] button[type='submit']")?.textContent.trim() === "Salvar");
document.querySelector("[data-gravacao-descartar]").click();
await esperar(200);

// Vídeo: abre câmera sem gravar; Gravar conta 1 ciclo
const recordersAntes = registro.recorders.length;
document.querySelector("[data-gravar-video]").click();
await esperar(800);
const pedidoVideo = registro.pedidosMidia[registro.pedidosMidia.length - 1];
checar("abrir vídeo mostra a câmera (traseira) sem gravar",
  !document.querySelector("[data-video-painel]").hidden &&
  !document.querySelector("[data-video-previa]").hidden &&
  registro.recorders.length === recordersAntes &&
  JSON.stringify(pedidoVideo.video).includes("environment") &&
  document.querySelector("[data-video-iniciar]")?.textContent.includes("Gravar"));
document.querySelector("[data-video-iniciar]").click();
await esperar(900);
const botaoVideo = document.querySelector("[data-video-iniciar]");
checar("Gravar vídeo conta 1 ciclo, botão vira Parar, tempo em destaque",
  botaoVideo.textContent.includes("Parar") &&
  botaoVideo.classList.contains("gravando") &&
  (document.querySelector("[data-video-contagem]")?.textContent.includes("1 ciclo") ||
   !document.querySelector("[data-video-tempo]").hidden));
registro.contexto.currentTime += 6;
await esperar(500);
checar("tempo de gravação exibido em destaque",
  !document.querySelector("[data-video-tempo]").hidden &&
  /0:0\d/.test(document.querySelector("[data-video-tempo]").textContent));
botaoVideo.click();
await esperar(900);
checar("parar vídeo abre ajuste com botões em uma linha e Salvar simples",
  !document.querySelector("[data-video-ajuste]").hidden &&
  document.querySelector("[data-video-nome-form] button[type='submit']")?.textContent.trim() === "Salvar" &&
  html.includes("object-fit: contain"));
document.querySelector("[data-video-descartar]").click();
await esperar(200);

// Regressão: loop toca/para, luzes, sino, Loja
document.querySelector("[data-tocar]").click();
await esperar(700);
checar("loop toca e luzes do ciclo acendem",
  document.querySelector("[data-tocar]")?.getAttribute("aria-label") === "Pausar");
registro.contexto.currentTime += 1.1;
await esperar(300);
checar("luz do ciclo acesa", document.querySelectorAll(".luz-ciclo.acesa").length >= 1);
document.querySelector("[data-tocar]").click();
await esperar(200);
await ir("#/loja", 600);
checar("Loja abre com produtos", Boolean(document.querySelector("[data-loja-pagina]")));
checar("sino com contador", document.querySelector("#selo-notificacoes")?.textContent === "8");
checar("sem código vazado na tela",
  !document.querySelector("#conteudo").textContent.includes("function ligarPlayer"));
checar("zero erros de JS", erros.length === 0);
if (erros.length) console.log("erros:", erros.slice(0, 5));

console.log(`\n${ok} checagens OK, ${falhas.length} falhas`);
if (falhas.length) { console.log("FALHAS:", falhas); process.exit(1); }
