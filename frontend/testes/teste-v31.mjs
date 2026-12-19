// Teste executando o artefato final (povaria-teste.html) em jsdom,
// com WebAudio/getUserMedia e ponte nativa simulados: v0.31 —
// botão "Detectar latência" ao lado de cada Valor padrão de
// ajuste. O microfone simulado devolve os cliques tocados com
// atraso conhecido: áudio pela captura nativa (300 ms -> campo
// −310 ms, somando os 10 ms de saída que o aparelho simulado
// reporta e que a janela de captura da faixa já desconta) e
// vídeo pelo WebAudio (260 ms -> campo +260 ms). Sem clique
// (fone conectado), nada é gravado e a tela pede para tirar o
// fone; cancelar interrompe sem gravar. Regressão v0.30: Home,
// Loja, Tela de Ritmo, Configurações com modo desenvolvedor
// (Limpar Cache/Apagar Ritmos presentes), Versões e Ajuda.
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
    escolhasArquivo: [], suportaMp4: false, atrasoCliqueMs: 300, canvas: null, streams: [], trilhasParadas: 0, retomadasContexto: 0,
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
        // PCM16 estéreo simulado montado no parar(): os cliques
        // que o app agendou (fontes com buffer de 60 ms), ouvidos
        // pelo microfone com registro.atrasoCliqueMs de atraso.
        const montarPcmCliques = () => {
          const quadros = 48000 * 5;
          const pcm = new Int16Array(quadros * 2);
          const cliques = registro.fontes
            .filter((f) => f.buffer && f.buffer.length === 2880 && f.inicios.length)
            .slice(-4);
          for (const fonte of cliques) {
            const modelo = fonte.buffer.getChannelData(0);
            const inicio = Math.round(
              (fonte.inicios[0].quando + registro.atrasoCliqueMs / 1000 - 100) * 48000,
            );
            for (let i = 0; i < modelo.length; i++) {
              const pos = inicio + i;
              if (pos < 0 || pos >= quadros) continue;
              const valor = Math.round(modelo[i] * 0.5 * 32767);
              pcm[pos * 2] = valor;
              pcm[pos * 2 + 1] = valor;
            }
          }
          const bytes = new Uint8Array(pcm.buffer);
          let bin = "";
          for (let i = 0; i < bytes.length; i += 32768) {
            bin += String.fromCharCode(...bytes.subarray(i, i + 32768));
          }
          return window.btoa(bin);
        };
        window.PovariaGravacao = {
          disponivel: () => true,
          temPermissao: () => true,
          pedirPermissao: () => { registro.ponte.pedirPermissao += 1; },
          iniciar: (taxa, canais, modo, rotulo) => {
            registro.ponte.iniciar.push({ taxa, canais, modo, rotulo });
            return ponte === "ok" ? `ok:${taxa}:${canais}` : "erro:audio-record";
          },
          parar: () => { registro.ponte.parar += 1; return montarPcmCliques(); },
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






// ---------------------------------------------------------------------------
// v0.31: Detectar latência (áudio nativo, vídeo WebAudio, falha, cancelar)
// ---------------------------------------------------------------------------

const erros = [];
const { window, document, registro } = criarDom("https://povaria.local/", {
  erros,
  preferencias: {
    "povaria:tour-boas-vindas": "feito",
    "povaria:modo-desenvolvedor": "1",
  },
});
await esperarAte(() => document.querySelector("#lista-ritmos-home"), "home");

// Versões e Ajuda da v0.31.
window.location.hash = "#/versoes";
await esperarAte(
  () => document.querySelector("[data-versao-atual]")?.textContent === "0.31-teste",
  "versões v0.31",
);
verificar("v0.31 no topo de Versões",
  document.querySelector("[data-versao-item] strong")?.textContent === "v0.31-teste");
verificar("Versões explicam Detectar latência e o fone",
  document.body.textContent.includes("Detectar latência ao lado de cada Valor padrão de ajuste") &&
  document.body.textContent.includes("tire o fone de ouvido"));
window.location.hash = "#/ajuda";
await esperarAte(() => document.body.textContent.includes("Detectar latência"),
  "ajuda com latência");
verificar("Ajuda documenta a medição e o sinal dos campos",
  document.body.textContent.includes("negativo no áudio, positivo no vídeo") &&
  document.body.textContent.includes("nada é gravado no campo"));

// Configurações: botões ao lado dos dois campos, valores de fábrica.
window.location.hash = "#/configuracoes";
await esperarAte(() => document.querySelector("[data-detectar-latencia-audio]"),
  "configurações com Detectar latência");
const campoAudio = document.querySelector("[data-ajuste-padrao-audio-valor]");
const campoVideo = document.querySelector("[data-ajuste-padrao-video-valor]");
const botaoAudio = document.querySelector("[data-detectar-latencia-audio]");
const botaoVideo = document.querySelector("[data-detectar-latencia-video]");
verificar("botões Detectar latência nos campos de áudio e vídeo",
  botaoAudio?.textContent === "Detectar latência" &&
  botaoVideo?.textContent === "Detectar latência" &&
  botaoAudio.closest(".ajuste-padrao")?.contains(campoAudio) &&
  botaoVideo.closest(".ajuste-padrao")?.contains(campoVideo));
verificar("valores de fábrica antes de medir (−390 / 260)",
  campoAudio.value === "-390" && campoVideo.value === "260");
verificar("regressão v0.30: Limpar Cache e Apagar Ritmos no grupo desenvolvedor",
  Boolean(document.querySelector("[data-limpar-cache]")) &&
  Boolean(document.querySelector("[data-apagar-ritmos]")) &&
  Boolean(document.querySelector("[data-temas-slide]")));

// --- Áudio: captura nativa, clique ouvido com 300 ms de atraso ---
botaoAudio.click();
await esperarAte(() => document.querySelector("[data-aviso-progresso]"),
  "aviso de progresso da medição");
verificar("andamento visível: botão Medindo… e aviso com progresso/cancelar",
  botaoAudio.disabled && botaoAudio.textContent === "Medindo…" &&
  Boolean(document.querySelector("[data-aviso-progresso-barra]")) &&
  Boolean(document.querySelector("[data-aviso-cancelar]")));
await esperarAte(
  () => document.querySelector("[data-latencia-audio-estado]")
    ?.textContent.includes("Valor padrão de ajuste gravado"),
  "medição de áudio concluída", 15000,
);
verificar("áudio: latência medida de 300 ms pela captura nativa",
  document.querySelector("[data-latencia-audio-estado]").textContent
    .includes("Latência de áudio medida: 300 ms") &&
  document.querySelector("[data-latencia-audio-estado]").textContent
    .includes("captura nativa"));
verificar("áudio: campo gravado −310 ms (−(300 medidos + 10 reportados))",
  campoAudio.value === "-310" &&
  window.localStorage.getItem("povaria:ajuste-padrao-audio-ms") === "-310");
verificar("áudio: notificação padrão de sucesso e botão liberado",
  [...document.querySelectorAll("[data-aviso-central]")]
    .some((a) => a.dataset.tipo === "sucesso" &&
      a.textContent.includes("Valor padrão de ajuste gravado: -310 ms")) &&
  !botaoAudio.disabled && botaoAudio.textContent === "Detectar latência");
verificar("áudio: ponte nativa usada com o microfone das Configurações",
  registro.ponte.iniciar.length >= 1 &&
  registro.ponte.iniciar.at(-1).modo === "nativo");

// --- Vídeo: WebAudio, clique ouvido com 260 ms de atraso ---
function empurrarBlocoVideo(atrasoMs) {
  // Um bloco cobrindo a linha do tempo [100, 105): os cliques
  // agendados (fontes de 60 ms) ouvidos com o atraso dado;
  // atrasoMs null = silêncio (fone conectado).
  const quadros = 48000 * 5;
  const canal = new Float32Array(quadros);
  if (atrasoMs !== null) {
    const cliques = registro.fontes
      .filter((f) => f.buffer && f.buffer.length === 2880 && f.inicios.length)
      .slice(-4);
    for (const fonte of cliques) {
      const modelo = fonte.buffer.getChannelData(0);
      const inicio = Math.round(
        (fonte.inicios[0].quando + atrasoMs / 1000 - 100) * 48000,
      );
      for (let i = 0; i < modelo.length; i++) {
        const pos = inicio + i;
        if (pos >= 0 && pos < quadros) canal[pos] = modelo[i] * 0.5;
      }
    }
  }
  registro.processador.empurrar([canal, new Float32Array(canal)], 105);
}
const fontesAntes = registro.fontes.length;
botaoVideo.click();
await esperarAte(
  () => registro.processador &&
    registro.fontes.slice(fontesAntes)
      .filter((f) => f.buffer?.length === 2880).length === 4,
  "cliques do vídeo agendados",
);
empurrarBlocoVideo(260);
await esperarAte(
  () => document.querySelector("[data-latencia-video-estado]")
    ?.textContent.includes("Valor padrão de ajuste gravado"),
  "medição de vídeo concluída", 15000,
);
verificar("vídeo: latência medida de 260 ms pelo WebAudio",
  document.querySelector("[data-latencia-video-estado]").textContent
    .includes("Latência de vídeo medida: 260 ms") &&
  document.querySelector("[data-latencia-video-estado]").textContent
    .includes("captura WebAudio"));
verificar("vídeo: campo gravado +260 ms (sinal positivo da convenção)",
  campoVideo.value === "260" &&
  window.localStorage.getItem("povaria:ajuste-padrao-video-ms") === "260");
const pedidoVideo = registro.pedidosMidia.at(-1);
verificar("vídeo: microfone escolhido, sem processamento de voz",
  pedidoVideo?.audio?.deviceId?.exact === "mic-nativo" &&
  pedidoVideo.audio.echoCancellation === false &&
  pedidoVideo.audio.noiseSuppression === false &&
  pedidoVideo.audio.autoGainControl === false);

// --- Falha: sem clique (fone conectado), nada é gravado ---
campoVideo.value = "260";
botaoVideo.click();
await esperarAte(
  () => registro.processador &&
    document.querySelector("[data-aviso-progresso]"),
  "segunda medição de vídeo em curso",
);
await esperar(300);
empurrarBlocoVideo(null);
await esperarAte(
  () => document.querySelector("[data-latencia-video-estado]")
    ?.textContent.includes("Tire o fone de ouvido"),
  "falha sem clique avisada", 15000,
);
verificar("sem clique: aviso para tirar o fone e campo intacto",
  campoVideo.value === "260" &&
  window.localStorage.getItem("povaria:ajuste-padrao-video-ms") === "260" &&
  [...document.querySelectorAll("[data-aviso-central]")]
    .some((a) => a.dataset.tipo === "erro" &&
      a.textContent.includes("não gravei valor nenhum")));

// --- Cancelar: interrompe sem gravar ---
const cancelarAntes = registro.ponte.cancelar;
botaoAudio.click();
await esperarAte(() => document.querySelector("[data-aviso-cancelar]"),
  "medição para cancelar");
document.querySelector("[data-aviso-cancelar]").click();
await esperarAte(
  () => document.querySelector("[data-latencia-audio-estado]")
    ?.textContent.includes("cancelada"),
  "cancelamento avisado", 15000,
);
verificar("cancelar: campo intacto, ponte solta e botão liberado",
  campoAudio.value === "-310" &&
  registro.ponte.cancelar > cancelarAntes &&
  !botaoAudio.disabled);

// Valor continua editável na mão depois de medir.
campoAudio.value = "-390";
campoAudio.dispatchEvent(new window.Event("change"));
verificar("valor medido continua editável na mão",
  window.localStorage.getItem("povaria:ajuste-padrao-audio-ms") === "-390");

// --- Regressão v0.30: Home, Loja, Tela de Ritmo, Meus Arquivos ---
window.location.hash = "#/home";
await esperarAte(() => document.querySelector("#lista-ritmos-home"), "home");
verificar("regressão: Home com ritmos e variações",
  document.body.textContent.includes("Jongo") &&
  document.body.textContent.includes("Regional"));
window.location.hash = "#/loja";
await esperarAte(() => document.querySelector("[data-produto-card], .loja-grade, .produto-card"),
  "loja");
verificar("regressão: Loja abre com produtos",
  document.body.textContent.includes("Loja"));
window.location.hash = "#/ritmo/jongo/jongo-do-tamandare";
await esperarAte(() => document.querySelector("[data-player], .mixer, [data-botao-play]"),
  "tela de ritmo");
verificar("regressão: Tela de Ritmo abre com o mixer",
  document.body.textContent.includes("Jongo"));
window.location.hash = "#/meus-arquivos";
await esperarAte(() => document.body.textContent.includes("Meus Arquivos"),
  "meus arquivos");
verificar("regressão: Meus Arquivos abre", true);

verificar("sem erros de JS", erros.length === 0);
verificar("sem código vazado como texto",
  !document.querySelector("#conteudo").textContent.includes("detectarLatencia") &&
  !document.querySelector("#tela-configuracoes").textContent.includes("medirCliquesLatencia"));

console.log(`\n${ok} checagens OK, ${falhas.length} falhas`);
if (falhas.length) {
  console.log("Falhas:", falhas.join(" | "));
  process.exit(1);
}
