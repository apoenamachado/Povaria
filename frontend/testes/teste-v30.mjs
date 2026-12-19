// Teste executando o artefato final (povaria-teste.html) em jsdom,
// com WebAudio/getUserMedia/MediaRecorder, Cache Storage e pontes
// nativas simuladas: v0.30 — Limpar Cache (zera IndexedDB, caches
// do Povaria, preferências e estado local; volta aos ritmos de
// fábrica; Downloads fora do app não são apagados) e Apagar
// Ritmos (base suprimida + importados/pacote/favoritos apagados;
// Home/Ritmos/busca/Favoritos vazios sem quebrar; importar zip
// traz só o ritmo importado; Limpar Cache restaura a fábrica),
// com confirmação em janela e notificação padrão; regressão
// v0.29 (Grid simplificado, Loja 3 por linha, loop, temas,
// importar/exportar, favoritos) e entrada na Tela de Ritmo com
// câmera/áudio preparados do zero (resíduo solto, ponte nativa
// cancelada, AudioContext retomado, painéis resetados, gravar de
// novo funcionando).
// Uso: node frontend/testes/teste-v30.mjs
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
const verificar = checar;
async function esperarAte(condicao, descricao = "", limiteMs = 10000) {
  const inicio = Date.now();
  while (Date.now() - inicio < limiteMs) {
    if (condicao()) return true;
    await esperar(120);
  }
  throw new Error(`tempo esgotado esperando: ${descricao}`);
}

