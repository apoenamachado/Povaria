// Teste executando o artefato final (povaria-teste.html) em jsdom,
// com WebAudio, getUserMedia e MediaRecorder simulados: v0.14 —
// qualidade da nova faixa (sem processamento de voz, 48 kHz,
// estéreo, bloco 4096, normalização), ajuste fino separado em
// áudio/vídeo (10/100/1000 ms), etapa "Ajuste o áudio de vídeo"
// com trilhas separadas e remixagem ao salvar, bloco de ações
// separado do bloco do loop, sem botão Compartilhar MP3,
// notificações apagando por arrasto, regressão.
// Uso: node frontend/testes/teste-v14.mjs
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

function instalarSimulados(window, registro) {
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

  // captureStream do elemento de vídeo (remixagem final).
  window.HTMLVideoElement.prototype.captureStream = function () {
    registro.capturas.push(this);
    return new window.MediaStream([{ kind: "video", origem: "captureStream" }]);
  };
}

function criarDom(url, { tourFeito = false, erros = [] } = {}) {
  const registro = {
    fontes: [], ganhos: [], fontesMic: [], fontesElemento: [],
    recorders: [], pedidosMidia: [], atrasos: [], downloads: [],
    blobs: new Map(), destinosGravacao: [], capturas: [],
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
        // O vídeo da remixagem "termina" logo depois de tocar.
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
      instalarSimulados(window, registro);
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

// --- Versão 0.14 + sino/paleta regressão ---
window.location.hash = "#/versao";
await esperar(400);
checar("Versão atual 0.14-teste no topo do histórico",
  document.querySelector("[data-versao-atual]")?.textContent === "0.14-teste" &&
  document.querySelector(".lista-atualizacoes li strong")?.textContent === "v0.14-teste");
checar("sino SVG único com contador 8",
  document.querySelectorAll("#botao-notificacoes svg").length === 1 &&
  document.querySelector("#selo-notificacoes")?.textContent === "8");

// --- Configurações: ajuste fino separado áudio/vídeo 10/100/1000 ---
window.location.hash = "#/configuracoes";
await esperar(400);
const botoesAudio = [...document.querySelectorAll("[data-ajuste-fino-audio]")];
const botoesVideo = [...document.querySelectorAll("[data-ajuste-fino-video]")];
checar("dois ajustes finos com opções 10/100/1000, padrão 10 ativo",
  botoesAudio.map((b) => b.dataset.ajusteFinoAudio).join() === "10,100,1000" &&
  botoesVideo.map((b) => b.dataset.ajusteFinoVideo).join() === "10,100,1000" &&
  botoesAudio[0].classList.contains("ativo") &&
  botoesVideo[0].classList.contains("ativo") &&
  document.body.textContent.includes("Ajuste fino de áudio") &&
  document.body.textContent.includes("Ajuste fino de vídeo") &&
  !document.querySelector("[data-ajuste-fino-passo]"));
botoesAudio[1].click(); // áudio: 100 ms
botoesVideo[1].click(); // vídeo: 100 ms
await esperar(100);
checar("passos persistidos separados",
  window.localStorage.getItem("povaria:ajuste-fino-audio-ms") === "100" &&
  window.localStorage.getItem("povaria:ajuste-fino-video-ms") === "100" &&
  botoesAudio[1].classList.contains("ativo") &&
  botoesVideo[1].classList.contains("ativo"));

// --- Tela do ritmo: blocos separados, sem Compartilhar MP3 ---
window.location.hash = "#/ritmo/jongo";
await esperar(1000);
const secaoPlayer = document.querySelector("[data-player]");
const motor = secaoPlayer?.__motor;
const blocoLoop = document.querySelector("[data-bloco-loop]");
const blocoAcoes = document.querySelector("[data-bloco-acoes]");
checar("bloco de ações separado do bloco do loop",
  Boolean(blocoLoop) && Boolean(blocoAcoes) &&
  blocoLoop !== blocoAcoes &&
  !blocoLoop.contains(document.querySelector("[data-gravar-video]")) &&
  blocoAcoes.contains(document.querySelector("[data-gravar-video]")) &&
  blocoAcoes.contains(document.querySelector("[data-exportar-audio]")) &&
  blocoLoop.contains(document.querySelector("[data-mixer]")));
const css = document.querySelector("style").textContent;
checar("CSS: cartões distintos com respiro entre loop e ações",
  css.includes(".bloco-loop, .bloco-acoes") &&
  css.includes("gap: 1.1rem") &&
  css.includes(".player {") && css.includes("background: transparent"));
checar("sem botão Compartilhar MP3; Exportar Áudio permanece",
  !document.querySelector("[data-compartilhar-audio]") &&
  !document.querySelector("#conteudo").textContent.includes("Compartilhar MP3") &&
  Boolean(document.querySelector("[data-exportar-audio]")));

// --- Faixa semeada: passo de áudio (100 ms) nos botões ---
const linhaFaixa = document.querySelector("[data-faixa-id='faixa-teste']");
linhaFaixa?.querySelector("[data-info-instrumento]")?.click();
await esperar(100);
checar("botões da faixa usam o passo de áudio configurado (100 ms)",
  linhaFaixa.querySelector("[data-ajuste-mais]")?.textContent.includes("+100 ms") &&
  linhaFaixa.querySelector("[data-ajuste-menos]")?.textContent.includes("−100 ms"));
linhaFaixa?.querySelector("[data-ajuste-mais]")?.click();
await esperar(300);
checar("ajuste da faixa avança 100 ms",
  linhaFaixa.querySelector("[data-ajuste-valor]")?.textContent === "100 ms");
linhaFaixa?.querySelector("[data-ajuste-salvar]")?.click();
await esperar(400);
let faixas = await lerFaixas();
checar("salvar no áudio rotaciona 4800 amostras (100 ms a 48 kHz)",
  faixas[0]?.ajusteMs === 0 && faixas[0]?.pcm?.[5800] === 20000 &&
  faixas[0]?.pcm?.[1000] === 0);

// --- Qualidade da nova faixa: constraints, estéreo, normalização ---
document.querySelector("[data-tocar]")?.click();
await esperar(600);
const ctx = registro.contexto;
checar("contexto de áudio pedido a 48 kHz",
  registro.opcoesContexto?.sampleRate === 48000);
ctx.currentTime = motor.inicio + 1;
document.querySelector("[data-adicionar-faixa]")?.click();
await esperar(500);
const pedidoFaixa = registro.pedidosMidia.at(-1);
checar("captura sem processamento de voz, 48 kHz e estéreo pedidos",
  pedidoFaixa?.audio?.echoCancellation === false &&
  pedidoFaixa?.audio?.noiseSuppression === false &&
  pedidoFaixa?.audio?.autoGainControl === false &&
  pedidoFaixa?.audio?.sampleRate?.ideal === 48000 &&
  pedidoFaixa?.audio?.channelCount?.ideal === 2 &&
  !("latency" in pedidoFaixa.audio));
checar("bloco de captura 4096 estéreo (menos falhas, sem mono forçado)",
  registro.processador?.tamanho === 4096 &&
  registro.processador?.canaisEntrada === 2);
// Impulso fraco (0,25) no canal esquerdo, no ponto de corte.
const inicioCaptura = motor.inicio + 4 - 0.03;
const blocoEsq = new Float32Array(4096);
const blocoDir = new Float32Array(4096);
blocoEsq[0] = 0.25;
blocoDir[0] = 0.125;
registro.processador.empurrar([blocoEsq, blocoDir], inicioCaptura + 4096 / 48000);
ctx.currentTime = motor.inicio + 8;
await esperar(300);
document.querySelector("[data-gravacao-parar]")?.click();
await esperar(300);
checar("parar a faixa para o loop e abre o nome",
  motor.tocando === false &&
  !document.querySelector("[data-gravacao-nome]")?.hidden);
document.querySelector("[data-gravacao-nome-campo]").value = "Faixa qualidade";
document.querySelector("[data-gravacao-nome]")?.dispatchEvent(
  new window.Event("submit", { bubbles: true, cancelable: true }));
await esperar(700);
faixas = await lerFaixas();
const faixaNova = faixas.find((f) => f.nome === "Faixa qualidade");
let pico = 0;
for (const v of faixaNova?.pcm || []) pico = Math.max(pico, Math.abs(v));
checar("faixa salva estéreo, 1 ciclo, pico normalizado sem clipar",
  faixaNova?.canais === 2 &&
  faixaNova?.pcm?.length === 192000 * 2 &&
  pico > 28000 && pico <= 32767 &&
  Math.abs(faixaNova.pcm[0] - pico) < 2 &&
  faixaNova.pcm[1] > 10000 && faixaNova.pcm[1] < faixaNova.pcm[0]);

// --- Vídeo: trilhas separadas + etapa de ajuste + remixagem ---
document.querySelector("[data-gravar-video]")?.click();
await esperar(700);
const pedidoVideo = registro.pedidosMidia.at(-1);
checar("vídeo pede câmera 720p e microfone sem processamento",
  pedidoVideo?.video?.width?.ideal === 1280 &&
  pedidoVideo?.audio?.echoCancellation === false &&
  pedidoVideo?.audio?.autoGainControl === false);
const recordersVideo = registro.recorders.slice(-2);
checar("dois recorders: vídeo+microfone e loop separado, alta qualidade",
  recordersVideo.length === 2 &&
  recordersVideo[0].mimeType.startsWith("video/") &&
  recordersVideo[0].opcoes.videoBitsPerSecond === 8000000 &&
  recordersVideo[0].opcoes.audioBitsPerSecond === 192000 &&
  recordersVideo[1].mimeType.startsWith("audio/") &&
  recordersVideo[1].opcoes.audioBitsPerSecond === 256000 &&
  recordersVideo[1].stream.getAudioTracks()[0].origem === "mixer");
checar("loop gravado sem atraso na captura (ajuste é depois)",
  registro.atrasos.every((a) => a.delayTime.value === 0));
ctx.currentTime += 10; // passa da contagem de 2 ciclos
await esperar(500);
checar("os dois recorders gravando juntos",
  recordersVideo.every((r) => r.state === "recording"));
ctx.currentTime += 3;
document.querySelector("[data-video-parar]")?.click();
await esperar(800);
const caixaAjuste = document.querySelector("[data-video-ajuste]");
checar("etapa Ajuste o áudio de vídeo abre com preview, loop parado",
  Boolean(caixaAjuste) && !caixaAjuste.hidden &&
  caixaAjuste.textContent.includes("Ajuste o áudio de vídeo") &&
  document.querySelector("[data-video-ajuste-previa]")?.getAttribute("src")?.startsWith("blob:") &&
  motor.tocando === false);
checar("botões da etapa usam o passo de vídeo configurado (100 ms)",
  document.querySelector("[data-video-ajuste-mais]")?.textContent.includes("+100 ms") &&
  document.querySelector("[data-video-ajuste-valor]")?.textContent === "0 ms");
// Preview tocando: loop entra deslocado pelo ajuste.
const previaAjuste = document.querySelector("[data-video-ajuste-previa]");
previaAjuste.currentTime = 1;
previaAjuste.play();
await esperar(100);
document.querySelector("[data-video-ajuste-mais]")?.click();
await esperar(100);
const fontePreview = registro.fontes.at(-1);
checar("ajuste +100 ms exibido e aplicado no preview (loop atrasado)",
  document.querySelector("[data-video-ajuste-valor]")?.textContent === "100 ms" &&
  Math.abs(fontePreview.inicios.at(-1).deslocamento - 0.9) < 1e-9);
document.querySelector("[data-video-ajuste-menos]")?.click();
document.querySelector("[data-video-ajuste-menos]")?.click();
await esperar(100);
checar("ajuste −100 ms adianta o loop no preview",
  document.querySelector("[data-video-ajuste-valor]")?.textContent === "-100 ms" &&
  Math.abs(registro.fontes.at(-1).inicios.at(-1).deslocamento - 1.1) < 1e-9);
previaAjuste.pause();
await esperar(100);
// Salvar: remixagem aplica o deslocamento no arquivo final.
document.querySelector("[data-video-nome-campo]").value = "Vídeo ajustado";
const recordersAntes = registro.recorders.length;
document.querySelector("[data-video-nome-form] .botao-gravar-salvar")?.click();
await esperar(4500);
const recorderRemix = registro.recorders.at(-1);
const fonteLoopRemix = registro.fontes.at(-1);
checar("salvar remixou: captureStream + microfone + loop deslocado",
  registro.recorders.length === recordersAntes + 1 &&
  registro.capturas.length === 1 &&
  registro.fontesElemento.length === 1 &&
  recorderRemix.stream.getVideoTracks()[0].origem === "captureStream" &&
  Math.abs(fonteLoopRemix.inicios.at(-1).deslocamento - 0.1) < 1e-9);
const itemVideo = document.querySelector("[data-videos-ritmo] [data-video-item]");
checar("vídeo salvo aparece na lista e etapa fechou",
  Boolean(itemVideo) && caixaAjuste.hidden &&
  document.querySelector("[data-video-status]")?.textContent.includes("salvo em Meus Vídeos"));

// --- Exportar Áudio regressão (sem compartilhar) ---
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

// --- Notificações: sem botão, apagar arrastando para a esquerda ---
window.location.hash = "#/notificacoes";
await esperar(600);
const itens = document.querySelectorAll("[data-notificacao]");
checar("notificações sem botão de excluir, com dica de arrasto",
  itens.length === 8 &&
  !document.querySelector("[data-notificacao-apagar]") &&
  document.body.textContent.includes("Arraste uma notificação para a esquerda") &&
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
// Arrasto curto: volta, não apaga.
arrastar(itens[0], -30);
await esperar(300);
checar("arrasto curto não apaga e volta ao lugar",
  document.querySelectorAll("[data-notificacao]").length === 8 &&
  !itens[0].querySelector("[data-notificacao-conteudo]").style.transform);
// Arrasto além do limiar: apaga e persiste.
const slugApagada = itens[0].dataset.notificacao;
arrastar(itens[0], -200);
await esperar(600);
checar("arrastar para a esquerda apaga a notificação",
  document.querySelectorAll("[data-notificacao]").length === 7 &&
  !document.querySelector(`[data-notificacao="${slugApagada}"]`) &&
  JSON.parse(window.localStorage.getItem("povaria:notificacoes-apagadas")).includes(slugApagada));
// Limpar todas continua.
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

// --- file:// smoke ---
const errosFile = [];
const file = criarDom("file:///android_asset/povaria-teste.html", { tourFeito: true, erros: errosFile });
await esperar(900);
checar("file:// home renderiza e sino SVG",
  Boolean(file.document.querySelector("[data-painel-noticias]")) &&
  file.document.querySelectorAll("#botao-notificacoes svg").length === 1);

checar("sem erros de JS", erros.length === 0 && errosFile.length === 0);
checar("sem código vazado", !document.body.textContent.includes("export function"));
console.log(`\n${ok} checagens OK, ${falhas.length} falhas`);
if (falhas.length) { console.log("FALHAS:", falhas.join("; ")); process.exit(1); }
process.exit(0);
