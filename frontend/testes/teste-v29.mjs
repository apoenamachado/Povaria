// Teste executando o artefato final (povaria-teste.html) em jsdom,
// com WebAudio/getUserMedia/MediaRecorder e pontes nativas
// simuladas: v0.29 — Grid simplificado (card retangular só com a
// cor do ritmo e o nome da variação, 3 por linha, sem slide nem
// rolagem lateral, cor estável por ritmo) e Loja com 3 produtos
// por linha, cards menores, detalhe abrindo; regressão v0.28 —
// coração pequeno na Lista, contenção de rolagem e notificação
// padrão ao importar; regressão v0.27 — coração fixo, Importar
// Ritmo/Variação pela ponte nativa de arquivo (evento
// povaria-arquivo, com cancelar/erro na tela e ida e volta em
// instalação limpa), 8 temas com thumbnail em slide aplicando ao
// tocar e qualidade de vídeo (resolução no pedido à câmera,
// espelhado na prévia e na trilha gravada, formato MP4/WebM com
// reserva honesta); regressão v0.26 (favoritos, modo
// desenvolvedor, exportar zip, loop tocando, Loja).
// Uso: node frontend/testes/teste-v29.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(
  "/home/hatch/workspace/jongo-site-tools/package.json",
);
const { JSDOM } = require("jsdom");
const { indexedDB, IDBKeyRange, IDBFactory } = require("fake-indexeddb");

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
        mimeType: "video/webm", duracaoSegundos: 12, miniatura: "data:image/jpeg;base64,/9j/4AAQ",
      }], "videos:meus");
      tx.objectStore("kv").put([{
        id: "audio-semeado", nome: "povaria-jongo-tamandare-120bpm",
        arquivoNome: "povaria-jongo-tamandare-120bpm.mp3",
        ritmo: "jongo", ritmoNome: "Jongo",
        variacao: "jongo-do-tamandare", variacaoNome: "Jongo do Tamandaré",
        loop: "jongo-toque-de-referencia",
        criadoEm: "2026-12-18T01:00:00.000Z",
        blob: new Blob(["mp3-semeado"], { type: "audio/mpeg" }),
        mimeType: "audio/mpeg", duracaoSegundos: 16, ciclos: 4,
      }], "audios:exportados");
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
      // Regional: MP3 de 116.397 bytes = ciclo de 4,800 s; jongo: 4,004 s.
      const duracao = bytes.byteLength === 116397 ? 4.8
        : bytes.byteLength > 50000 ? 4.004 : 2.5;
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
      return mime.startsWith("video/webm") || mime.startsWith("audio/webm") ||
        (registro.suportaMp4 && mime.startsWith("video/mp4"));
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

  window.HTMLCanvasElement.prototype.getContext = function () {
    if (!this._ctxSimulado) {
      this._ctxSimulado = {
        canvas: this, desenhos: 0, escalas: [],
        save() {}, restore() {}, translate() {},
        scale(x, y) { this.escalas.push([x, y]); },
        drawImage() { this.desenhos += 1; },
      };
      registro.canvas = this;
    }
    return this._ctxSimulado;
  };
  window.HTMLCanvasElement.prototype.captureStream = function () {
    return new window.MediaStream([
      { kind: "video", origem: "espelho", stop() {} },
    ]);
  };
  window.HTMLVideoElement.prototype.captureStream = function () {
    registro.capturas.push(this);
    return new window.MediaStream([{ kind: "video", origem: "captureStream" }]);
  };
}