async function semearFaixa(idb = indexedDB) {
  const pcm = new Int16Array(192000);
  pcm[1000] = 20000;
  await new Promise((resolve, reject) => {
    const pedido = idb.open("povaria", 1);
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
async function lerFaixas(idb = indexedDB) {
  return new Promise((resolve, reject) => {
    const pedido = idb.open("povaria", 1);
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
    async resume() { registro.retomadasContexto += 1; this.state = "running"; }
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
    escolhasArquivo: [], suportaMp4: false, canvas: null, streams: [], trilhasParadas: 0, retomadasContexto: 0,
    caches: new Map(["povaria-shell-v1", "povaria-midia-v1", "povaria-dados-v1", "outro-cache"].map((n) => [n, new Map()])),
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
      window.caches = {
        keys: async () => [...registro.caches.keys()],
        delete: async (nome) => registro.caches.delete(nome),
        open: async (nome) => {
          if (!registro.caches.has(nome)) registro.caches.set(nome, new Map());
          const mapa = registro.caches.get(nome);
          return {
            match: async (chave) => mapa.get(String(chave?.url || chave)),
            put: async (chave, resposta) => { mapa.set(String(chave?.url || chave), resposta); },
            delete: async (chave) => mapa.delete(String(chave?.url || chave)),
          };
        },
      };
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
            const novaTrilha = (kind, extra = {}) => ({
              kind, parada: false, ...extra,
              stop() { if (!this.parada) { this.parada = true; registro.trilhasParadas += 1; } },
            });
            if (pedido.video) trilhas.push(novaTrilha("video"));
            if (pedido.audio) {
              trilhas.push(novaTrilha("audio", {
                getSettings: () => ({ latency: 0.02, channelCount: 2, sampleRate: 48000 }),
              }));
            }
            const stream = {
              getTracks: () => trilhas,
              getVideoTracks: () => trilhas.filter((t) => t.kind === "video"),
              getAudioTracks: () => trilhas.filter((t) => t.kind === "audio"),
            };
            registro.streams.push(stream);
            return stream;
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

// ---------------------------------------------------------------------------
// v0.30: Limpar Cache e Apagar Ritmos no modo desenvolvedor
// ---------------------------------------------------------------------------

async function lerChaves(idb = indexedDB) {
  return new Promise((resolve, reject) => {
    const pedido = idb.open("povaria", 1);
    pedido.onupgradeneeded = () => pedido.result.createObjectStore("kv");
    pedido.onsuccess = () => {
      const banco = pedido.result;
      const tx = banco.transaction("kv", "readonly");
      const get = tx.objectStore("kv").getAllKeys();
      get.onsuccess = () => { banco.close(); resolve(get.result.map(String)); };
      get.onerror = () => reject(get.error);
    };
    pedido.onerror = () => reject(pedido.error);
  });
}

async function semearExtras(idb = indexedDB) {
  // Pacote offline baixado, camada importada (capoeira renomeada),
  // mídia importada e mídia em cache: tudo que Apagar Ritmos e
  // Limpar Cache precisam remover.
  await new Promise((resolve, reject) => {
    const pedido = idb.open("povaria", 1);
    pedido.onsuccess = () => {
      const banco = pedido.result;
      const tx = banco.transaction("kv", "readwrite");
      const loja = tx.objectStore("kv");
      loja.put({ ritmos: [{ slug: "baixado", nome: "Baixado" }] }, "catalogo");
      loja.put({ versao: "teste" }, "manifesto");
      loja.put({ offlineAtivo: true, ritmosSelecionados: null }, "estado");
      loja.put({
        ritmos: [{
          slug: "capoeira-angola", nome: "Capoeira Importada",
          descricao: "Nome vindo da camada importada.",
        }],
        variacoes: [], loops: [], stems: [], instrumentos: [],
      }, "importado:catalogo");
      loja.put(new Blob(["midia-importada"]), "importado:midia:midia/ritmos/jongo.jpg");
      loja.put(new Blob(["midia-cache"]), "midia-cache:/api/pacote/midia/x.mp3");
      tx.oncomplete = () => { banco.close(); resolve(); };
      tx.onerror = () => reject(tx.error);
    };
    pedido.onerror = () => reject(pedido.error);
  });
}

function fotoPreferencias(window) {
  const foto = {};
  for (let i = 0; i < window.localStorage.length; i++) {
    const chave = window.localStorage.key(i);
    foto[chave] = window.localStorage.getItem(chave);
  }
  return foto;
}

const preferenciasV30 = {
  "povaria:tour-boas-vindas": "feito",
  "povaria:modo-desenvolvedor": "1",
  "povaria:favoritos-variacoes": JSON.stringify([
    "jongo/jongo-do-tamandare", "capoeira-angola/regional",
  ]),
  "povaria:tema": "escuro",
  "povaria:paleta": "terra-e-ouro",
  "povaria:visualizacao-ritmos": "lista",
  "povaria:perfil": JSON.stringify({ nome: "Apoena", cidade: "Brasília" }),
  "povaria:notificacoes-vistas": JSON.stringify(["novidade-jongo"]),
  "povaria:video-limite": "120",
  "povaria:offlineAtivo": "1",
};

await semearFaixa();
await semearExtras();
const erros = [];
const { window, document, registro } = criarDom("https://povaria.local/", {
  erros, preferencias: preferenciasV30,
});
await esperarAte(() => document.querySelector("#lista-ritmos-home"),
  "home com ritmos");

// Versões: v0.30 no topo explicando os dois botões e a recuperação.
window.location.hash = "#/versoes";
await esperarAte(() => document.querySelector("[data-versao-atual]")?.textContent === "0.30-teste", "versões");
verificar("v0.30 no topo de Versões",
  document.querySelector("[data-versao-item] strong")?.textContent === "v0.30-teste");
verificar("Versões explicam Limpar Cache e Apagar Ritmos",
  document.body.textContent.includes("Limpar Cache apaga tudo") &&
  document.body.textContent.includes("Apagar Ritmos apaga todos os dados de ritmo") &&
  document.body.textContent.includes("Downloads não são apagados"));

// Ajuda explica limpeza e recuperação.
window.location.hash = "#/ajuda";
await esperarAte(() => document.body.textContent.includes("Modo desenvolvedor e limpeza"),
  "ajuda com limpeza");
verificar("Ajuda documenta sem ritmo e recuperação",
  document.body.textContent.includes("ficam vazios até importar um zip de ritmo") &&
  document.body.textContent.includes("Limpar Cache é o caminho para os ritmos de fábrica"));

// Estado inicial: camada importada visível, favoritos presentes.
window.location.hash = "#/home";
await esperarAte(() => document.querySelector("#lista-ritmos-home"), "home inicial");
verificar("camada importada visível antes de apagar",
  document.body.textContent.includes("Capoeira Importada"));
verificar("favoritos de variação presentes antes de apagar",
  document.querySelectorAll("[data-favorito-variacao-card]").length === 2);

// Exporta a capoeira antes de apagar: o zip é a volta depois.
window.location.hash = "#/ritmo/capoeira-angola/regional";
await esperarAte(() => document.querySelector("[data-exportar-ritmo]"),
  "menu exportar na Tela de Ritmo");
document.querySelector("[data-exportar-ritmo]").click();
await esperarAte(() => registro.downloads.length >= 1, "zip do ritmo exportado");
const zipCapoeira = Buffer.from(registro.downloads.at(-1).base64, "base64");
verificar("zip exportado para reimportar depois", zipCapoeira.length > 1000);

// Configurações > Desenvolvedor: botões presentes só com o modo.
window.location.hash = "#/configuracoes";
await esperarAte(() => document.querySelector("[data-apagar-ritmos]"),
  "botões de limpeza");
verificar("grupo desenvolvedor visível com modo ativo",
  !document.querySelector("[data-grupo-desenvolvedor]").hidden);
verificar("botões Limpar Cache e Apagar Ritmos presentes",
  document.querySelector("[data-limpar-cache]")?.textContent.trim() === "Limpar Cache" &&
  document.querySelector("[data-apagar-ritmos]")?.textContent.trim() === "Apagar Ritmos");

// Cancelar a confirmação não apaga nada.
document.querySelector("[data-apagar-ritmos]").click();
await esperarAte(() => !document.querySelector("[data-confirmacao-limpeza]").hidden,
  "confirmação de Apagar Ritmos aberta");
const textoApagar = document.querySelector("[data-confirmacao-texto]").textContent;
verificar("confirmação de Apagar Ritmos é clara e sem volta",
  textoApagar.includes("todos os dados de ritmo") &&
  textoApagar.includes("importar um zip de ritmo") &&
  textoApagar.includes("Limpar Cache") &&
  textoApagar.includes("Downloads continuam") &&
  textoApagar.includes("Não dá para desfazer"));
document.querySelector("[data-confirmacao-cancelar]").click();
await esperarAte(() => document.querySelector("[data-confirmacao-limpeza]").hidden,
  "confirmação cancelada fecha");
verificar("cancelar não apaga nada",
  window.localStorage.getItem("povaria:ritmos-apagados") === null &&
  window.localStorage.getItem("povaria:favoritos-variacoes") !== null);

// Apagar Ritmos confirmado.
document.querySelector("[data-apagar-ritmos]").click();
await esperarAte(() => !document.querySelector("[data-confirmacao-limpeza]").hidden,
  "confirmação reaberta");
document.querySelector("[data-confirmacao-confirmar]").click();
await esperarAte(() => document.querySelector("[data-confirmacao-limpeza]").hidden,
  "janela fecha ao concluir");
await esperarAte(() => [...document.querySelectorAll(".aviso-central-texto")]
  .some((n) => n.textContent.includes("Ritmos apagados")),
  "notificação padrão de ritmos apagados");
verificar("notificação padrão ao concluir Apagar Ritmos", true);
verificar("marca de ritmos apagados e favoritos removidos",
  window.localStorage.getItem("povaria:ritmos-apagados") === "1" &&
  window.localStorage.getItem("povaria:favoritos-variacoes") === null &&
  window.localStorage.getItem("povaria:offlineAtivo") === null);
const chavesAposApagar = await lerChaves();
verificar("importados e pacote offline apagados do IndexedDB",
  !chavesAposApagar.some((c) => c.startsWith("importado:")) &&
  !chavesAposApagar.includes("catalogo") &&
  !chavesAposApagar.includes("manifesto") &&
  !chavesAposApagar.includes("estado") &&
  !chavesAposApagar.some((c) => c.startsWith("midia-cache:")));
verificar("faixas, vídeos e áudios registrados continuam",
  chavesAposApagar.some((c) => c.startsWith("faixas:")) &&
  chavesAposApagar.includes("videos:meus") &&
  chavesAposApagar.includes("audios:exportados"));
verificar("caches de mídia/dados apagados, shell e alheios ficam",
  !registro.caches.has("povaria-midia-v1") &&
  !registro.caches.has("povaria-dados-v1") &&
  registro.caches.has("povaria-shell-v1") &&
  registro.caches.has("outro-cache"));
verificar("preferências e modo desenvolvedor continuam",
  window.localStorage.getItem("povaria:modo-desenvolvedor") === "1" &&
  window.localStorage.getItem("povaria:tema") === "escuro" &&
  !document.querySelector("[data-grupo-desenvolvedor]").hidden);

// Home vazia honesta: sem ritmos, sem favoritos, busca presente.
window.location.hash = "#/home";
await esperarAte(() => document.querySelector("#busca-home") &&
  document.querySelector("[data-sem-ritmos]"), "home vazia");
verificar("Home sem ritmos e sem Favoritos",
  document.querySelectorAll(".grupo-ritmo").length === 0 &&
  document.querySelectorAll("[data-favorito-variacao-card]").length === 0 &&
  document.querySelector("[data-sem-ritmos]").textContent.includes("Importe um zip"));
const buscaHome = document.querySelector("#busca-home");
buscaHome.value = "jongo";
buscaHome.dispatchEvent(new window.Event("input", { bubbles: true }));
await esperarAte(() => !document.querySelector("#busca-vazia").hidden,
  "busca vazia na Home");
verificar("busca na Home não encontra ritmo apagado",
  document.querySelectorAll(".grupo-ritmo").length === 0);

// Ritmos vazio honesto, com busca.
window.location.hash = "#/ritmos";
await esperarAte(() => document.querySelector("#busca-ritmos") &&
  document.querySelector("[data-sem-ritmos]"), "ritmos vazio");
const buscaRitmos = document.querySelector("#busca-ritmos");
buscaRitmos.value = "capoeira";
buscaRitmos.dispatchEvent(new window.Event("input", { bubbles: true }));
await esperarAte(() => !document.querySelector("#busca-vazia").hidden,
  "busca vazia em Ritmos");
verificar("Ritmos e busca vazios sem quebrar",
  document.querySelectorAll(".grupo-ritmo").length === 0 &&
  document.body.textContent.includes("Nenhum ritmo neste aparelho"));

// Instrumentos e Loja não são dados de ritmo: continuam.
window.location.hash = "#/instrumentos";
await esperarAte(() => document.body.textContent.includes("Candongueiro"),
  "instrumentos continuam");
window.location.hash = "#/loja";
await esperarAte(() => document.querySelectorAll(".produto-card").length > 0,
  "loja continua");
verificar("Loja continua com produtos (3 por linha, regressão v0.29)",
  document.querySelector(".loja-grade") !== null &&
  document.querySelectorAll(".produto-card").length >= 6);

// Meus Arquivos mantém vídeo e áudio registrados.
window.location.hash = "#/meus-arquivos";
await esperarAte(() => document.body.textContent.includes("Áudios (1)"),
  "arquivos mantidos");
verificar("Meus Arquivos mantém registros após Apagar Ritmos",
  document.body.textContent.includes("Vídeos (1)"));

// Reabrir com o mesmo aparelho: continua sem ritmos.
const reaberto = criarDom("https://povaria.local/", {
  erros: [], preferencias: fotoPreferencias(window),
});
await esperarAte(() => reaberto.document.querySelector("[data-sem-ritmos]"),
  "reabertura sem ritmos");
verificar("reabrir mantém ritmos apagados (base suprimida)",
  reaberto.document.querySelectorAll(".grupo-ritmo").length === 0);
reaberto.window.close();

// Importar variação sozinha sem o ritmo: recusa honesta.
window.location.hash = "#/configuracoes";
await esperarAte(() => document.querySelector("[data-apagar-ritmos]"),
  "configurações de volta");
window.dispatchEvent(new window.CustomEvent("povaria-arquivo", {
  detail: {
    tipo: "povaria-variacao", nome: "variacao.zip",
    base64: zipCapoeira.toString("base64"),
  },
}));
await esperarAte(() => document.querySelector("[data-importar-resultado]")
  ?.textContent.includes("Importação recusada"),
  "importação recusada com erro claro");
verificar("importar tipo errado/sem ritmo mostra erro, sem quebrar", true);

// Importar o zip do ritmo traz só ele de volta.
window.dispatchEvent(new window.CustomEvent("povaria-arquivo", {
  detail: {
    tipo: "povaria-ritmo", nome: "capoeira-angola.zip",
    base64: zipCapoeira.toString("base64"),
  },
}));
await esperarAte(() => document.querySelector("[data-importar-resultado]")
  ?.textContent.includes("adicionado"),
  "ritmo reimportado");
window.location.hash = "#/home";
await esperarAte(() => document.querySelectorAll(".grupo-ritmo").length === 1,
  "só o ritmo importado na Home");
verificar("importar traz só o ritmo do zip, fábrica continua suprimida",
  document.querySelector(".grupo-ritmo")?.textContent.includes("Capoeira Importada") &&
  ![...document.querySelectorAll(".grupo-ritmo")]
    .some((g) => g.textContent.includes("Jongo")) &&
  !document.querySelector("[data-sem-ritmos]"));
const buscaVolta = document.querySelector("#busca-home");
buscaVolta.value = "jongo";
buscaVolta.dispatchEvent(new window.Event("input", { bubbles: true }));
await esperarAte(() => !document.querySelector("#busca-vazia").hidden,
  "jongo continua fora da busca");
verificar("busca não ressuscita ritmo de fábrica", true);

// Apaga de novo e limpa o cache: fábrica volta, tudo zera.
window.location.hash = "#/configuracoes";
await esperarAte(() => document.querySelector("[data-apagar-ritmos]"),
  "configurações para apagar de novo");
document.querySelector("[data-apagar-ritmos]").click();
await esperarAte(() => !document.querySelector("[data-confirmacao-limpeza]").hidden,
  "confirmação apagar de novo");
document.querySelector("[data-confirmacao-confirmar]").click();
await esperarAte(() => document.querySelector("[data-confirmacao-limpeza]").hidden,
  "apagado de novo");
window.location.hash = "#/home";
await esperarAte(() => document.querySelector("#busca-home") &&
  document.querySelector("[data-sem-ritmos]"),
  "vazio antes do Limpar Cache");

window.location.hash = "#/configuracoes";
await esperarAte(() => document.querySelector("[data-limpar-cache]"),
  "botão Limpar Cache");
document.querySelector("[data-limpar-cache]").click();
await esperarAte(() => !document.querySelector("[data-confirmacao-limpeza]").hidden,
  "confirmação de Limpar Cache aberta");
const textoCache = document.querySelector("[data-confirmacao-texto]").textContent;
verificar("confirmação de Limpar Cache é clara, Downloads fora",
  textoCache.includes("tudo que o app criou") &&
  textoCache.includes("primeira abertura") &&
  textoCache.includes("Downloads NÃO são apagados") &&
  textoCache.includes("Não dá para desfazer"));
document.querySelector("[data-confirmacao-confirmar]").click();
await esperarAte(() => document.querySelector("[data-confirmacao-limpeza]").hidden,
  "limpeza concluída fecha janela");
await esperarAte(() => [...document.querySelectorAll(".aviso-central-texto")]
  .some((n) => n.textContent.includes("Cache limpo")),
  "notificação padrão de cache limpo");
verificar("notificação padrão ao concluir Limpar Cache", true);
verificar("preferências e estado local zerados",
  Object.keys(fotoPreferencias(window))
    .every((c) => !c.startsWith("povaria:")));
verificar("modo desenvolvedor desligado e grupo oculto",
  document.querySelector("[data-grupo-desenvolvedor]").hidden);
verificar("tema e paleta de fábrica repintados na hora",
  document.documentElement.dataset.tema === "claro" &&
  document.documentElement.dataset.paleta === "branco-terracota");
verificar("configurações de fábrica repintadas (Slide, 1 min, microfone nativo)",
  document.querySelector('[data-visualizacao-padrao="slide"]')
    ?.getAttribute("aria-pressed") === "true" &&
  document.querySelector('[data-video-limite="60"]')
    ?.getAttribute("aria-pressed") === "true" &&
  document.querySelector('[data-microfone-modo="nativo"]')
    ?.getAttribute("aria-pressed") === "true");
const chavesAposCache = await lerChaves();
verificar("IndexedDB zerado (faixas, vídeos, áudios, importados)",
  chavesAposCache.length === 0);
verificar("caches do Povaria apagados, cache alheio fica",
  ![...registro.caches.keys()].some((n) => n.startsWith("povaria-")) &&
  registro.caches.has("outro-cache"));

// Ritmos de fábrica de volta na hora, sem o nome importado.
window.location.hash = "#/home";
await esperarAte(() => document.querySelectorAll(".grupo-ritmo").length >= 4,
  "ritmos de fábrica de volta");
verificar("Limpar Cache restaura ritmos de fábrica",
  [...document.querySelectorAll(".grupo-ritmo")]
    .some((g) => g.textContent.includes("Jongo")) &&
  [...document.querySelectorAll(".grupo-ritmo")]
    .some((g) => g.textContent.includes("Capoeira Angola")) &&
  ![...document.querySelectorAll(".grupo-ritmo")]
    .some((g) => g.textContent.includes("Capoeira Importada")) &&
  document.querySelectorAll("[data-favorito-variacao-card]").length === 0);

// Meus Arquivos vazio; tour pendente para a próxima abertura.
window.location.hash = "#/meus-arquivos";
await esperarAte(() => document.body.textContent.includes("Áudios (0)"),
  "arquivos zerados");
verificar("Meus Arquivos zerado após Limpar Cache",
  document.body.textContent.includes("Vídeos (0)"));
verificar("tour de boas-vindas pendente para a próxima abertura",
  window.localStorage.getItem("povaria:tour-boas-vindas") === null &&
  !document.querySelector("[data-tour-passo]"));


// Entrada na Tela de Ritmo com câmera/áudio preparados do zero
// (v0.30): abre a câmera numa visita, sai com resíduo simulado
// (AudioContext suspenso) e reabre — resíduo solto, ponte nativa
// cancelada, áudio retomado, painéis resetados, câmera NÃO abre
// sozinha e gravar de novo funciona.
window.location.hash = "#/ritmo/jongo/jongo-do-tamandare";
await esperarAte(() => document.querySelector("[data-player]"),
  "tela de ritmo para mídia");
verificar("painéis de gravação nascem fechados e prontos",
  document.querySelector("[data-gravacao-painel]").hidden &&
  document.querySelector("[data-video-modal]").hidden &&
  document.querySelector("[data-gravacao-iniciar]").dataset.estado === "pronto" &&
  document.querySelector("[data-video-iniciar]").dataset.estado === "pronto");
if (document.querySelector("[data-painel-acoes]").hidden) {
  document.querySelector("[data-painel-acoes-botao]").click();
  await esperar(150);
}
const pedidosAntesCamera = registro.pedidosMidia.length;
document.querySelector("[data-gravar-video]").click();
await esperarAte(() => registro.pedidosMidia.length > pedidosAntesCamera &&
  !document.querySelector("[data-video-previa]").hidden,
  "câmera aberta na prévia");
const streamCamera = registro.streams.at(-1);
verificar("câmera abre só no Gravar Vídeo, com trilhas vivas",
  streamCamera.getTracks().length === 2 &&
  streamCamera.getTracks().every((t) => !t.parada));
// Grava de verdade (recorder nasce) e sai da tela no meio.
document.querySelector("[data-video-iniciar]").click();
await esperarAte(() => registro.recorders.some((r) => r.mimeType.startsWith("video/")),
  "gravação de vídeo em curso");
const cancelarAntes = registro.ponte.cancelar;
const retomadasAntes = registro.retomadasContexto;
const pedidosAntesReabrir = registro.pedidosMidia.length;
registro.contexto.state = "suspended"; // resíduo: áudio suspenso
window.location.hash = "#/ritmo/capoeira-angola/regional";
await esperarAte(() => document.querySelector("[data-player]") &&
  document.body.textContent.includes("Regional"),
  "outra Tela de Ritmo aberta");
await esperar(300);
verificar("sair/reabrir solta câmera e microfone da visita anterior",
  streamCamera.getTracks().every((t) => t.parada));
verificar("entrada cancela captura nativa pendurada e retoma o áudio",
  registro.ponte.cancelar > cancelarAntes &&
  registro.retomadasContexto > retomadasAntes &&
  registro.contexto.state === "running");
verificar("câmera não abre sozinha ao entrar na Tela de Ritmo",
  registro.pedidosMidia.length === pedidosAntesReabrir &&
  document.querySelector("[data-video-modal]").hidden &&
  document.querySelector("[data-video-previa]").hidden);
verificar("painéis resetados na nova visita",
  document.querySelector("[data-gravacao-painel]").hidden &&
  document.querySelector("[data-gravacao-iniciar]").dataset.estado === "pronto" &&
  document.querySelector("[data-video-iniciar]").dataset.estado === "pronto" &&
  document.querySelector("[data-tocar]").getAttribute("aria-label") === "Tocar");
// Gravar de novo funciona: faixa nativa e vídeo.
const iniciarNativoAntes = registro.ponte.iniciar.length;
document.querySelector("[data-adicionar-faixa]").click();
await esperar(150);
document.querySelector("[data-gravacao-iniciar]").click();
await esperarAte(() => registro.ponte.iniciar.length > iniciarNativoAntes &&
  document.querySelector("[data-gravacao-iniciar]").dataset.estado === "gravando",
  "gravar faixa de novo após reabrir");
verificar("gravar faixa de novo funciona após a preparação", true);
document.querySelector("[data-gravacao-iniciar]").click(); // parar na contagem cancela
await esperarAte(() =>
  document.querySelector("[data-gravacao-iniciar]").dataset.estado === "pronto",
  "parar na contagem volta a pronto");
if (document.querySelector("[data-painel-acoes]").hidden) {
  document.querySelector("[data-painel-acoes-botao]").click();
  await esperar(150);
}
const recordersAntes = registro.recorders.length;
document.querySelector("[data-gravar-video]").click();
await esperarAte(() => !document.querySelector("[data-video-previa]").hidden,
  "câmera reabre para gravar de novo");
document.querySelector("[data-video-iniciar]").click();
await esperarAte(() => registro.recorders.length > recordersAntes,
  "gravar vídeo de novo após reabrir");
verificar("gravar vídeo de novo funciona após a preparação", true);
document.querySelector("[data-video-iniciar]").click(); // cancela na contagem
await esperar(400);
window.location.hash = "#/home";
await esperarAte(() => document.querySelector("#lista-ritmos-home"),
  "volta para Home");

// Regressão v0.29: Grid simplificado e loop tocando.
window.location.hash = "#/ritmos";
await esperarAte(() => document.querySelector("[data-visualizacao]"),
  "ritmos para regressão");
document.querySelector('[data-visualizacao="grid"]').click();
await esperarAte(() => document.querySelector(".variacoes-grid .variacao-card"),
  "grid simplificado");
const cardGrid = document.querySelector(".variacoes-grid .variacao-card");
verificar("Grid v0.29: card retangular só cor e nome, 3 por linha",
  !cardGrid.querySelector("img") &&
  Boolean(cardGrid.dataset.corRitmo) &&
  cardGrid.textContent.trim().length > 0 &&
  html.includes("grid-template-columns: repeat(3, minmax(0, 1fr))"));
window.location.hash = "#/ritmo/jongo/jongo-do-tamandare";
await esperarAte(() => document.querySelector("[data-tocar]"), "tela de ritmo");
document.querySelector("[data-tocar]").click();
await esperarAte(() => registro.fontes.length >= 3, "loop tocando");
verificar("loop do Tamandaré toca (regressão)", registro.fontes.length >= 3);
document.querySelector("[data-tocar]").click();

verificar("zero erros de JS", erros.length === 0);
if (erros.length) console.log("ERROS:", erros);
verificar("sem código vazado na tela",
  !document.querySelector("#conteudo").textContent.includes("function renderHome") &&
  !document.querySelector("#conteudo").textContent.includes("prepararMidiaTelaRitmo"));

console.log(`\n${ok}/${ok + falhas.length} verificações OK`);
if (falhas.length) console.log("FALHAS:", falhas);
process.exit(falhas.length ? 1 : 0);