function criarDom(url, { tourFeito = false, erros = [], worklet = true, ponte = "ok", preferencias = {}, idb = null } = {}) {
  const registro = {
    fontes: [], ganhos: [], fontesMic: [], fontesElemento: [],
    recorders: [], pedidosMidia: [], atrasos: [], downloads: [],
    blobs: new Map(), destinosGravacao: [], capturas: [],
    workletNos: [], modulosWorklet: [], processador: null,
    ponte: { iniciar: [], parar: 0, cancelar: 0, pedirPermissao: 0 },
    escolhasArquivo: [], suportaMp4: false, canvas: null,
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
          gravando: () => true,
          bytesCapturados: () => String(48000 * 8 * 4),
          ultimoErro: () => "",
        };
      }
      window.PovariaNativo = {
        salvarArquivo: (nome, base64, mime) => {
          registro.downloads.push({ nome, mime, nativo: true, base64 });
        },
        compartilharArquivo: (nome, base64, mime) => {
          registro.downloads.push({ nome, mime, compartilhar: true });
        },
        escolherArquivo: (tipo) => {
          registro.escolhasArquivo.push(tipo);
        },
      };
      window.indexedDB = idb || indexedDB;
      window.IDBKeyRange = IDBKeyRange;
      instalarSimulados(window, registro, { worklet });
      try {
        if (tourFeito) window.localStorage.setItem("povaria:tour-boas-vindas", "feito");
        for (const [chave, valor] of Object.entries(preferencias)) {
          window.localStorage.setItem(chave, valor);
        }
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





// --- utilidades de zip no Node (ler o exportado / montar zip de teste) ---
function lerZipNode(buffer) {
  const vista = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  let posFim = -1;
  for (let i = buffer.length - 22; i >= 0; i--) {
    if (vista.getUint32(i, true) === 0x06054b50) { posFim = i; break; }
  }
  if (posFim < 0) throw new Error("zip sem registro final");
  const total = vista.getUint16(posFim + 10, true);
  let pos = vista.getUint32(posFim + 16, true);
  const arquivos = new Map();
  for (let n = 0; n < total; n++) {
    const metodo = vista.getUint16(pos + 10, true);
    const tamanho = vista.getUint32(pos + 24, true);
    const tamNome = vista.getUint16(pos + 28, true);
    const tamExtra = vista.getUint16(pos + 30, true);
    const tamComentario = vista.getUint16(pos + 32, true);
    const desloc = vista.getUint32(pos + 42, true);
    const caminho = new TextDecoder().decode(buffer.subarray(pos + 46, pos + 46 + tamNome));
    const inicio = desloc + 30 + vista.getUint16(desloc + 26, true) +
      vista.getUint16(desloc + 28, true);
    if (metodo !== 0) throw new Error(`método inesperado ${metodo}`);
    arquivos.set(caminho, buffer.subarray(inicio, inicio + tamanho));
    pos += 46 + tamNome + tamExtra + tamComentario;
  }
  return arquivos;
}
const TABELA_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crcNode(dados) {
  let crc = 0xffffffff;
  for (const b of dados) crc = TABELA_CRC[(crc ^ b) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
function criarZipNode(arquivos) {
  const partes = [], diretorio = [];
  let desloc = 0;
  for (const [caminho, dados] of arquivos) {
    const nome = new TextEncoder().encode(caminho);
    const crc = crcNode(dados);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true); local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true); local.setUint32(14, crc, true);
    local.setUint32(18, dados.length, true); local.setUint32(22, dados.length, true);
    local.setUint16(26, nome.length, true);
    partes.push(Buffer.from(local.buffer), Buffer.from(nome), Buffer.from(dados));
    const central = new DataView(new ArrayBuffer(46));
    central.setUint32(0, 0x02014b50, true); central.setUint16(4, 20, true);
    central.setUint16(6, 20, true); central.setUint16(8, 0x0800, true);
    central.setUint32(16, crc, true); central.setUint32(20, dados.length, true);
    central.setUint32(24, dados.length, true); central.setUint16(28, nome.length, true);
    central.setUint32(42, desloc, true);
    diretorio.push(Buffer.from(central.buffer), Buffer.from(nome));
    desloc += 30 + nome.length + dados.length;
  }
  const fim = new DataView(new ArrayBuffer(22));
  fim.setUint32(0, 0x06054b50, true);
  fim.setUint16(8, arquivos.size, true); fim.setUint16(10, arquivos.size, true);
  fim.setUint32(12, diretorio.reduce((s, p) => s + p.length, 0), true);
  fim.setUint32(16, desloc, true);
  return Buffer.concat([...partes, ...diretorio, Buffer.from(fim.buffer)]);
}
const arquivoFalso = (bytes, nome) => ({
  name: nome,
  type: "application/zip",
  arrayBuffer: async () =>
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
});

await semearFaixa();
const erros = [];
const { window, document, registro } = criarDom("https://povaria.local/", {
  erros,
  preferencias: { "povaria:favoritos": JSON.stringify(["jongo", "ritmo-que-nao-existe"]) },
});
await esperar(900);
document.querySelector("[data-tour-pular]")?.click();
await esperar(150);
const ir = async (hash, ms = 700) => { window.location.hash = hash; await esperar(ms); };
async function esperarAte(condicao, limiteMs = 8000) {
  const inicio = Date.now();
  while (Date.now() - inicio < limiteMs) {
    if (condicao()) return true;
    await esperar(150);
  }
  return condicao();
}

// Versões: 0.29 no topo, sem ícone/título internos
await ir("#/versoes", 400);
checar("Versões: 0.29 no topo e sem título/ícone internos",
  document.querySelector("[data-versao-atual]")?.textContent === "0.29-teste" &&
  document.querySelector("h2.titulo-tela")?.textContent === "Versões" &&
  !document.querySelector("[data-sobre-versao] h3") &&
  !document.querySelector("[data-sobre-versao] .sobre-icone") &&
  document.body.textContent.includes("Grid simplificado") &&
  document.body.textContent.includes("3 produtos por linha"));

// Home: migração dos favoritos antigos + favoritar na variação
await ir("#/", 700);
const favoritosSecao = document.querySelector("#lista-favoritos");
checar("Favoritos: migração do ritmo antigo para a 1ª variação",
  favoritosSecao?.querySelectorAll("[data-favorito-variacao-card]").length === 1 &&
  favoritosSecao.querySelector("[data-favorito-variacao-card]")?.dataset.variacao === "jongo-do-tamandare" &&
  window.localStorage.getItem("povaria:favoritos") === null &&
  JSON.parse(window.localStorage.getItem("povaria:favoritos-variacoes") || "[]")
    .includes("jongo/jongo-do-tamandare"));
checar("Favoritos: slide de variações, cards menores 3 por vez (CSS)",
  favoritosSecao?.classList.contains("favoritos-variacoes") &&
  /\.favorito-variacao-item \{[^}]*flex: 0 0 calc\(\(100% - 1\.2rem\) \/ 3\)/.test(html));
checar("Home: coração saiu do cabeçalho do ritmo e está no card da variação",
  !document.querySelector(".grupo-ritmo-cabeca [data-favoritar-variacao]") &&
  document.querySelectorAll(".variacao-item [data-favoritar-variacao]").length >= 10 &&
  !document.querySelector("[data-favoritar]"));
document.querySelector("[data-favoritar-variacao='capoeira-angola/regional']")?.click();
await esperar(600);
checar("Favoritar variação: entra na seção Favoritos",
  document.querySelectorAll("#lista-favoritos [data-favorito-variacao-card]").length === 2 &&
  document.querySelector("#lista-favoritos [data-variacao='regional']"));
document.querySelector("#lista-favoritos [data-favoritar-variacao='capoeira-angola/regional']")?.click();
await esperar(600);
checar("Desfavoritar variação: sai da seção",
  document.querySelectorAll("#lista-favoritos [data-favorito-variacao-card]").length === 1);

// Grid simplificado (v0.29): card retangular só com a cor do
// ritmo e o nome da variação, 3 por linha, sem slide
document.querySelector("[data-visualizacao='grid']")?.click();
await esperar(500);
const cardsGrid = [...document.querySelectorAll(".variacoes-grid .variacao-card")];
const coresPorRitmo = {};
for (const card of cardsGrid) {
  (coresPorRitmo[card.dataset.ritmo] ||= new Set()).add(card.dataset.corRitmo);
}
checar("Grid simplificado: só cor e nome, sem capa nem meta",
  cardsGrid.length >= 10 &&
  cardsGrid.every((c) => c.querySelector(".variacao-nome")?.textContent.trim()) &&
  !document.querySelector(".variacoes-grid .variacao-capa") &&
  !document.querySelector(".variacoes-grid .variacao-texto") &&
  !document.querySelector(".variacoes-grid .meta") &&
  cardsGrid.every((c) => /^#[0-9a-f]{6}$/.test(c.dataset.corRitmo || "") &&
    (c.getAttribute("style") || "").includes(c.dataset.corRitmo)));
checar("Grid: uma cor por ritmo, estável e distinta entre os 4 ritmos",
  Object.keys(coresPorRitmo).length >= 4 &&
  Object.values(coresPorRitmo).every((cores) => cores.size === 1) &&
  new Set(Object.values(coresPorRitmo).map((cores) => [...cores][0])).size >= 4);
checar("Grid: 3 por linha em grade fixa, sem slide nem rolagem lateral (CSS)",
  /\.variacoes-grid \{[^}]*display: grid;[^}]*grid-template-columns: repeat\(3, minmax\(0, 1fr\)\);[^}]*overflow: visible;/.test(html) &&
  /\.variacoes-grid \.variacao-card \{[^}]*min-height: 4\.4rem;[^}]*border: 0;[^}]*color: #ffffff;/.test(html) &&
  /html, body \{ overflow-x: clip; \}/.test(html) &&
  document.querySelectorAll(".grupo-ritmo").length >= 4 &&
  [...document.querySelectorAll(".grupo-ritmo")].every((g) =>
    g.querySelectorAll(":scope > .variacoes-grid").length === 1) &&
  document.querySelector(".grupo-ritmo[data-grupo-ritmo='capoeira-angola']")
    ?.querySelectorAll(".variacoes-grid .variacao-item").length === 5);
checar("Grid: coração pequeno sobre a cor, sem quebrar",
  document.querySelector(".variacoes-grid .variacao-item > [data-favoritar-variacao]") &&
  /\.variacoes-grid \.botao-favorito-variacao \{[^}]*width: 1\.3rem; height: 1\.3rem;/.test(html));
// Cor estável entre aberturas: re-renderiza e confere a mesma cor
const corJongoAntes = document.querySelector(
  ".variacoes-grid .variacao-card[data-ritmo='jongo']")?.dataset.corRitmo;
await ir("#/ritmos", 500);
checar("Grid: mesma cor do ritmo na tela Ritmos e ao voltar",
  document.querySelector(".variacoes-grid .variacao-card[data-ritmo='jongo']")
    ?.dataset.corRitmo === corJongoAntes);
await ir("#/", 500);
checar("Coração fixo sobre o card nos modos com capa",
  /\.botao-favorito-variacao \{[^}]*position: absolute[^}]*width: 1\.7rem[^}]*height: 1\.7rem/.test(html) &&
  document.querySelector(".variacoes-grid .variacao-item > [data-favoritar-variacao]"));
document.querySelector("[data-visualizacao='lista']")?.click();
await esperar(500);
checar("Coração na Lista: pequeno e discreto, linha sem quebra",
  document.querySelector(".variacoes-lista .variacao-card .variacao-nome") &&
  document.querySelector(".variacoes-lista .variacao-card .linha-seta") &&
  document.querySelector(".variacoes-lista .variacao-item > [data-favoritar-variacao]") &&
  /\.variacoes-lista \.variacao-card \{ padding-right: 3\.9rem; \}/.test(html) &&
  /\.variacoes-lista \.botao-favorito-variacao \{[^}]*right: 1\.85rem;/.test(html) &&
  /\.variacoes-lista \.botao-favorito-variacao img \{\s*width: 1\.05rem; height: 1\.05rem;/.test(html) &&
  !/\.variacoes-lista \.botao-favorito-variacao img \{[^}]*1\.6rem/.test(html));
document.querySelector("[data-visualizacao='slide']")?.click();
await esperar(500);

// Thumbnail do vídeo preenchendo sem achatar
await ir("#/meus-arquivos", 600);
document.querySelector("[data-arquivos-aba='videos']")?.click();
await esperarAte(() =>
  document.querySelector("[data-arquivos-painel='videos'] .arquivo-capa img.video-miniatura"));
checar("Meus Arquivos: thumbnail do vídeo presente e object-fit cover",
  document.querySelector("[data-arquivos-painel='videos'] .arquivo-capa img.video-miniatura")
    ?.getAttribute("src")?.startsWith("data:image") &&
  /\.arquivo-capa \.video-miniatura \{[^}]*object-fit: cover/.test(html));

// Sem modo desenvolvedor: nada aparece
await ir("#/configuracoes", 400);
checar("Configurações: grupo Desenvolvedor oculto sem o modo",
  document.querySelector("[data-grupo-desenvolvedor]")?.hidden === true);
await ir("#/ritmo/jongo/jongo-do-tamandare", 700);
checar("Tela de Ritmo: sem menu dev e loop tocando (regressão)",
  !document.querySelector("[data-menu-dev-botao]") &&
  document.querySelector("[data-player]"));
document.querySelector("[data-tocar]")?.click();
await esperar(500);
checar("Loop do jongo toca com os stems alinhados",
  registro.fontes.some((f) => f.inicios.length > 0));

// 5 toques no nome ativam o modo desenvolvedor, com notificação
await ir("#/sobre", 400);
const nomeApoena = document.querySelector("[data-nome-apoena]");
for (let i = 0; i < 4; i++) { nomeApoena.click(); await esperar(60); }
checar("4 toques ainda não ativam",
  window.localStorage.getItem("povaria:modo-desenvolvedor") !== "1");
nomeApoena.click();
await esperar(300);
checar("5º toque ativa o modo desenvolvedor com notificação",
  window.localStorage.getItem("povaria:modo-desenvolvedor") === "1" &&
  document.body.textContent.includes("Modo desenvolvedor ativado"));

await ir("#/configuracoes", 400);
checar("Configurações: grupo Desenvolvedor visível com Tema e importar",
  document.querySelector("[data-grupo-desenvolvedor]")?.hidden === false &&
  document.querySelectorAll("[data-paleta-opcao]").length === 8 &&
  document.querySelector("[data-importar-ritmo-botao]") &&
  document.querySelector("[data-importar-variacao-botao]"));
checar("Temas: thumbnail de cada tema em slide deslizável",
  document.querySelector("[data-temas-slide]") &&
  document.querySelectorAll(".tema-thumbnail .tema-mini").length === 8 &&
  /\.temas-slide \{[^}]*display: flex[^}]*overflow-x: auto/.test(html) &&
  document.querySelector("[data-paleta-opcao='branco-terracota'] [data-tema-atual]")
    ?.hidden === false);
document.querySelector("[data-paleta-opcao='terra-e-ouro']")?.click();
await esperar(200);
checar("Tema: paleta Terra e Ouro aplicada e guardada",
  document.documentElement.dataset.paleta === "terra-e-ouro" &&
  window.localStorage.getItem("povaria:paleta") === "terra-e-ouro" &&
  document.querySelector("[data-paleta-opcao='terra-e-ouro']")?.classList.contains("ativo"));
document.querySelector("[data-tema-opcao='escuro']")?.click();
await esperar(150);
const escuroOk = document.documentElement.dataset.tema === "escuro";
document.querySelector("[data-tema-opcao='claro']")?.click();
document.querySelector("[data-paleta-opcao='amarelo-azul-ceu']")?.click();
await esperar(150);
checar("Tema: Escuro continua e paleta Amarelo e Azul-Céu aplica",
  escuroOk && document.documentElement.dataset.paleta === "amarelo-azul-ceu");
document.querySelector("[data-paleta-opcao='verde-cerrado']")?.click();
await esperar(150);
checar("Tema novo: Verde Cerrado aplica, guarda e marca Atual",
  document.documentElement.dataset.paleta === "verde-cerrado" &&
  window.localStorage.getItem("povaria:paleta") === "verde-cerrado" &&
  document.querySelector("[data-paleta-opcao='verde-cerrado']")
    ?.classList.contains("ativo") &&
  document.querySelector("[data-paleta-opcao='verde-cerrado'] [data-tema-atual]")
    ?.hidden === false);
document.querySelector("[data-tema-opcao='escuro']")?.click();
await esperar(120);
const escuroVerde = document.documentElement.dataset.tema === "escuro";
document.querySelector("[data-tema-opcao='claro']")?.click();
document.querySelector("[data-paleta-opcao='ipe-roxo']")?.click();
await esperar(120);
checar("Tema novo: Escuro do Verde Cerrado e Ipê Roxo aplicam",
  escuroVerde && document.documentElement.dataset.paleta === "ipe-roxo" &&
  /data-paleta="ipe-roxo"\]\[data-tema="escuro"\]/.test(html) &&
  /data-paleta="noite-do-rio"/.test(html) &&
  /data-paleta="festa-colorida"/.test(html) &&
  /data-paleta="barro-cru"/.test(html));
document.querySelector("[data-paleta-opcao='branco-terracota']")?.click();

// Qualidade de vídeo: opções persistem nas Configurações
document.querySelector("[data-video-resolucao='1080p']")?.click();
document.querySelector("[data-video-espelhado='1']")?.click();
document.querySelector("[data-video-formato='mp4']")?.click();
await esperar(150);
checar("Qualidade de vídeo: resolução, espelhado e formato guardados",
  window.localStorage.getItem("povaria:video-resolucao") === "1080p" &&
  window.localStorage.getItem("povaria:video-espelhado") === "1" &&
  window.localStorage.getItem("povaria:video-formato-compartilhamento") === "mp4" &&
  document.querySelector("[data-video-resolucao='1080p']")
    ?.classList.contains("ativo") &&
  document.querySelector("[data-video-espelhado='1']")
    ?.classList.contains("ativo") &&
  document.querySelector("[data-video-formato='mp4']")
    ?.classList.contains("ativo"));

// Exportar esta variação (com a faixa semeada) e Exportar Ritmo
await ir("#/ritmo/jongo/jongo-do-tamandare", 700);
checar("Tela de Ritmo: menu dev ao lado do ícone de detalhes",
  document.querySelector("[data-menu-dev-botao]") &&
  document.querySelector(".ritmo-topo .botao-detalhes"));
document.querySelector("[data-menu-dev-botao]")?.click();
await esperar(150);
checar("Menu dev abre com Exportar Ritmo e Exportar esta variação",
  document.querySelector("[data-menu-dev]")?.hidden === false &&
  document.querySelector("[data-exportar-ritmo]") &&
  document.querySelector("[data-exportar-variacao]"));
document.querySelector("[data-exportar-variacao]")?.click();
await esperarAte(() => registro.downloads.some((d) => d.nome?.endsWith(".zip")));
const zipVariacaoDownload = registro.downloads.find((d) => d.nome?.includes("variacao"));
const zipVariacao = Buffer.from(zipVariacaoDownload.base64, "base64");
const arquivosVariacao = lerZipNode(zipVariacao);
const manifestoVariacao = JSON.parse(
  new TextDecoder().decode(arquivosVariacao.get("manifesto.json")));
checar("Exportar variação: zip válido com manifesto versionado",
  zipVariacaoDownload.nome === "povaria-variacao-jongo-jongo-do-tamandare.zip" &&
  manifestoVariacao.formato === "povaria-variacao" &&
  manifestoVariacao.versaoFormato === 1 &&
  manifestoVariacao.variacoes[0].slug === "jongo-do-tamandare" &&
  manifestoVariacao.arquivos.some((a) => a.papel === "audio-stem") &&
  manifestoVariacao.arquivos.every((a) => arquivosVariacao.has(a.caminho)));
checar("Exportar variação: faixa adicionada vai no zip (PCM + metadados)",
  manifestoVariacao.faixas.length === 1 &&
  manifestoVariacao.faixas[0].faixa.nome === "Minha faixa teste" &&
  arquivosVariacao.get(manifestoVariacao.faixas[0].arquivo)?.length === 192000 * 2);

await ir("#/ritmo/capoeira-angola/regional", 700);
document.querySelector("[data-menu-dev-botao]")?.click();
await esperar(150);
document.querySelector("[data-exportar-ritmo]")?.click();
await esperarAte(() => registro.downloads.some((d) => d.nome === "povaria-ritmo-capoeira-angola.zip"));
const zipRitmo = Buffer.from(
  registro.downloads.find((d) => d.nome === "povaria-ritmo-capoeira-angola.zip").base64,
  "base64");
const arquivosRitmo = lerZipNode(zipRitmo);
const manifestoRitmo = JSON.parse(
  new TextDecoder().decode(arquivosRitmo.get("manifesto.json")));
checar("Exportar Ritmo: zip com todas as variações, stems e imagens",
  manifestoRitmo.formato === "povaria-ritmo" &&
  manifestoRitmo.variacoes.length === 5 &&
  manifestoRitmo.loops.length === 5 &&
  manifestoRitmo.stems.length >= 18 &&
  arquivosRitmo.has("midia/loops/stems/capoeira-regional-berimbau.mp3") &&
  manifestoRitmo.arquivos.every((a) => arquivosRitmo.has(a.caminho)));

// Qualidade de vídeo aplicada: resolução no pedido à câmera,
// prévia espelhada, trilha espelhada e formato com reserva
await ir("#/ritmo/jongo/jongo-do-tamandare", 900);
if (document.querySelector("[data-painel-acoes]")?.hidden) {
  document.querySelector("[data-painel-acoes-botao]")?.click();
  await esperar(150);
}
const pedidosAntes = registro.pedidosMidia.length;
document.querySelector("[data-gravar-video]")?.click();
await esperar(800);
const pedidoVideo = registro.pedidosMidia.slice(pedidosAntes)
  .find((pedido) => pedido.video && typeof pedido.video === "object");
checar("Vídeo: resolução 1080p pedida à câmera e prévia espelhada",
  pedidoVideo?.video.width?.ideal === 1920 &&
  pedidoVideo?.video.height?.ideal === 1080 &&
  document.querySelector("[data-video-previa]")
    ?.classList.contains("espelhada"));
const botaoVideoQualidade = document.querySelector("[data-video-parar]");
botaoVideoQualidade.click();
await esperar(600);
const recorderVideo = [...registro.recorders].reverse()
  .find((r) => r.mimeType.startsWith("video/"));
checar("Vídeo: MP4 sem suporte cai para WebM com aviso honesto",
  recorderVideo?.mimeType.startsWith("video/webm") &&
  document.body.textContent.includes("não grava em MP4"));
checar("Vídeo: trilha gravada é a espelhada (canvas invertido)",
  recorderVideo?.stream.getVideoTracks()
    .some((t) => t.origem === "espelho") &&
  registro.canvas?._ctxSimulado.escalas.some(([x]) => x === -1));
botaoVideoQualidade.click(); // parar na contagem: cancela
await esperar(400);

// Com suporte a MP4 no aparelho, grava em MP4
registro.suportaMp4 = true;
await ir("#/configuracoes", 400);
document.querySelector("[data-video-resolucao='480p']")?.click();
document.querySelector("[data-video-espelhado='0']")?.click();
await esperar(150);
await ir("#/ritmo/jongo/jongo-do-tamandare", 900);
if (document.querySelector("[data-painel-acoes]")?.hidden) {
  document.querySelector("[data-painel-acoes-botao]")?.click();
  await esperar(150);
}
const pedidosAntes2 = registro.pedidosMidia.length;
document.querySelector("[data-gravar-video]")?.click();
await esperar(800);
const pedidoVideo2 = registro.pedidosMidia.slice(pedidosAntes2)
  .find((pedido) => pedido.video && typeof pedido.video === "object");
checar("Vídeo: 480p pedida e prévia sem espelho com a opção desligada",
  pedidoVideo2?.video.width?.ideal === 854 &&
  pedidoVideo2?.video.height?.ideal === 480 &&
  !document.querySelector("[data-video-previa]")
    ?.classList.contains("espelhada"));
document.querySelector("[data-video-parar]")?.click();
await esperar(600);
const recorderMp4 = [...registro.recorders].reverse()
  .find((r) => r.mimeType.startsWith("video/"));
checar("Vídeo: com suporte, grava no formato MP4 escolhido",
  recorderMp4?.mimeType.startsWith("video/mp4") &&
  recorderMp4?.opcoes.videoBitsPerSecond === 2500000 &&
  !recorderMp4?.stream.getVideoTracks()
    .some((t) => t.origem === "espelho"));
document.querySelector("[data-video-parar]")?.click(); // cancela na contagem
await esperar(400);
registro.suportaMp4 = false;

// Ida e volta em instalação limpa (IndexedDB novo)
const idbLimpo = new IDBFactory();
const limpo = criarDom("https://povaria.local/", {
  erros, idb: idbLimpo,
  preferencias: {
    "povaria:tour-boas-vindas": "feito",
    "povaria:modo-desenvolvedor": "1",
  },
});
await esperar(900);
const irLimpo = async (hash, ms = 700) => {
  limpo.window.location.hash = hash; await esperar(ms);
};
async function importarNaTela(seletor, bytes, nome) {
  await irLimpo("#/configuracoes", 400);
  const campo = limpo.document.querySelector(seletor);
  Object.defineProperty(campo, "files", {
    configurable: true, value: [arquivoFalso(bytes, nome)],
  });
  const antes = limpo.document.querySelector("[data-importar-resultado]")?.textContent;
  campo.dispatchEvent(new limpo.window.Event("change", { bubbles: true }));
  await esperarAte(() => {
    const el = limpo.document.querySelector("[data-importar-resultado]");
    return el && !el.hidden && el.textContent !== antes;
  });
  return limpo.document.querySelector("[data-importar-resultado]");
}

async function importarPelaPonte(seletorBotao, bytes, nome) {
  await irLimpo("#/configuracoes", 400);
  const antes = limpo.document.querySelector("[data-importar-resultado]")?.textContent;
  limpo.document.querySelector(seletorBotao)?.click();
  await esperar(200);
  limpo.window.dispatchEvent(new limpo.window.CustomEvent("povaria-arquivo", {
    detail: {
      tipo: seletorBotao.includes("variacao")
        ? "povaria-variacao" : "povaria-ritmo",
      nome,
      base64: Buffer.from(bytes).toString("base64"),
    },
  }));
  await esperarAte(() => {
    const el = limpo.document.querySelector("[data-importar-resultado]");
    return el && !el.hidden && el.textContent !== antes;
  });
  return limpo.document.querySelector("[data-importar-resultado]");
}

let resultado = await importarPelaPonte(
  "[data-importar-variacao-botao]", zipVariacao, "povaria-variacao-jongo.zip");
checar("Importar variação pela ponte nativa: seletor chamado com o tipo",
  limpo.registro.escolhasArquivo.includes("povaria-variacao"));
checar("Importar variação em instalação limpa: sucesso na tela",
  resultado.textContent.includes("importada") &&
  !resultado.classList.contains("importar-erro"));
checar("Importar variação: notificação padrão de sucesso aparece",
  [...limpo.document.querySelectorAll("[data-aviso-central]")].some((a) =>
    a.dataset.tipo === "sucesso" &&
    a.querySelector(".aviso-central-texto")?.textContent.includes("importada")));
await irLimpo("#/ritmo/jongo/jongo-do-tamandare", 900);
checar("Variação importada: faixa adicionada aparece no mixer",
  limpo.document.body.textContent.includes("Minha faixa teste"));

// Ritmo editado no zip atualiza pelo slug, sem apagar o resto
const manifestoEditado = JSON.parse(JSON.stringify(manifestoRitmo));
manifestoEditado.ritmo.nome = "Capoeira Angola Editada";
const arquivosEditados = new Map(arquivosRitmo);
arquivosEditados.set("manifesto.json",
  new TextEncoder().encode(JSON.stringify(manifestoEditado)));
resultado = await importarPelaPonte(
  "[data-importar-ritmo-botao]", criarZipNode(arquivosEditados), "ritmo-editado.zip");
checar("Importar Ritmo pela ponte nativa: seletor chamado com o tipo",
  limpo.registro.escolhasArquivo.includes("povaria-ritmo"));
checar("Importar Ritmo: atualizado pelo slug",
  resultado.textContent.includes("atualizado"));
checar("Importar Ritmo: notificação padrão de sucesso aparece",
  [...limpo.document.querySelectorAll("[data-aviso-central]")].some((a) =>
    a.dataset.tipo === "sucesso" &&
    a.querySelector(".aviso-central-texto")?.textContent.includes("atualizado")));
const avisoSumiu = await esperarAte(() =>
  ![...limpo.document.querySelectorAll("[data-aviso-central]")].some((a) =>
    a.querySelector(".aviso-central-texto")?.textContent.includes("atualizado")),
  6000);
checar("Notificação padrão da importação some sozinha", avisoSumiu);
await irLimpo("#/", 700);
checar("Ritmo importado aparece editado e os outros continuam",
  limpo.document.body.textContent.includes("Capoeira Angola Editada") &&
  limpo.document.body.textContent.includes("Jongo") &&
  limpo.document.body.textContent.includes("Coco"));

// Cancelar e erro do seletor nativo aparecem na tela
await irLimpo("#/configuracoes", 400);
limpo.document.querySelector("[data-importar-ritmo-botao]")?.click();
await esperar(150);
limpo.window.dispatchEvent(new limpo.window.CustomEvent("povaria-arquivo", {
  detail: { tipo: "povaria-ritmo", cancelado: true },
}));
await esperar(300);
checar("Seletor cancelado: notificação padrão aparece",
  [...limpo.document.querySelectorAll("[data-aviso-central]")].some((a) =>
    a.querySelector(".aviso-central-texto")?.textContent.includes("cancelada")));
checar("Seletor cancelado: aviso na tela, sem erro",
  limpo.document.querySelector("[data-importar-resultado]")
    ?.textContent.includes("cancelada") &&
  !limpo.document.querySelector("[data-importar-resultado]")
    ?.classList.contains("importar-erro"));
limpo.window.dispatchEvent(new limpo.window.CustomEvent("povaria-arquivo", {
  detail: { tipo: "povaria-ritmo", erro: "permissao negada" },
}));
await esperar(300);
checar("Erro ao ler o arquivo: mostrado na tela",
  limpo.document.querySelector("[data-importar-resultado]")
    ?.classList.contains("importar-erro") &&
  limpo.document.querySelector("[data-importar-resultado]")
    ?.textContent.includes("permissao negada"));

// Erros de importação na tela, sem quebrar o catálogo
resultado = await importarNaTela(
  "[data-importar-ritmo]", Buffer.from("isto nao e um zip"), "quebrado.zip");
checar("Zip inválido: erro claro na tela",
  resultado.classList.contains("importar-erro") &&
  resultado.textContent.includes("zip"));
checar("Importar com erro: notificação padrão de erro aparece",
  [...limpo.document.querySelectorAll("[data-aviso-central]")].some((a) =>
    a.dataset.tipo === "erro" &&
    a.querySelector(".aviso-central-texto")?.textContent.includes("zip")));
resultado = await importarNaTela(
  "[data-importar-ritmo]", zipVariacao, "variacao-no-lugar-errado.zip");
checar("Variação no Importar Ritmo: erro de tipo na tela",
  resultado.classList.contains("importar-erro") &&
  resultado.textContent.includes("variação"));
const semAudio = new Map(arquivosVariacao);
const manifestoSemAudio = JSON.parse(JSON.stringify(manifestoVariacao));
manifestoSemAudio.arquivos = manifestoSemAudio.arquivos
  .filter((a) => a.papel !== "audio-stem");
semAudio.set("manifesto.json",
  new TextEncoder().encode(JSON.stringify(manifestoSemAudio)));
resultado = await importarNaTela(
  "[data-importar-variacao]", criarZipNode(semAudio), "sem-audio.zip");
checar("Mídia referenciada fora do zip: importação recusada com motivo",
  resultado.classList.contains("importar-erro") &&
  resultado.textContent.includes("não veio no zip"));
await irLimpo("#/", 600);
checar("Catálogo intacto depois dos erros",
  limpo.document.body.textContent.includes("Capoeira Angola Editada"));

// Persistência: reabrir (mesmo IndexedDB) mantém o importado
const reaberto = criarDom("https://povaria.local/", {
  erros, idb: idbLimpo,
  preferencias: { "povaria:tour-boas-vindas": "feito" },
});
await esperar(900);
checar("Importado persiste ao reabrir o app",
  reaberto.document.body.textContent.includes("Capoeira Angola Editada"));

// Desativar o modo: grupo e menu somem
await ir("#/sobre", 400);
const nome2 = document.querySelector("[data-nome-apoena]");
for (let i = 0; i < 5; i++) { nome2.click(); await esperar(60); }
await esperar(300);
checar("5 toques de novo desativam, com notificação",
  window.localStorage.getItem("povaria:modo-desenvolvedor") === "0" &&
  document.body.textContent.includes("Modo desenvolvedor desativado"));
await ir("#/configuracoes", 400);
const grupoOculto = document.querySelector("[data-grupo-desenvolvedor]")?.hidden;
await ir("#/ritmo/jongo", 700);
checar("Sem o modo: grupo e menu dev somem",
  grupoOculto === true && !document.querySelector("[data-menu-dev-botao]"));

// Regressão rápida v0.25
await ir("#/", 600);
checar("Regressão: Home em Slide hero",
  document.querySelector("#lista-ritmos-home .variacoes-slide .variacao-hero-texto"));
document.querySelector("[data-visualizacao='grid']")?.click();
await esperar(500);
checar("Regressão: Grid simplificado continua",
  document.querySelector(".variacoes-grid .variacao-card[data-cor-ritmo] .variacao-nome") &&
  !document.querySelector(".variacoes-grid .variacao-capa"));
// Loja (v0.29): 3 produtos por linha, cards menores, detalhe abre
await ir("#/loja", 600);
const cardsLoja = [...document.querySelectorAll("[data-loja-grade] [data-loja-card]")];
checar("Loja: 3 produtos por linha, cards menores (CSS)",
  document.querySelector("[data-loja-pagina]") &&
  cardsLoja.length >= 3 &&
  /\.loja-grade \{[^}]*grid-template-columns: repeat\(3, minmax\(0, 1fr\)\);/.test(html) &&
  /\.loja-grade \.produto-texto strong \{[^}]*font-size: 0\.82rem;/.test(html) &&
  /\.loja-grade \.produto-valor \{[^}]*font-size: 0\.88rem;/.test(html));
checar("Loja: foto, nome, valor, selo Exemplo, busca e filtro mantidos",
  cardsLoja.every((c) => c.querySelector(".produto-foto") &&
    c.querySelector(".produto-texto strong")?.textContent.trim()) &&
  cardsLoja.some((c) => c.querySelector(".produto-valor")) &&
  cardsLoja.some((c) => c.querySelector(".selo-exemplo")) &&
  document.querySelector("[data-loja-campo-busca]") &&
  document.querySelectorAll("[data-loja-filtro]").length === 3);
document.querySelector("[data-loja-filtro='aprender']")?.click();
await esperar(300);
checar("Loja: filtro Aprender continua funcionando",
  [...document.querySelectorAll("[data-loja-card]")]
    .filter((c) => !c.closest("li").hidden)
    .every((c) => c.dataset.lojaTipo === "aprender"));
document.querySelector("[data-loja-filtro='todos']")?.click();
await esperar(300);
const hrefProduto = cardsLoja[0]?.getAttribute("href") || "";
await ir(hrefProduto, 600);
checar("Loja: card aponta para o detalhe e o detalhe abre",
  hrefProduto.startsWith("#/produto/") &&
  window.location.hash.startsWith("#/produto/") &&
  document.querySelector(".produto-galeria"));
if (erros.length) console.log("ERROS JS:", erros);
checar("Sem erros de JS e sem código vazado",
  erros.length === 0 &&
  !document.querySelector("#conteudo").textContent.includes("function renderHome") &&
  !document.querySelector("#conteudo").textContent.includes("__POVARIA_CATALOGO__"));

console.log(`\n${ok} checagens OK, ${falhas.length} falhas`);
if (falhas.length) { console.log(falhas.join("\n")); process.exit(1); }
process.exit(0);
