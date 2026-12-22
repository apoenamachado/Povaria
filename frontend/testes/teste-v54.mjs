// Teste executando o artefato final (povaria-teste.html) em jsdom,
// com WebAudio/getUserMedia e ponte nativa simulados: v0.44 — logo só na Home, nome da tela no topo, Arquivos, listas compactas; base v0.43 —
// icones flat, layout atual, perfil logado sem autor, menu tela,
// Config/Ajuda/Termos lista->subtela, instrumentos sem margem,
// pergunta oculta, Favoritos so de variacoes em aba propria.
// Uso: node frontend/testes/teste-v54.mjs
// v0.53: detector de BPM no app, bolinhas acompanhando 40–260,
// rótulo técnico do tom removido, gravação em BPM alterado na
// forma natural (conversão única sem mudar o tom).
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
    createDynamicsCompressor() {
      const compressor = {
        threshold: new ParamSimulado(0), knee: new ParamSimulado(0),
        ratio: new ParamSimulado(1), attack: new ParamSimulado(0),
        release: new ParamSimulado(0), ligacoes: [],
        connect(d) { this.ligacoes.push(d); }, disconnect() {},
      };
      registro.compressores.push(compressor);
      return compressor;
    }
    createWaveShaper() {
      const teto = {
        curve: null, oversample: "none", ligacoes: [],
        connect(d) { this.ligacoes.push(d); }, disconnect() {},
      };
      registro.tetosSuaves.push(teto);
      return teto;
    }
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
      // Regional: MP3 de 116.397 bytes = ciclo de 4,800 s; Angola:
      // 340.461 bytes = ciclo de 14,1176 s (2 voltas a 68 BPM);
      // jongo: 4,004 s.
      const duracao = bytes.byteLength === 53613 ? 2.181818
        : bytes.byteLength === 116397 ? 4.8
        : bytes.byteLength === 340461 ? 14.117646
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
        canvas: this, desenhos: 0, escalas: [], textos: [], imagens: [],
        fillStyle: "", font: "", textBaseline: "",
        save() {}, restore() {}, translate() {}, beginPath() {}, fill() {},
        fillRect() {}, roundRect() {},
        measureText(texto) { return { width: texto.length * 9 }; },
        fillText(texto, x, y) { this.textos.push({ texto, x, y }); },
        scale(x, y) { this.escalas.push([x, y]); },
        drawImage(...args) { this.desenhos += 1; this.imagens.push(args); },
      };
      registro.contextosCanvas.push(this._ctxSimulado);
      registro.canvas = this;
    }
    return this._ctxSimulado;
  };
  window.HTMLCanvasElement.prototype.captureStream = function () {
    return new window.MediaStream([
      { kind: "video", origem: "canvas", stop() {} },
    ]);
  };
  window.HTMLVideoElement.prototype.captureStream = function () {
    registro.capturas.push(this);
    return new window.MediaStream([{ kind: "video", origem: "captureStream" }]);
  };
  window.Image = class {
    constructor() { this.naturalWidth = 722; this.naturalHeight = 243; this.width = 722; this.height = 243; }
    set src(valor) { this._src = valor; setTimeout(() => this.onload?.(), 0); }
    get src() { return this._src; }
  };
}

function criarDom(url, { tourFeito = false, erros = [], worklet = true, ponte = "ok", preferencias = {}, idb = null } = {}) {
  const registro = {
    fontes: [], ganhos: [], fontesMic: [], fontesElemento: [],
    compressores: [], tetosSuaves: [], contextosCanvas: [],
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
          for (let i = 0; i < quadros; i++) { const v = i % 2 ? 9000 : -9000; pcm[i * 2] = v; pcm[i * 2 + 1] = v; }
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












await semearFaixa();
const erros = [];
const { window, document, registro } = criarDom("https://povaria.teste/#/", {
  tourFeito: true, erros,
  preferencias: {
    // favorito antigo de ritmo + favorito de variação: migração
    "povaria:favoritos": JSON.stringify(["capoeira-angola"]),
    "povaria:favoritos-variacoes": JSON.stringify(["jongo/jongo-do-tamandare"]),
    // v0.50: quem estava em Lista na Home/padrão migra; Favoritos fica
    "povaria:visualizacao": "lista",
    "povaria:visualizacaoPadrao": "lista",
    "povaria:visualizacao-favoritos": "lista",
  },
});
const ir = async (hash, espera = 600) => { window.location.hash = hash; await esperar(espera); };
const texto = () => document.querySelector("#conteudo").textContent;
const imgsMidia = () => [...document.querySelectorAll("img[data-midia]")].map((i) => i.dataset.midia);

await esperarAte(() => !document.querySelector("[data-splash]"), "splash sair", 6000);
verificar("splash sai sozinha (layout atual)", !document.querySelector("[data-splash]"));
verificar("sem logo/selo da identidade cancelada",
  !html.includes("midia/marca/pov-selo") && !html.includes("midia/marca/logo-povaria"));
verificar("Home só com 9 variações reais",
  document.querySelectorAll("[data-variacao-card]").length === 9);
verificar("Home sem Lista: só Grid/Slide e migração de quem estava em Lista (v0.50)",
  !document.querySelector('[data-visualizacao="lista"]') &&
  !!document.querySelector('[data-visualizacao="grid"]') &&
  !!document.querySelector('[data-visualizacao="slide"]') &&
  document.querySelector("[data-variacoes-home]")?.dataset.modo === "slide" &&
  window.localStorage.getItem("povaria:visualizacao") === "slide" &&
  window.localStorage.getItem("povaria:visualizacaoPadrao") === "slide");
verificar("Home sem seção Favoritos (foi para a aba)",
  !document.querySelector("#lista-favoritos"));
verificar("favoritar só variação: nenhum botão de ritmo",
  document.querySelectorAll("[data-favoritar-variacao]").length === 9 &&
  !document.querySelector("[data-favoritar-ritmo]"));

// Aba inferior: só ícones, Favoritos no lugar de Ritmos
const abas = [...document.querySelectorAll("[data-aba]")];
verificar("aba inferior só ícones, sem nomes",
  abas.length === 5 && abas.every((a) => !a.textContent.trim() && a.querySelector("svg")));
verificar("aba Favoritos no lugar de Ritmos",
  abas.map((a) => a.dataset.aba).join(",") ===
    "home,favoritos,meus-arquivos,instrumentos,loja");

// Favoritos: migração + só variações, sem agrupar, 3 modos
await ir("#/favoritos", 800);
verificar("Favoritos lista só variações favoritas (migrado + variação)",
  document.querySelectorAll("[data-favoritos-lista] [data-variacao-card]").length === 2);
verificar("Favoritos sem agrupar por ritmo",
  !document.querySelector("[data-favoritos-lista] [data-grupo-ritmo]") &&
  texto().includes("Jongo do Tamandaré") && texto().includes("Regional"));
verificar("favorito antigo de ritmo migrado e chave antiga apagada",
  window.localStorage.getItem("povaria:favoritos") === null &&
  JSON.parse(window.localStorage.getItem("povaria:favoritos-variacoes")).length === 2);
verificar("Favoritos mantém Lista salva (v0.50)",
  document.querySelector("[data-favoritos-lista]")?.dataset.modo === "lista" &&
  !!document.querySelector('[data-visualizacao="lista"]'));
for (const modo of ["lista", "grid", "slide"]) {
  document.querySelector(`[data-visualizacao="${modo}"]`)?.click();
  await esperar(500);
  verificar(`Favoritos em modo ${modo}`,
    document.querySelector("[data-favoritos-lista]")?.dataset.modo === modo &&
    document.querySelectorAll("[data-favoritos-lista] [data-variacao-card]").length === 2);
}
verificar("aba Favoritos ativa", document.querySelector('[data-aba="favoritos"]').classList.contains("ativa"));
// desfavoritar na aba remove da lista
document.querySelector('[data-favoritar-variacao="jongo/jongo-do-tamandare"]')?.click();
await esperar(600);
verificar("desfavoritar remove da aba Favoritos",
  document.querySelectorAll("[data-favoritos-lista] [data-variacao-card]").length === 1);
await ir("#/", 700);
document.querySelector('[data-favoritar-variacao="jongo/jongo-do-tamandare"]')?.click();
await esperar(600);
await ir("#/favoritos", 700);
verificar("favoritar na Home volta para a aba",
  document.querySelectorAll("[data-favoritos-lista] [data-variacao-card]").length === 2);

// Menu superior: tela com lista de menus
verificar("botão do menu leva à tela de menus",
  document.querySelector("#botao-menu")?.getAttribute("href") === "#/menu" &&
  !document.querySelector("#menu"));
await ir("#/menu", 600);
verificar("tela de menus lista os 6 menus",
  document.querySelectorAll("[data-menu-item]").length === 6 &&
  texto().includes("Perfil") && texto().includes("Termos de Uso"));

// Perfil logado sem autor
await ir("#/perfil", 700);
verificar("Perfil de usuário logado com dados de exemplo",
  texto().includes("apoenamachado") && texto().includes("Apoena Machado") &&
  imgsMidia().includes("midia/sobre/apoena.jpg"));
verificar("Perfil sem dados de autor/sobre o autor",
  !/autor/i.test(texto()) && !document.querySelector('a[href="#/sobre"]'));
verificar("Perfil sem seguidores inventados", !/seguidores/i.test(texto()));
verificar("Perfil sem valores ao lado da foto (v0.45)",
  !document.querySelector(".perfil-numeros") &&
  !document.querySelector("[data-perfil-favoritos]"));

// Configurações: lista -> subtela só com a opção
await ir("#/configuracoes", 700);
const telaConfig = document.querySelector("#tela-configuracoes");
verificar("Configurações abre em lista de opções",
  !telaConfig.hidden && !document.querySelector("[data-config-lista]").hidden &&
  document.querySelectorAll("[data-config-opcao]").length === 8);
verificar("na lista nenhum grupo aberto",
  [...document.querySelectorAll("[data-config-grupo]")].every((g) => g.hidden));
await ir("#/configuracoes/permissoes", 700);
const visiveis = [...document.querySelectorAll("[data-config-grupo]")].filter((g) => !g.hidden);
verificar("subtela Permissões só com ela",
  visiveis.length === 1 && visiveis[0].dataset.configSlug === "permissoes" &&
  telaConfig.textContent.includes("Microfone") &&
  document.querySelector("[data-config-lista]").hidden &&
  document.querySelector("[data-config-voltar]").hidden &&
  !document.querySelector("[data-appbar-voltar]").hidden &&
  document.querySelector("[data-appbar-voltar]").getAttribute("href") === "#/configuracoes");
await ir("#/configuracoes/audio", 700);
verificar("subtela Áudio com latência (regressão)",
  !!document.querySelector("[data-detectar-latencia-audio]") &&
  [...document.querySelectorAll("[data-config-grupo]")].filter((g) => !g.hidden).length === 1);

// Ajuda: ícone e bloco de perguntar ocultos (v0.45)
await ir("#/ajuda", 700);
verificar("Ajuda sem ícone nem bloco de perguntar (v0.45)",
  !document.querySelector("[data-ajuda-perguntar-botao]") &&
  !document.querySelector("[data-ajuda-ia]") &&
  document.querySelector("[data-appbar-titulo]")?.textContent === "Ajuda");
await ir("#/ajuda/favoritos", 700);
verificar("Ajuda Favoritos lista opções (tópicos)",
  document.querySelectorAll("[data-ajuda-topico-item]").length > 3 &&
  !document.querySelector(".ajuda-topico"));
await ir("#/ajuda/favoritos/0", 700);
verificar("subtela de ajuda só com a opção",
  !!document.querySelector("[data-ajuda-topico]") &&
  document.querySelectorAll(".ajuda-topico").length === 1);

// Termos: lista -> subtela
await ir("#/termos", 700);
verificar("Termos em lista de seções",
  document.querySelectorAll("[data-termos-item]").length === 9 &&
  !texto().includes("Crédito triplo"));
await ir("#/termos/3", 700);
verificar("subtela Termos: topo Termos, item no corpo (v0.45)",
  document.querySelector("[data-appbar-titulo]")?.textContent === "Termos de Uso" &&
  document.querySelector("#conteudo .titulo-item")?.textContent.includes("Autoria do Áudio exportado") &&
  texto().includes("Crédito triplo") &&
  !texto().includes("1. O que é o Povaria"));

// Instrumentos: flat sem margem
await ir("#/instrumentos", 800);
const cardsInst = [...document.querySelectorAll("[data-instrumento-card]")];
verificar("Instrumentos só com ritmo: 14 cards, cadastrados sem ritmo fora (v0.52)",
  cardsInst.length === 14 &&
  !document.querySelector('a[href="#/instrumento/chocalho"]') &&
  !document.querySelector('a[href="#/instrumento/zabumba"]'));
verificar("ícones flat embutidos nos cards",
  cardsInst.every((c) => c.querySelector("img[data-midia]")?.dataset.midia
    .startsWith("midia/instrumentos/")));
verificar("CSS imagem do card sem margem, ocupando todo o espaço",
  html.includes(".instrumento-card { padding: 0 0 0.55rem;") &&
  html.includes("aspect-ratio: 4 / 3;") &&
  html.includes(".instrumento-card-icone img"));

// Regressões: mixer, Autor/Tempo, busca, versões
await ir("#/ritmo/afro-brasileiros/congo-de-ouro", 1000);
verificar("Tela de Ritmo abre (regressão)", !!document.querySelector("[data-player]"));
const faixa = document.querySelector("[data-info-instrumento]");
faixa?.click();
await esperar(400);
verificar("card Autor André Hosoi (regressão)", texto().includes("André Hosoi"));
await ir("#/", 700);
verificar("busca oculta atrás da lupa (regressão)",
  !!document.querySelector("[data-busca-caixa]") &&
  document.querySelector("[data-busca-caixa]").hidden);
await ir("#/versoes", 700);
verificar("Versões com v0.53 no topo",
  texto().includes("v0.53-teste") && texto().includes("v0.52-teste") &&
  texto().includes("v0.47-teste") &&
  texto().includes("POV Ritmos"));

// v0.43: logo original, nome POV Ritmos e set de icones.
verificar("topo fora da Home: nome da tela, sem logo",
  document.querySelector("[data-appbar-titulo]")?.textContent === "Versões" &&
  !document.querySelector("[data-appbar-titulo]").hidden &&
  document.querySelector(".appbar-marca").hidden);
verificar("nome da tela fora do corpo (Versões)",
  !document.querySelector("#conteudo .titulo-tela"));
verificar("abas inferiores com icones do set novo (acento terracota)",
  document.querySelectorAll(".abas .icone-acento, .abas .icone-acento-cheio").length >= 5);
await ir("#/sobre", 700);
verificar("Sobre com logo original e POV Ritmos",
  !!document.querySelector('.sobre-marca img[data-midia="midia/marca/logo-preto.png"]') &&
  texto().includes("POV Ritmos"));
await ir("#/", 700);
verificar("coracao de favoritar do set novo (svg, sem jpg antigo)",
  !!document.querySelector(".botao-favorito svg") &&
  !document.querySelector('img[data-midia="midia/icones/favorito.jpg"]'));

// v0.44: Home só logo; outras telas nome no topo; Arquivos; listas compactas.
await ir("#/", 700);
verificar("Home: cabeçalho só com a logo, sem texto Povaria/POV Ritmos",
  !document.querySelector(".appbar-marca").hidden &&
  document.querySelector("[data-appbar-titulo]").hidden &&
  !document.querySelector(".appbar-nome") &&
  document.querySelector(".appbar-marca").textContent.trim() === "" &&
  (document.querySelector('.appbar-marca img[data-midia="midia/marca/logo-letreiro-preto.png"]')?.src || "").startsWith("data:image/png;base64,"));
verificar("logo do cabeçalho já com src no HTML gerado",
  html.includes('data-midia="midia/marca/logo-letreiro-preto.png" src="data:image/png;base64,'));
verificar("CSS cabeçalho mesmo tamanho (logo 1.55rem)",
  html.includes(".appbar-logo { width: auto; height: 1.55rem;"));
verificar("titulo POV Ritmos na Home", document.title === "POV Ritmos");
await ir("#/favoritos", 700);
verificar("Favoritos: nome no topo, sem logo, sem título no corpo",
  document.querySelector("[data-appbar-titulo]")?.textContent === "Favoritos" &&
  document.querySelector(".appbar-marca").hidden &&
  !document.querySelector("#conteudo .titulo-tela"));
await ir("#/meus-arquivos", 800);
verificar("Arquivos renomeado no topo e na aba",
  document.querySelector("[data-appbar-titulo]")?.textContent === "Arquivos" &&
  document.querySelector('[data-aba="meus-arquivos"]')?.getAttribute("aria-label") === "Arquivos" &&
  !texto().includes("Meus Arquivos"));
await ir("#/menu", 600);
verificar("Menu: nome no topo e lista compacta sem espaço",
  document.querySelector("[data-appbar-titulo]")?.textContent === "Menu" &&
  html.includes(".lista-opcoes { gap: 0; }"));
await ir("#/configuracoes", 700);
verificar("Configurações: nome no topo, título do corpo oculto",
  document.querySelector("[data-appbar-titulo]")?.textContent === "Configurações" &&
  document.querySelector("[data-config-titulo]").hidden);
await ir("#/configuracoes/audio", 700);
verificar("subtela Configurações: topo Configurações, item no corpo (v0.45)",
  document.querySelector("[data-appbar-titulo]")?.textContent === "Configurações" &&
  !document.querySelector("[data-config-titulo]").hidden &&
  document.querySelector("[data-config-titulo]")?.textContent === "Áudio");
await ir("#/ajuda", 700);
verificar("Ajuda: nome no topo, sem título no corpo",
  document.querySelector("[data-appbar-titulo]")?.textContent === "Ajuda" &&
  !document.querySelector("#conteudo .titulo-tela"));
await ir("#/termos", 700);
verificar("Termos: nome no topo, sem título no corpo",
  document.querySelector("[data-appbar-titulo]")?.textContent === "Termos de Uso" &&
  !document.querySelector("#conteudo .titulo-tela"));
await ir("#/ritmo/jongo/jongo-do-tamandare", 1000);
verificar("Tela de Ritmo: topo Ritmo, Hero com foto e nome (v0.45)",
  document.querySelector("[data-appbar-titulo]")?.textContent === "Ritmo" &&
  !!document.querySelector("[data-ritmo-hero]") &&
  document.querySelector(".ritmo-hero-nome")?.textContent === "Jongo" &&
  !!document.querySelector("[data-ritmo-hero] img[data-midia]") &&
  !!document.querySelector("[data-player]"));
await ir("#/", 700);
verificar("volta para Home: logo de volta, título some",
  !document.querySelector(".appbar-marca").hidden &&
  document.querySelector("[data-appbar-titulo]").hidden);
// ---- v0.45 item a item ----
await ir("#/ritmo/capoeira-angola/regional", 1000);
const botaoPlay = document.querySelector("[data-tocar]");
verificar("Play do mixer visível e tocável (v0.45)",
  !!botaoPlay && !botaoPlay.hidden &&
  !!botaoPlay.querySelector(".icone-cheio") &&
  html.includes(".botao-tocar {") && html.includes("width: 3.2rem; height: 3.2rem;"));
botaoPlay?.click();
await esperar(900);
verificar("Play toca e vira pausar (v0.45)",
  botaoPlay.getAttribute("aria-label") === "Pausar" &&
  botaoPlay.classList.contains("tocando"));
botaoPlay?.click();
await esperar(400);
const cabecaVar = document.querySelector(".variacao-cabeca");
verificar("indicador de variações abaixo do nome (v0.45)",
  !!cabecaVar &&
  cabecaVar.querySelector(".variacao-nome")?.textContent.includes("Regional") &&
  !!cabecaVar.querySelector(".ritmo-pontos") &&
  cabecaVar.innerHTML.indexOf("variacao-nome") < cabecaVar.innerHTML.indexOf("ritmo-pontos") &&
  html.includes(".variacao-cabeca {\n  flex-direction: column;"));

// Favoritos Grid = card do Slide metade da largura, só nome;
// modos independentes Home x Favoritos.
await ir("#/favoritos", 700);
document.querySelector('[data-visualizacao="grid"]')?.click();
await esperar(600);
const cardsGridFav = [...document.querySelectorAll("[data-favoritos-lista] [data-variacao-card]")];
verificar("Favoritos Grid: card do Slide, só nome, sem descrição (v0.45)",
  document.querySelector("[data-favoritos-lista]")?.dataset.modo === "grid" &&
  cardsGridFav.length === 2 &&
  cardsGridFav.every((c) => c.querySelector(".variacao-capa") &&
    c.querySelector(".variacao-hero-texto .variacao-nome") &&
    !c.querySelector(".variacao-descricao-slide")) &&
  html.includes(".favoritos-lista.variacoes-grid") &&
  html.includes("grid-template-columns: repeat(2, minmax(0, 1fr));"));
verificar("modo Favoritos guardado separado (v0.45)",
  window.localStorage.getItem("povaria:visualizacao-favoritos") === "grid");
await ir("#/", 700);
const modoHomeAntes = document.querySelector("[data-variacoes-home]")?.dataset.modo;
verificar("Home continua sem Lista depois de Favoritos (v0.50)",
  modoHomeAntes === "slide" &&
  !document.querySelector('[data-visualizacao="lista"]'));
document.querySelector('[data-visualizacao="slide"]')?.click();
await esperar(600);
await ir("#/favoritos", 700);
verificar("modos independentes Home x Favoritos (v0.45/v0.50)",
  document.querySelector("[data-favoritos-lista]")?.dataset.modo === "grid" &&
  window.localStorage.getItem("povaria:visualizacao") === "slide" &&
  window.localStorage.getItem("povaria:visualizacao-favoritos") === "grid");
verificar("sem espaço extra no topo (CSS v0.45)",
  html.includes(".conteudo { padding-top: 0.45rem; }") &&
  html.includes(".favoritos-cabeca { margin-top: 0; }"));
verificar("listas: borda só embaixo, padding menor (CSS v0.45)",
  html.includes("border-bottom: 1px solid var(--borda);") &&
  html.includes("padding: 0.42rem 0.55rem;") &&
  html.includes(".lista-opcoes .linha-instrumento {\n  border: 0;"));
verificar("logo sem fundo fonte branca Splash/Sobre (v0.45)",
  html.includes('data-logo-sem-fundo data-fonte-logo="peixe-frito"') &&
  html.includes(".splash-marca, .sobre-marca {\n  background: transparent;"));
const coracaoAtivo = document.querySelector(".botao-favorito.ativo");
verificar("favorito ativo bem diferente do inativo (v0.45)",
  !!coracaoAtivo &&
  html.includes(".botao-favorito-variacao.ativo {\n  background: #c21807;") &&
  html.includes(".botao-favorito.ativo svg path:first-child { fill: #ffffff;"));
await ir("#/instrumento/berimbau", 800);
verificar("Instrumento: ícone no Sobre, fora do card do nome (v0.45)",
  !document.querySelector(".instrumento-hero-icone") &&
  !!document.querySelector("[data-sobre-instrumento] [data-sobre-instrumento-icone]") &&
  html.includes(".sobre-instrumento-corpo {"));
await ir("#/loja", 900);
const botoesFiltro = [...document.querySelectorAll("[data-loja-filtro]")];
verificar("Loja filtra Produtos/Serviços (v0.45)",
  botoesFiltro.map((b) => b.textContent.trim()).join(",") === "Tudo,Produtos,Serviços");
document.querySelector('[data-loja-filtro="servicos"]')?.click();
await esperar(400);
const visiveisServicos = [...document.querySelectorAll("[data-loja-card]")]
  .filter((c) => !c.closest("li").hidden);
verificar("filtro Serviços só mostra serviços (v0.45)",
  visiveisServicos.length > 0 &&
  visiveisServicos.every((c) => c.dataset.lojaTipo === "aprender") &&
  document.querySelector("[data-lojas-reais-secao]")?.hidden === true);
document.querySelector('[data-loja-filtro="produtos"]')?.click();
await esperar(400);
const visiveisProdutos = [...document.querySelectorAll("[data-loja-card]")]
  .filter((c) => !c.closest("li").hidden);
verificar("filtro Produtos só mostra produtos (v0.45)",
  visiveisProdutos.length > 0 &&
  visiveisProdutos.every((c) => c.dataset.lojaTipo === "comprar") &&
  document.querySelector("[data-lojas-reais-secao]")?.hidden === false);
await ir("#/ajuda", 700);
await ir("#/ajuda/favoritos", 700);
await ir("#/ajuda/favoritos/0", 700);
verificar("Ajuda subtela: topo Ajuda, item no corpo, voltar no topo (v0.47)",
  document.querySelector("[data-appbar-titulo]")?.textContent === "Ajuda" &&
  !!document.querySelector("#conteudo .titulo-item") &&
  !texto().includes("Ajuda — Favoritos") &&
  document.querySelector("[data-appbar-voltar]")?.getAttribute("href") ===
    "#/ajuda/favoritos");
// v0.46: logo preta sem sombra; Lista só borda bottom; coração
// ajustado; Grid da Home igual ao de Favoritos; busca em Favoritos.
verificar("logo fonte preta sem sombra Splash/Sobre (v0.46)",
  (html.match(/midia\/marca\/logo-preto\.png/g) || []).length >= 2 &&
  html.includes('splash-logo" data-midia="midia/marca/logo-preto.png"') &&
  html.includes('sobre-marca" data-logo-sem-fundo data-fonte-logo="peixe-frito"><img data-midia="midia/marca/logo-preto.png"') &&
  !html.includes("drop-shadow") &&
  html.includes(".splash-logo, .sobre-marca img { filter: none; }"));
verificar("Lista: sem bordas/padding, só borda bottom (CSS v0.46)",
  html.includes(".variacoes-lista { display: grid; gap: 0; }") &&
  html.includes("border: 0; border-bottom: 1px solid var(--borda);") &&
  html.includes("padding: 0 3.3rem 0 0.1rem; min-height: 2.9rem;"));
verificar("coração ajustado Lista/Grid/Slide (CSS v0.46)",
  html.includes(".variacoes-lista .botao-favorito-variacao {\n  top: 50%; transform: translateY(-50%); right: 1.55rem;") &&
  html.includes("background: rgba(20, 14, 10, 0.38);"));
await ir("#/", 700);
document.querySelector('[data-visualizacao="grid"]')?.click();
await esperar(600);
const cardsGridHome = [...document.querySelectorAll("[data-variacoes-home] [data-variacao-card]")];
verificar("Home Grid igual a Favoritos: capa+nome, sem descrição/cor (v0.46)",
  document.querySelector("[data-variacoes-home]")?.dataset.modo === "grid" &&
  cardsGridHome.length > 0 &&
  cardsGridHome.every((c) => c.querySelector(".variacao-capa") &&
    c.querySelector(".variacao-hero-texto .variacao-nome") &&
    !c.querySelector(".variacao-descricao-slide") &&
    !c.hasAttribute("data-cor-ritmo")) &&
  html.includes(".variacoes-grid, .favoritos-lista.variacoes-grid {"));
await ir("#/favoritos", 700);
verificar("Favoritos tem busca própria oculta atrás da lupa (v0.46)",
  !!document.querySelector("#busca-favoritos") &&
  document.querySelector("#busca-favoritos").closest("[data-busca-caixa]").hidden);
document.querySelector("#botao-busca")?.click();
await esperar(400);
const campoFav = document.querySelector("#busca-favoritos");
verificar("lupa em Favoritos abre a busca sem cair na Home (v0.46)",
  window.location.hash === "#/favoritos" &&
  !campoFav.closest("[data-busca-caixa]").hidden);
campoFav.value = "regional";
campoFav.dispatchEvent(new window.Event("input", { bubbles: true }));
await esperar(300);
const itensFav = [...document.querySelectorAll("[data-favoritos-lista] .variacao-item")];
verificar("busca filtra dentro de Favoritos (v0.46)",
  window.location.hash === "#/favoritos" &&
  itensFav.filter((i) => !i.hidden).length === 1 &&
  itensFav.find((i) => !i.hidden).textContent.includes("Regional") &&
  document.querySelector("#busca-favoritos-vazia").hidden);
campoFav.value = "xyzzy";
campoFav.dispatchEvent(new window.Event("input", { bubbles: true }));
await esperar(300);
verificar("busca de Favoritos sem resultado avisa (v0.46)",
  [...document.querySelectorAll("[data-favoritos-lista] .variacao-item")]
    .every((i) => i.hidden) &&
  !document.querySelector("#busca-favoritos-vazia").hidden);
campoFav.value = "";
campoFav.dispatchEvent(new window.Event("input", { bubbles: true }));
await esperar(300);
verificar("limpar busca de Favoritos volta todos (v0.46)",
  [...document.querySelectorAll("[data-favoritos-lista] .variacao-item")]
    .filter((i) => !i.hidden).length === 2);
verificar("refatoração: lixo das versões fora do CSS (v0.45)",
  !html.includes(".favoritos-variacoes {") &&
  !html.includes(".appbar-nome") &&
  !html.includes(".perfil-numeros") &&
  !html.includes(".botao-perguntar-ajuda"));

// ---- v0.47: voltar no topo, Hero largura total, gravação com
// metrônomo sem play antes, BPM sem alterar o tom ----
await ir("#/instrumento/berimbau", 800);
{
  const voltar = document.querySelector("[data-appbar-voltar]");
  const titulo = document.querySelector("[data-appbar-titulo]");
  verificar("voltar na barra de topo antes do nome da tela (v0.47)",
    !!voltar && !voltar.hidden &&
    voltar.getAttribute("href") === window.__POVARIA_NAVEGACAO__.anterior() &&
    !document.querySelector("#conteudo a.voltar") &&
    (voltar.compareDocumentPosition(titulo) & 4) !== 0);
}
await ir("#/", 700);
verificar("Home sem botão voltar (v0.47)",
  document.querySelector("[data-appbar-voltar]").hidden);
await ir("#/ritmo/jongo/jongo-do-tamandare", 1000);
{
  const hero = document.querySelector("[data-ritmo-hero]");
  verificar("Hero largura total com nome, foto e descrição (v0.47)",
    !!hero &&
    hero.querySelector(".ritmo-hero-nome")?.textContent === "Jongo" &&
    (hero.querySelector(".hero-descricao")?.textContent.trim().length || 0) > 10 &&
    !!hero.querySelector("img[data-midia]") &&
    html.includes("width: 100vw; max-width: 100vw;") &&
    html.includes("margin: -0.45rem calc(50% - 50vw) 0.55rem;") &&
    html.includes(".ritmo-hero-nome { font-size: 1.05rem; }") &&
    html.includes(".ritmo-hero { aspect-ratio: 16 / 5; }"));
  verificar("ícone do detalhe dentro do Hero, sem barra antiga (v0.47)",
    !!hero.querySelector('.ritmo-hero-acoes a.botao-detalhes[href="#/ritmo-detalhes/jongo"]') &&
    !document.querySelector(".ritmo-topo") &&
    document.querySelector("[data-appbar-voltar]")?.getAttribute("href") ===
      window.__POVARIA_NAVEGACAO__.anterior() &&
    document.querySelector("[data-appbar-titulo]")?.textContent === "Ritmo");
  verificar("menu desenvolvedor oculto fora do modo dev (v0.47)",
    !hero.querySelector("[data-menu-dev-botao]"));
  const botaoAjustar = document.querySelector("[data-ajuste-audio]");
  verificar("Ajustar Áudio oculto na interface (v0.48)",
    !!botaoAjustar && botaoAjustar.hidden &&
    html.includes("[data-ajuste-audio] { display: none; }"));
}
// BPM sem alterar o tom (v0.48): caminho nativo do Android.
// O WSOLA da v0.47 desalinhou o loop no aparelho e saiu do código.
verificar("WSOLA removido do artefato (v0.48)",
  !html.includes("esticarCanaisSemAlterarTom") &&
  !html.includes("__POVARIA_ESTICAR_SEM_TOM__") &&
  html.includes("PovariaReproducao"));
// Ponte de reprodução simulada, registrando cada chamada: é o
// contrato que o Java do APK implementa (mixer numa posição
// global única + AudioTrack PlaybackParams speed/pitch).
const reproducao = {
  canais: new Map(), iniciar: [], velocidades: [], ganhos: [], definir: 0,
  parar: 0, limpar: 0, removidos: [], repetir: [],
};
window.PovariaReproducao = {
  disponivel: () => true,
  limparCanais: () => { reproducao.limpar += 1; reproducao.canais.clear(); },
  definirCanal: (id, base64, ganho, repetir) => {
    reproducao.definir += 1;
    const bytes = window.atob(base64).length;
    reproducao.canais.set(id, { quadros: bytes / 4, ganho, repetir });
    return `ok:${bytes / 4}`;
  },
  removerCanal: (id) => {
    reproducao.removidos.push(id);
    reproducao.canais.delete(id);
  },
  definirGanho: (id, ganho) => reproducao.ganhos.push({ id, ganho }),
  definirRepetir: (id, repetir) => reproducao.repetir.push({ id, repetir }),
  iniciar: (taxa, velocidade, atrasoMs) => {
    reproducao.iniciar.push({ taxa, velocidade, atrasoMs });
    return `ok:${taxa}:7680`;
  },
  definirVelocidade: (velocidade) => {
    reproducao.velocidades.push(velocidade);
    return "ok";
  },
  parar: () => { reproducao.parar += 1; },
  tocando: () => reproducao.iniciar.length > reproducao.parar,
  diagnostico: () => "0:0:1:",
};
// BPM no mixer: play vai para a ponte nativa (stems em PCM no
// ciclo exato, uma posição global), trocar o BPM só muda a
// velocidade do AudioTrack — nenhum stem WebAudio desalinhado.
{
  const play = document.querySelector("[data-tocar]");
  const fontesAntes = registro.fontes.length;
  play?.click();
  await esperar(900);
  const canaisNativos = [...reproducao.canais.values()];
  verificar("play pelo caminho nativo, stems no ciclo exato (v0.48)",
    reproducao.iniciar.length === 1 &&
    reproducao.iniciar[0].taxa === 48000 &&
    reproducao.iniciar[0].velocidade === 1 &&
    canaisNativos.length >= 3 &&
    canaisNativos.every((c) => c.quadros === 192000) &&
    registro.fontes.slice(fontesAntes)
      .filter((f) => f.buffer && f.buffer.length > 48000).length === 0);
  // v0.50: metrônomo de um tempo por vez + barra do ciclo,
  // sem o texto "Ciclos: N" abaixo do marcador.
  registro.contexto.currentTime += 1.1;
  await esperar(250);
  const luzes = [...document.querySelectorAll("[data-luz-ciclo]")];
  const barra = document.querySelector("[data-progresso-ciclo]");
  verificar("metrônomo: um tempo aceso por vez acompanhando o ciclo (v0.50)",
    luzes.length === 4 &&
    luzes.filter((l) => l.classList.contains("acesa")).length === 1 &&
    document.querySelector("[data-metronomo]")?.getAttribute("aria-label")
      .startsWith("Metrônomo: tempo") &&
    !document.querySelector("[data-contador-ciclos-total]") &&
    !document.querySelector("[data-player]").textContent.includes("Ciclos:"));
  verificar("barra pequena do andamento do ciclo (v0.50)",
    !!barra && barra.getAttribute("role") === "progressbar" &&
    Number(barra.dataset.progresso) > 15 &&
    Number(barra.dataset.progresso) < 45 &&
    document.querySelector("[data-progresso-ciclo-preenchimento]")
      .style.width === `${barra.dataset.progresso}%` &&
    html.includes(".progresso-ciclo {\n  width: 4.6rem; height: 0.28rem;"));
  for (let i = 0; i < 10; i++) {
    document.querySelector("[data-bpm-mais]")?.click();
  }
  await esperar(900);
  verificar("BPM 120->140 mantendo o tom pelo Android, sem rótulo técnico (v0.53)",
    document.querySelector("[data-bpm-valor]")?.textContent === "140" &&
    !document.querySelector("[data-bpm-tom-estado]") &&
    !document.querySelector("[data-player]").textContent
      .includes("tom mantido (nativo)") &&
    reproducao.velocidades.length === 1 &&
    Math.abs(reproducao.velocidades[0] - 140 / 120) < 0.0001 &&
    reproducao.iniciar.length === 1);
  // Mudo/volume vão para a mixagem nativa, sem reiniciar nada.
  const mudo = document.querySelector("[data-mudo]");
  mudo?.click();
  await esperar(200);
  verificar("mudo entra na mixagem nativa (v0.48)",
    reproducao.ganhos.some((g) => g.ganho === 0) &&
    reproducao.iniciar.length === 1);
  mudo?.click();
  await esperar(200);
  play?.click();
  await esperar(400);
  verificar("pausar para a ponte nativa (v0.48)",
    reproducao.parar >= 1);
  // v0.49: segundo Play NÃO reenvia o PCM dos stems à ponte
  // (era a lentidão/demora relatada) e o estado do tom fica em
  // linha própria, fora da linha do transporte que quebrava.
  const definirAntes = reproducao.definir;
  const limparAntes = reproducao.limpar;
  play?.click();
  await esperar(700);
  verificar("segundo play sem reenviar stems a ponte (v0.49)",
    reproducao.definir === definirAntes &&
    reproducao.limpar === limparAntes &&
    reproducao.iniciar.length === 2);
  verificar("sem rótulo de estado do tom e transporte íntegro (v0.53)",
    !document.querySelector("[data-bpm-tom-estado]") &&
    !html.includes("data-bpm-tom-estado") &&
    !html.includes("tom mantido (nativo)") &&
    html.includes(".player-topo { flex-wrap: wrap;") &&
    !!document.querySelector(".player-topo [data-bpm-valor]"));
  play?.click();
  await esperar(400);
}
// Configuração do manter-tom ligada de fábrica no teste
await ir("#/configuracoes/audio", 700);
verificar("Configurações > Áudio: manter tom ligado de fábrica (v0.47)",
  document.querySelector("[data-manter-tom-bpm]")?.checked === true);
await ir("#/ritmo/jongo/jongo-do-tamandare", 1000);
// Gravação: sem play antes, metrônomo na contagem, play junto
{
  document.querySelector("[data-adicionar-faixa]")?.click();
  await esperar(300);
  document.querySelector("[data-latencia-continuar]")?.click();
  await esperar(300);
  const fontesAntes = registro.fontes.length;
  document.querySelector("[data-gravacao-parar]")?.click();
  await esperar(1200);
  const secaoPlayer = document.querySelector("[data-player]");
  const inicioCiclo = Number(secaoPlayer?.dataset.gravacaoInicioCiclo);
  const cliques = (secaoPlayer?.dataset.metronomoCliques || "")
    .split(",").map(Number);
  const novas = registro.fontes.slice(fontesAntes);
  const fontesClique = novas.filter(
    (f) => f.buffer && f.buffer.length === Math.round(48000 * 0.07));
  const fontesLoop = novas.filter(
    (f) => f.buffer && f.buffer.length > 48000 && f.inicios.length);
  verificar("gravar: 4 tempos a 120 BPM, loop junto no tempo seguinte (v0.52)",
    cliques.length === 4 && fontesClique.length === 4 &&
    Math.abs((cliques[1] - cliques[0]) - 60 / 120) < 0.01 &&
    Math.abs(inicioCiclo - cliques[0] - 4 * (60 / 120)) < 0.01 &&
    secaoPlayer.dataset.gravacaoContagemTempos === "4");
  const ultimoIniciar = reproducao.iniciar[reproducao.iniciar.length - 1];
  verificar("gravar: play do loop só no início da gravação (v0.48)",
    fontesLoop.length === 0 &&
    ultimoIniciar &&
    ultimoIniciar.velocidade === 1 &&
    ultimoIniciar.atrasoMs > 1000 &&
    document.querySelector("[data-gravacao-status]")?.textContent
      .includes("metrônomo"));
  // v0.50: gravando áudio, Play/Stop, BPM e tela ficam bloqueados;
  // Cancelar da gravação continua livre e desbloqueia.
  const bpmAntesBloqueio = document.querySelector("[data-bpm-valor]")?.textContent;
  const hashAntesBloqueio = window.location.hash;
  verificar("gravação de áudio bloqueia stop, BPM e navegação (v0.50)",
    document.querySelector("[data-tocar]").disabled &&
    document.querySelector("[data-bpm-menos]").disabled &&
    document.querySelector("[data-bpm-mais]").disabled &&
    document.querySelector('[data-aba="loja"]').getAttribute("aria-disabled") === "true" &&
    document.querySelector("[data-player]").dataset.gravacaoBloqueada === "1" &&
    !document.querySelector("[data-gravacao-cancelar]").disabled);
  document.querySelector("[data-bpm-mais]")?.click();
  document.querySelector('[data-aba="loja"]')?.click();
  await esperar(300);
  verificar("bloqueado: BPM e aba não agem durante a gravação (v0.50)",
    document.querySelector("[data-bpm-valor]")?.textContent === bpmAntesBloqueio &&
    window.location.hash === hashAntesBloqueio);
  document.querySelector("[data-gravacao-cancelar]")?.click();
  await esperar(400);
  verificar("cancelar a gravação de áudio desbloqueia tudo (v0.50)",
    !document.querySelector("[data-tocar]").disabled &&
    !document.querySelector("[data-bpm-mais]").disabled &&
    document.querySelector('[data-aba="loja"]').getAttribute("aria-disabled") === null &&
    document.querySelector("[data-player]").dataset.gravacaoBloqueada === "0");
}

// ---- v0.50: vídeo anti-clip, marca d'água e bloqueio ----
{
  document.querySelector("[data-painel-acoes-botao]")?.click();
  await esperar(250);
  document.querySelector("[data-gravar-video]")?.click();
  await esperar(900);
  verificar("prévia do vídeo não bloqueia a tela (v0.50)",
    document.querySelector("[data-video-parar]")?.dataset.estado === "pronto" &&
    !document.querySelector("[data-tocar]").disabled);
  const compressoresAntes = registro.compressores.length;
  document.querySelector("[data-video-parar]")?.click();
  await esperar(1000);
  verificar("gravação de vídeo bloqueia stop, BPM e navegação (v0.50)",
    document.querySelector("[data-video-parar]")?.dataset.estado === "gravando" &&
    document.querySelector("[data-tocar]").disabled &&
    document.querySelector("[data-bpm-mais]").disabled &&
    document.querySelector('[data-aba="home"]').getAttribute("aria-disabled") === "true" &&
    !document.querySelector("[data-video-cancelar]").disabled &&
    !document.querySelector("[data-video-parar]").disabled);
  const novosCompressores = registro.compressores.slice(compressoresAntes);
  const novosTetos = registro.tetosSuaves.slice(-novosCompressores.length);
  const picoCurva = novosTetos.length
    ? Math.max(...novosTetos.map((t) => Math.max(...t.curve)))
    : 0;
  verificar("anti-clip do vídeo: limitador e teto de pico 0,89 (v0.50)",
    novosCompressores.length >= 2 &&
    novosCompressores.every((c) => c.threshold.value === -9 && c.ratio.value === 12) &&
    picoCurva > 0.85 && picoCurva <= 0.8901 &&
    registro.ganhos.some((g) => Math.abs(g.gain.value - 0.7) < 0.001));
  document.querySelector("[data-video-cancelar]")?.click();
  await esperar(500);
  verificar("cancelar o vídeo desbloqueia tudo (v0.50)",
    !document.querySelector("[data-tocar]").disabled &&
    !document.querySelector("[data-bpm-mais]").disabled &&
    document.querySelector("[data-player]").dataset.gravacaoBloqueada === "0");

  // Segunda gravação até o fim: parar, desbloquear, salvar com marca.
  document.querySelector("[data-gravar-video]")?.click();
  await esperar(900);
  document.querySelector("[data-video-parar]")?.click();
  await esperar(1000);
  registro.contexto.currentTime += 4.3;
  await esperar(500);
  registro.contexto.currentTime += 12;
  document.querySelector("[data-video-parar]")?.click();
  await esperar(4800);
  verificar("terminar o vídeo desbloqueia e abre o ajuste (v0.50)",
    !document.querySelector("[data-tocar]").disabled &&
    !document.querySelector("[data-video-ajuste]").hidden);
  const recordersAntesSalvar = registro.recorders.length;
  const textosAntesSalvar = registro.contextosCanvas
    .reduce((total, c) => total + c.textos.length, 0);
  document.querySelector("[data-video-nome-form] button[type=submit]")?.click();
  await esperar(6500);
  const recorderFinal = registro.recorders[registro.recorders.length - 1];
  const textosMarca = registro.contextosCanvas
    .flatMap((c) => c.textos).slice(textosAntesSalvar);
  const imagensMarca = registro.contextosCanvas.flatMap((c) => c.imagens)
    .filter((args) => String(args[0]?.src || "").startsWith("data:image/png"));
  globalThis.__evidenciaVideo = {
    mimeType: recorderFinal.mimeType,
    origemVideo: recorderFinal.stream.getVideoTracks()[0]?.origem,
    marca: document.querySelector("[data-player]").dataset.marcaDaguaVideo,
    transparencia: document.querySelector("[data-player]").dataset.marcaDaguaTransparencia,
    textosMarca: textosMarca.map((t) => t.texto),
  };
  verificar("marca d'água Criado com + logo no arquivo salvo (v0.50)",
    registro.recorders.length > recordersAntesSalvar &&
    recorderFinal.stream.getVideoTracks()[0]?.origem === "canvas" &&
    textosMarca.some((t) => t.texto === "Criado com") &&
    imagensMarca.length > 0 &&
    document.querySelector("[data-player]").dataset.marcaDaguaVideo ===
      "criado-com-logo" &&
    document.querySelector("[data-player]").dataset.marcaDaguaTransparencia ===
      "0.5" && html.includes("ctx2d.globalAlpha = 0.5") &&
    html.includes("logo-letreiro-branco.png"));
}


// ---- v0.51: metrônomo com click, configurações e exportação ----
{
  await ir("#/configuracoes/metronomo", 700);
  verificar("Configurações: item Metrônomo com ativo, volume e som (v0.51)",
    document.querySelector('[data-config-opcao="metronomo"]') &&
    document.querySelector("[data-metronomo-ativo]")?.checked === true &&
    document.querySelector("[data-metronomo-volume]")?.value === "70" &&
    document.querySelector("[data-metronomo-som]")?.options.length === 5 &&
    document.body.textContent.includes("não libera a lista de sons do sistema"));
  const som = document.querySelector("[data-metronomo-som]");
  som.value = "madeira";
  som.dispatchEvent(new window.Event("change", { bubbles: true }));
  const volume = document.querySelector("[data-metronomo-volume]");
  volume.value = "50";
  volume.dispatchEvent(new window.Event("input", { bubbles: true }));
  verificar("metrônomo: som e volume guardados (v0.51)",
    window.localStorage.getItem("povaria:metronomo-som") === "madeira" &&
    window.localStorage.getItem("povaria:metronomo-volume") === "50");

  await ir("#/configuracoes/audio", 700);
  document.querySelector('[data-exportar-qualidade="64"]')?.click();
  const fadeInValor = document.querySelector("[data-exportar-fade-in-valor]");
  fadeInValor.value = "0.5";
  fadeInValor.dispatchEvent(new window.Event("change", { bubbles: true }));
  verificar("Configurações > Áudio > Exportar áudio: qualidade e fades (v0.51)",
    document.querySelector("[data-exportar-audio-config]") &&
    document.querySelector('[data-exportar-qualidade="64"]')
      .classList.contains("ativo") &&
    document.querySelector("[data-exportar-fade-in-ativo]")?.checked &&
    document.querySelector("[data-exportar-fade-out-ativo]")?.checked &&
    window.localStorage.getItem("povaria:exportar-audio-qualidade") === "64");

  await ir("#/ritmo/jongo/jongo-do-tamandare", 1000);
  const secao = document.querySelector("[data-player]");
  document.querySelector("[data-metronomo-botao]")?.click();
  await esperar(250);
  verificar("tocar nas bolinhas abre configurações básicas do metrônomo (v0.51)",
    !document.querySelector("[data-metronomo-modal]").hidden &&
    document.querySelector("[data-metronomo-ativo-player]")?.checked &&
    document.querySelector("[data-metronomo-som-player]")?.value === "madeira");
  document.querySelector("[data-metronomo-pronto]")?.click();
  await esperar(200);

  // Play + BPM 140: clicks nos tempos do ciclo, junto do início.
  document.querySelector("[data-tocar]")?.click();
  await esperar(800);
  for (let i = 0; i < 10; i++) {
    document.querySelector("[data-bpm-mais]")?.click();
  }
  await esperar(700);
  for (let passo = 0; passo < 8; passo++) {
    registro.contexto.currentTime += 0.3;
    await esperar(130);
  }
  const clicks = (secao.dataset.metronomoClicks || "")
    .split(",").filter(Boolean).map(Number);
  const inicio = Number(secao.dataset.metronomoInicio);
  const duracaoTempo = Number(secao.dataset.metronomoDuracaoTempo);
  const espacos = clicks.slice(1).map((t, i) => t - clicks[i]);
  verificar("metrônomo clica no tempo do BPM 60/140, junto do início do ciclo (v0.52)",
    clicks.length >= 4 &&
    Math.abs(duracaoTempo - 60 / 140) < 0.001 &&
    espacos.slice(-3).every((e) => Math.abs(e - duracaoTempo) < 0.002) &&
    clicks.some((t) => Math.abs((t - inicio) / duracaoTempo -
      Math.round((t - inicio) / duracaoTempo)) < 0.01));
  // Desligar pelo modal cancela clicks futuros.
  document.querySelector("[data-metronomo-botao]")?.click();
  await esperar(200);
  const checkAtivo = document.querySelector("[data-metronomo-ativo-player]");
  checkAtivo.checked = false;
  checkAtivo.dispatchEvent(new window.Event("change", { bubbles: true }));
  const clicksAoDesligar = (secao.dataset.metronomoClicks || "").split(",").length;
  registro.contexto.currentTime += 2;
  await esperar(350);
  verificar("metrônomo desativado não clica (v0.51)",
    (secao.dataset.metronomoClicks || "").split(",").length === clicksAoDesligar &&
    window.localStorage.getItem("povaria:metronomo-ativo") === "0");
  checkAtivo.checked = true;
  checkAtivo.dispatchEvent(new window.Event("change", { bubbles: true }));
  document.querySelector("[data-metronomo-pronto]")?.click();
  document.querySelector("[data-tocar]")?.click();
  await esperar(400);

  // Exportar a 140 BPM um seno de 220 Hz: arquivo deve durar
  // 1 ciclo a 140 (3,43 s), manter 220 Hz (não 257), ter fade,
  // 64 kbps e ID3 com créditos.
  const motor = secao.__motor;
  for (const canal of motor.canais) {
    if (!canal.buffer) continue;
    for (let c = 0; c < canal.buffer.numberOfChannels; c++) {
      const dados = canal.buffer.getChannelData(c);
      for (let i = 0; i < dados.length; i++) {
        dados[i] = 0.4 * Math.sin(2 * Math.PI * 220 * i / canal.buffer.sampleRate);
      }
    }
    canal.nivel = canal.faixaAdicionada ? 0 : 0.5;
    canal.silenciado = Boolean(canal.faixaAdicionada);
  }
  document.querySelector("[data-painel-acoes-botao]")?.click();
  await esperar(250);
  document.querySelector("[data-exportar-audio]")?.click();
  await esperar(250);
  const selectCiclos = document.querySelector("[data-exportar-ciclos]");
  selectCiclos.value = "1";
  const downloadsAntes = registro.downloads.length;
  document.querySelector("[data-exportar-salvar]")?.click();
  await esperarAte(
    () => registro.downloads.length > downloadsAntes,
    "download do MP3 exportado", 30000);
  await esperar(600);
  const download = registro.downloads[registro.downloads.length - 1];
  const bytesMp3 = Buffer.from(download.base64, "base64");
  const textoId3 = bytesMp3.subarray(0, 4096).toString("utf8");
  verificar("exportação: qualidade, tom mantido e fade registrados (v0.51)",
    secao.dataset.exportacaoQualidade === "64" &&
    secao.dataset.exportacaoTom === "mantido" &&
    secao.dataset.exportacaoFade === "in:0.5,out:0.5" &&
    download.nome.includes("140bpm"));
  verificar("ID3 no MP3: título, autores, álbum, BPM e créditos (v0.51)",
    bytesMp3.subarray(0, 3).toString("latin1") === "ID3" &&
    textoId3.includes("TIT2") && textoId3.includes("TPE1") &&
    textoId3.includes("TALB") && textoId3.includes("POV Ritmos") &&
    textoId3.includes("Apoena Machado") &&
    textoId3.includes("Autor do loop") &&
    textoId3.includes("TBPM") && textoId3.includes("140"));
  // Decodifica o MP3 de verdade e mede duração, fundamental e fade.
  const { execFileSync } = await import("node:child_process");
  const { writeFileSync } = await import("node:fs");
  writeFileSync("/tmp/povaria-exportado-v53.mp3", bytesMp3);
  const bruto = execFileSync("ffmpeg", [
    "-v", "error", "-i", "/tmp/povaria-exportado-v53.mp3",
    "-ac", "1", "-ar", "48000", "-f", "f32le", "-",
  ], { maxBuffer: 64 * 1024 * 1024 });
  const amostras = new Float32Array(
    bruto.buffer, bruto.byteOffset, Math.floor(bruto.length / 4));
  const duracaoArquivo = amostras.length / 48000;
  const goertzel = (frequencia, inicio, fim) => {
    const w = 2 * Math.PI * frequencia / 48000;
    const coef = 2 * Math.cos(w);
    let s1 = 0; let s2 = 0;
    for (let i = inicio; i < fim; i++) {
      const s0 = amostras[i] + coef * s1 - s2;
      s2 = s1; s1 = s0;
    }
    return Math.sqrt(s1 * s1 + s2 * s2 - coef * s1 * s2);
  };
  const meio = Math.floor(amostras.length / 2);
  const energia220 = goertzel(220, meio - 24000, meio + 24000);
  const energia257 = goertzel(220 * 140 / 120, meio - 24000, meio + 24000);
  const rms = (inicio, fim) => Math.sqrt(
    amostras.subarray(inicio, fim).reduce((s, v) => s + v * v, 0) /
    Math.max(1, fim - inicio));
  const rmsInicio = rms(0, 4800);
  const rmsMeio = rms(meio - 2400, meio + 2400);
  const rmsFim = rms(amostras.length - 4800, amostras.length);
  const kbpsMedido = bytesMp3.length * 8 / duracaoArquivo / 1000;
  verificar("MP3 a 140 BPM: duração do ciclo novo e tom de 220 Hz mantido (v0.51)",
    Math.abs(duracaoArquivo - 4 / (140 / 120)) < 0.15 &&
    energia220 > energia257 * 3);
  verificar("MP3 exportado: fade in/out e ~64 kbps medidos no arquivo (v0.51)",
    rmsInicio < rmsMeio * 0.45 && rmsFim < rmsMeio * 0.45 &&
    kbpsMedido > 55 && kbpsMedido < 75);
}


// ---- v0.52: navegação, metrônomo, gravação, BPM, instrumentos, tags ----
{
  const pilha = () => window.__POVARIA_NAVEGACAO__.pilha();
  const clicar = async (seletor, espera = 700) => {
    document.querySelector(seletor)?.dispatchEvent(
      new window.MouseEvent("click", { bubbles: true, cancelable: true }));
    await esperar(espera);
  };
  // Sequência longa ida: Home -> Ritmo -> Detalhe -> Instrumento
  await clicar('[data-aba="home"]', 800);
  verificar("navegação: aba Home reseta a pilha (v0.52)",
    JSON.stringify(pilha()) === JSON.stringify(["#/"]));
  await clicar('a[data-variacao-card][data-ritmo="jongo"]', 1000);
  verificar("navegação: Home -> Tela de Ritmo empilha uma vez (v0.52)",
    JSON.stringify(pilha()) ===
      JSON.stringify(["#/", "#/ritmo/jongo/jongo-do-tamandare"]) &&
    document.querySelector("[data-appbar-voltar]")?.dataset.destino === "#/" &&
    document.querySelector("[data-appbar-voltar]")?.dataset.caminho
      .includes("Home"));
  await clicar(".botao-detalhes", 800);
  await clicar('a[href="#/instrumento/caxambu"]', 800);
  verificar("navegação: Ritmo -> Detalhe -> Instrumento, caminho no topo (v0.52)",
    pilha().length === 4 &&
    pilha()[3] === "#/instrumento/caxambu" &&
    document.querySelector("[data-appbar-voltar]")?.dataset.destino ===
      "#/ritmo-detalhes/jongo" &&
    document.querySelector("[data-appbar-voltar]")?.getAttribute("aria-label")
      .includes("Jongo"));
  // Volta tudo pelo botão do topo, sem loop nem duplicar
  await clicar("[data-appbar-voltar]", 700);
  verificar("navegação: voltar retorna ao Detalhe real (v0.52)",
    window.location.hash === "#/ritmo-detalhes/jongo" && pilha().length === 3);
  await clicar("[data-appbar-voltar]", 900);
  verificar("navegação: voltar retorna à Tela de Ritmo real (v0.52)",
    window.location.hash === "#/ritmo/jongo/jongo-do-tamandare" &&
    pilha().length === 2);
  await clicar("[data-appbar-voltar]", 800);
  verificar("navegação: voltar retorna à Home e some o voltar (v0.52)",
    window.location.hash === "#/" && pilha().length === 1 &&
    document.querySelector("[data-appbar-voltar]").hidden);
  window.history.back();
  await esperar(600);
  verificar("navegação: voltar do aparelho na raiz não ressuscita pilha (v0.52)",
    window.location.hash === "#/" && pilha().length === 1);
  // Trocar de aba no meio reseta; voltar vai para a aba, não p/ antes
  await clicar('a[data-variacao-card][data-ritmo="jongo"]', 1000);
  await clicar('[data-aba="loja"]', 900);
  verificar("navegação: aba Loja no meio reseta a pilha (v0.52)",
    JSON.stringify(pilha()) === JSON.stringify(["#/loja"]));
  await clicar("[data-loja-real]", 800);
  verificar("navegação: Loja -> loja real empilha sobre a aba (v0.52)",
    pilha().length === 2 && pilha()[0] === "#/loja");
  await clicar("[data-appbar-voltar]", 800);
  verificar("navegação: voltar da loja real cai na aba Loja (v0.52)",
    window.location.hash === "#/loja" && pilha().length === 1);
  window.history.back();
  await esperar(600);
  verificar("navegação: voltar do aparelho na raiz da Loja fica na Loja (v0.52)",
    window.location.hash === "#/loja" && pilha().length === 1);
  // Favoritos -> Ritmo: voltar é Favoritos, não Ritmos
  await clicar('[data-aba="favoritos"]', 800);
  await clicar("[data-favoritos-lista] [data-variacao-card]", 1000);
  verificar("navegação: Favoritos -> Ritmo, anterior real é Favoritos (v0.52)",
    document.querySelector("[data-appbar-voltar]")?.dataset.destino ===
      "#/favoritos");
  // Mesma tela repetida e link para ancestral não duplicam
  const pilhaAntesRepetir = pilha().join("|");
  document.querySelector('a[href="' + window.location.hash + '"]')
    ?.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
  await esperar(400);
  await clicar(".botao-detalhes", 800);
  const hrefLoop = document.querySelector("[data-variacao-acessar]")?.getAttribute("href");
  await clicar("[data-variacao-acessar]", 1000);
  verificar("navegação: mesma tela e ancestral sem duplicar/loop (v0.52)",
    pilha().join("|") === pilhaAntesRepetir &&
    window.location.hash === hrefLoop &&
    new Set(pilha()).size === pilha().length);
  // Voltar do aparelho desempilha igual ao botão do topo
  await clicar(".botao-detalhes", 800);
  window.history.back();
  await esperar(900);
  verificar("navegação: voltar do aparelho desempilha sem loop (v0.52)",
    window.location.hash === hrefLoop && pilha().join("|") === pilhaAntesRepetir);
}

{
  // Metrônomo na Angola: ciclo de 16 tempos a 68 BPM; o tempo é
  // 60/68, não ciclo/4. Troca de BPM, pausa/retomada e variação.
  await ir("#/ritmo/capoeira-angola/angola", 1100);
  const secao = document.querySelector("[data-player]");
  document.querySelector("[data-tocar]")?.click();
  await esperar(900);
  for (let passo = 0; passo < 10; passo++) {
    registro.contexto.currentTime += 0.35;
    await esperar(120);
  }
  const clicks = (secao.dataset.metronomoClicks || "").split(",").filter(Boolean).map(Number);
  const inicio = Number(secao.dataset.metronomoInicio);
  const espacos = clicks.slice(1).map((t, i) => t - clicks[i]);
  verificar("metrônomo Angola: tempo 60/68 e 16 tempos por ciclo (v0.52)",
    Math.abs(Number(secao.dataset.metronomoDuracaoTempo) - 60 / 68) < 0.001 &&
    secao.dataset.metronomoTemposPorCiclo === "16" &&
    espacos.length >= 3 &&
    espacos.slice(-3).every((e) => Math.abs(e - 60 / 68) < 0.002) &&
    clicks.some((t) => Math.abs(t - inicio) < 0.002));
  verificar("metrônomo nativo: click compensado pela latência de saída (v0.52)",
    secao.dataset.metronomoDeslocamentoClick === "0.010");
  // Troca de BPM tocando: grade nova ancorada no início do ciclo
  for (let i = 0; i < 16; i++) document.querySelector("[data-bpm-mais]")?.click();
  await esperar(800);
  for (let passo = 0; passo < 8; passo++) {
    registro.contexto.currentTime += 0.3;
    await esperar(120);
  }
  const clicks100 = (secao.dataset.metronomoClicks || "").split(",").filter(Boolean).map(Number);
  const espacos100 = clicks100.slice(1).map((t, i) => t - clicks100[i]);
  verificar("metrônomo troca de BPM 68->100 sem descompasso (v0.52)",
    document.querySelector("[data-bpm-valor]")?.textContent === "100" &&
    Math.abs(Number(secao.dataset.metronomoDuracaoTempo) - 60 / 100) < 0.001 &&
    espacos100.slice(-3).every((e) => Math.abs(e - 60 / 100) < 0.002));
  // Pausa cancela clicks futuros; retomada recomeça no tempo 1
  document.querySelector("[data-tocar]")?.click();
  await esperar(400);
  const clicksPausa = (secao.dataset.metronomoClicks || "").split(",").filter(Boolean).length;
  registro.contexto.currentTime += 3;
  await esperar(400);
  verificar("metrônomo pausa: nenhum click futuro soa (v0.52)",
    (secao.dataset.metronomoClicks || "").split(",").filter(Boolean).length === clicksPausa);
  document.querySelector("[data-tocar]")?.click();
  await esperar(900);
  const clicksRetomada = (secao.dataset.metronomoClicks || "").split(",").filter(Boolean).map(Number);
  verificar("metrônomo retomada: primeiro tempo junto do início do ciclo (v0.52)",
    clicksRetomada.length > clicksPausa &&
    Math.abs(clicksRetomada[clicksPausa] -
      Number(secao.dataset.metronomoInicio)) < 0.002);
  document.querySelector("[data-tocar]")?.click();
  await esperar(400);
  // Troca de variação: motor novo, grade do BPM da variação
  await ir("#/ritmo/capoeira-angola/regional", 1100);
  const secaoRegional = document.querySelector("[data-player]");
  document.querySelector("[data-tocar]")?.click();
  await esperar(900);
  registro.contexto.currentTime += 1.2;
  await esperar(300);
  verificar("metrônomo troca de variação: tempo da Regional 60/100 (v0.52)",
    Math.abs(Number(secaoRegional.dataset.metronomoDuracaoTempo) - 60 / 100) < 0.001 &&
    secaoRegional.dataset.metronomoTemposPorCiclo === "8");
  document.querySelector("[data-tocar]")?.click();
  await esperar(400);
}

{
  // BPM 40–260 nos botões e declaração nas Configurações
  await ir("#/ritmo/jongo/jongo-do-tamandare", 1100);
  for (let i = 0; i < 90; i++) document.querySelector("[data-bpm-mais]")?.click();
  await esperar(500);
  verificar("BPM botões: teto 260, não passa (v0.52)",
    document.querySelector("[data-bpm-valor]")?.textContent === "260");
  for (let i = 0; i < 130; i++) document.querySelector("[data-bpm-menos]")?.click();
  await esperar(500);
  verificar("BPM botões: piso 40, não desce (v0.52)",
    document.querySelector("[data-bpm-valor]")?.textContent === "40");
  await ir("#/configuracoes/audio", 800);
  verificar("BPM faixa 40–260 declarada nas Configurações (v0.52)",
    document.body.textContent.includes("BPM é limitado a 40–260"));
  await ir("#/configuracoes/metronomo", 800);
  verificar("metrônomo Configurações declara BPM 40–260 e primeiro tempo no ciclo (v0.52)",
    document.body.textContent.includes("tempo do BPM (de 40 a 260)") &&
    document.body.textContent.includes("primeiro tempo junto do início de cada ciclo"));
}

{
  // Gravação: parar conta 2 tempos; cancelar livre também parando;
  // segunda gravação fecha em ciclos inteiros com cauda preservada
  await ir("#/ritmo/jongo/jongo-do-tamandare", 1100);
  const secao = document.querySelector("[data-player]");
  document.querySelector("[data-adicionar-faixa]")?.click();
  await esperar(300);
  document.querySelector("[data-latencia-continuar]")?.click();
  await esperar(300);
  document.querySelector("[data-gravacao-parar]")?.click(); // Gravar
  await esperar(1200);
  let inicioCiclo = Number(secao.dataset.gravacaoInicioCiclo);
  registro.contexto.currentTime = inicioCiclo + 1.2;
  await esperar(300);
  const agoraParar = registro.contexto.currentTime;
  document.querySelector("[data-gravacao-parar]")?.click(); // Parar
  await esperar(250);
  verificar("gravação parar: conta 2 tempos e bloqueia BPM/tela (v0.52)",
    document.querySelector("[data-gravacao-parar]")?.dataset.estado === "parando" &&
    secao.dataset.gravacaoParadaTempos === "2" &&
    Math.abs(Number(secao.dataset.gravacaoFimParada) - (agoraParar + 2 * 0.5)) < 0.01 &&
    document.querySelector("[data-bpm-mais]").disabled &&
    !document.querySelector("[data-gravacao-cancelar]").disabled);
  document.querySelector("[data-gravacao-cancelar]")?.click();
  await esperar(500);
  verificar("gravação cancelar livre durante os 2 tempos, desbloqueia (v0.52)",
    !document.querySelector("[data-bpm-mais]").disabled &&
    secao.dataset.gravacaoBloqueada === "0");
  // Segunda gravação até o fim dos 2 tempos
  document.querySelector("[data-gravacao-parar]")?.click();
  await esperar(1200);
  inicioCiclo = Number(secao.dataset.gravacaoInicioCiclo);
  registro.contexto.currentTime = inicioCiclo + 4.2;
  await esperar(300);
  document.querySelector("[data-gravacao-parar]")?.click();
  await esperar(1400);
  verificar("gravação 2 tempos: faixa fecha em 2 ciclos inteiros (v0.52)",
    document.querySelector("[data-gravacao-parar]")?.dataset.estado === "pendente" &&
    document.querySelector("[data-gravacao-status]")?.textContent.includes("2 ciclos"));
  document.querySelector("[data-gravacao-descartar]")?.click();
  await esperar(400);
}

{
  // Instrumento cadastrado sem ritmo some; ao entrar num ritmo
  // (stem importado) volta. BPM importado fora da faixa é limitado.
  const catalogoEmbutido = window.__POVARIA_CATALOGO__;
  const stemsJongo = catalogoEmbutido.stems
    .filter((st) => st.loop === "jongo-toque-de-referencia");
  const instrumentoNovo = {
    slug: "instrumento-sem-ritmo-xyz",
    nome: "Instrumento Sem Ritmo XYZ",
    descricao: "Cadastrado, ainda sem ritmo.",
    profissionais: [{ slug: "prof-xyz", nome: "Professor XYZ" }],
    lojas: [{ slug: "loja-xyz", nome: "Loja XYZ" }],
  };
  async function domComImportado(camada, hash) {
    const idb = new IDBFactory();
    await new Promise((resolve, reject) => {
      const pedido = idb.open("povaria", 1);
      pedido.onupgradeneeded = () => pedido.result.createObjectStore("kv");
      pedido.onsuccess = () => {
        const tx = pedido.result.transaction("kv", "readwrite");
        tx.objectStore("kv").put(camada, "importado:catalogo");
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      };
      pedido.onerror = () => reject(pedido.error);
    });
    const errosDom = [];
    const criado = criarDom(`https://povaria.teste/${hash}`, {
      tourFeito: true, erros: errosDom, idb,
    });
    await esperarAte(
      () => !criado.document.querySelector("[data-splash]"),
      "splash do dom importado", 6000);
    await esperar(700);
    return criado;
  }
  const semRitmo = await domComImportado(
    { ritmos: [], variacoes: [], loops: [], stems: [], instrumentos: [instrumentoNovo] },
    "#/instrumentos");
  const docSem = semRitmo.document;
  verificar("instrumento sem ritmo: fora da lista e da busca (v0.52)",
    !docSem.querySelector('a[href="#/instrumento/instrumento-sem-ritmo-xyz"]') &&
    !docSem.querySelector("#conteudo").textContent.includes("Instrumento Sem Ritmo XYZ"));
  semRitmo.window.location.hash = "#/instrumento/instrumento-sem-ritmo-xyz";
  await esperar(800);
  verificar("instrumento sem ritmo: detalhe direto não exibe (v0.52)",
    docSem.querySelector("#conteudo").textContent.includes("não encontrado") &&
    !docSem.querySelector("#conteudo").textContent.includes("Instrumento Sem Ritmo XYZ"));
  semRitmo.window.location.hash = "#/loja";
  await esperar(900);
  verificar("instrumento sem ritmo: fora da Loja (produto e serviço) (v0.52)",
    !docSem.querySelector("#conteudo").textContent.includes("Instrumento Sem Ritmo XYZ") &&
    !docSem.querySelector("#conteudo").textContent.includes("Professor XYZ") &&
    !docSem.querySelector("#conteudo").textContent.includes("Loja XYZ"));
  semRitmo.dom.window.close();

  const loopJongo = catalogoEmbutido.loops
    .find((l) => l.slug === "jongo-toque-de-referencia");
  const comRitmo = await domComImportado({
    ritmos: [], variacoes: [],
    loops: [{ ...loopJongo, andamento_bpm: 999 }],
    stems: [...stemsJongo, {
      loop: "jongo-toque-de-referencia",
      instrumento: "instrumento-sem-ritmo-xyz",
      audio_stem: stemsJongo[0].audio_stem,
      ordem: 99, volume_padrao: 0.5,
    }],
    instrumentos: [instrumentoNovo],
  }, "#/instrumentos");
  const docCom = comRitmo.document;
  verificar("instrumento entrou num ritmo: volta para a lista (v0.52)",
    !!docCom.querySelector('a[href="#/instrumento/instrumento-sem-ritmo-xyz"]'));
  comRitmo.window.location.hash = "#/ritmo/jongo/jongo-do-tamandare";
  await esperar(1100);
  console.log("DEBUG-BPM-IMPORTADO", JSON.stringify({
    hash: comRitmo.window.location.hash,
    bpm: docCom.querySelector("[data-bpm-valor]")?.textContent,
    limitado: docCom.querySelector("[data-player]")?.dataset.bpmLimitado,
    faixa: docCom.querySelector("[data-player]")?.dataset.bpmFaixa,
    conteudo: docCom.querySelector("#conteudo").textContent.slice(0, 160),
  }));
  verificar("BPM importado 999 limitado a 260, clamp declarado (v0.52)",
    docCom.querySelector("[data-bpm-valor]")?.textContent === "260" &&
    docCom.querySelector("[data-player]")?.dataset.bpmLimitado === "1" &&
    docCom.querySelector("[data-player]")?.dataset.bpmFaixa === "40-260");
  comRitmo.dom.window.close();
}

{
  // Evidência de tags: MP3 gerado pelo caminho do app, lido de
  // volta com ffprobe campo a campo; vídeo pelo caminho do app
  // (MediaRecorder simulado aqui) com container/marca e sem tags.
  const { execFileSync } = await import("node:child_process");
  const sonda = JSON.parse(execFileSync("ffprobe", [
    "-v", "error", "-show_entries", "format=format_name,duration:stream=codec_name,sample_rate,channels",
    "-show_entries", "format_tags", "-of", "json",
    "/tmp/povaria-exportado-v53.mp3",
  ], { encoding: "utf8" }));
  const tags = sonda.format?.tags || {};
  console.log("EVIDENCIA-MP3", JSON.stringify({
    formato: sonda.format?.format_name,
    duracao: sonda.format?.duration,
    stream: sonda.streams?.[0],
    tags,
  }));
  verificar("tags MP3 lidas com ffprobe: título/artista/álbum/compositor/gênero/BPM/ano/codificador/comentário (v0.52)",
    Boolean(tags.title && tags.artist && tags.album && tags.composer &&
      tags.genre && tags.TBPM && tags.date && tags.encoded_by && tags["comment-por"]) &&
    tags.album.includes("POV Ritmos") &&
    tags["comment-por"].includes("Apoena Machado"));
  const evidenciaVideo = globalThis.__evidenciaVideo || {};
  console.log("EVIDENCIA-VIDEO", JSON.stringify(evidenciaVideo));
  verificar("vídeo pelo caminho do app: container do MediaRecorder + marca, sem tags escritas (v0.52)",
    evidenciaVideo.mimeType.startsWith("video/webm") &&
    evidenciaVideo.origemVideo === "canvas" &&
    evidenciaVideo.marca === "criado-com-logo" &&
    evidenciaVideo.transparencia === "0.5" &&
    evidenciaVideo.textosMarca.includes("Criado com") &&
    !html.includes("metadata:") && !html.includes("setMetadata"));
}

// ---- v0.53: detector de BPM, bolinhas 40–260, rótulo removido,
// gravação em BPM alterado na forma natural ----
{
  await ir("#/ritmo/jongo/jongo-do-tamandare", 1100);
  const secao = document.querySelector("[data-player]");

  // Detector sintético: trilha de cliques conhecida.
  const trilhaCliques = (bpm, tempos, sr = 22050) => {
    const duracao = tempos * 60 / bpm;
    const x = new Float32Array(Math.round(duracao * sr));
    for (let t = 0; t < tempos; t++) {
      const inicio = Math.round(t * 60 / bpm * sr);
      for (let i = 0; i < 900 && inicio + i < x.length; i++) {
        x[inicio + i] += Math.sin(2 * Math.PI * 180 * i / sr) *
          Math.exp(-i / (sr * 0.02)) * (t % 4 === 0 ? 1 : 0.7);
      }
      // Subdivisão fraca no meio do tempo (como um chocalho).
      const meio = inicio + Math.round(30 / bpm * sr);
      for (let i = 0; i < 300 && meio + i < x.length; i++) {
        x[meio + i] += 0.25 * Math.sin(2 * Math.PI * 6000 * i / sr) *
          Math.exp(-i / (sr * 0.005));
      }
    }
    return x;
  };
  const detCiclo = secao.__detectarBpmDeAmostras(
    trilhaCliques(120, 8), 22050, { modo: "ciclo" });
  verificar("detector ciclo: 120 BPM, 8 tempos, confiança e rivais (v0.53)",
    detCiclo.bpmArredondado === 120 && detCiclo.temposPorCiclo === 8 &&
    detCiclo.confianca > 0 && detCiclo.candidatos.length >= 3);
  const detLivre = secao.__detectarBpmDeAmostras(
    trilhaCliques(90, 12), 22050, { modo: "livre" });
  verificar("detector livre (arquivo): ~90 BPM sem amarrar ao ciclo (v0.53)",
    Math.abs(detLivre.bpm - 90) < 2 && detLivre.candidatos.length >= 3);
  let erroSilencio = "";
  try {
    secao.__detectarBpmDeAmostras(new Float32Array(22050), 22050, {});
  } catch (e) { erroSilencio = e.message; }
  verificar("detector: silêncio é erro declarado, não BPM inventado (v0.53)",
    erroSilencio.includes("silencioso"));

  // UI (v0.54): Detectar BPM do loop dentro da janelinha do
  // metrônomo; o de arquivo em Configurações > Desenvolvedor >
  // Scripts; ícones novos de vídeo/exportar. Detecção do loop
  // com stems preenchidos
  // de cliques a 120; aplicar só após confirmação, sem mexer no
  // cadastro (data-bpm-original continua 120).
  document.querySelector("[data-painel-acoes-botao]")?.click();
  await esperar(250);
  const modalMetronomo = document.querySelector("[data-metronomo-modal]");
  verificar("detector: botão do loop dentro da janelinha do metrônomo (v0.54)",
    !!modalMetronomo?.querySelector("[data-detectar-bpm-loop]") &&
    !!modalMetronomo?.querySelector("[data-detectar-bpm-resultado]") &&
    !document.querySelector("[data-painel-acoes] [data-detectar-bpm-loop]") &&
    !document.querySelector("[data-painel-acoes] [data-detectar-bpm-arquivo]"));
  const grupoDev = document.querySelector('[data-config-grupo="desenvolvedor"]');
  verificar("detector: arquivo em Configurações > Desenvolvedor > Scripts (v0.54)",
    !!grupoDev?.querySelector("[data-detectar-bpm-arquivo]") &&
    !!grupoDev?.querySelector("[data-detectar-bpm-entrada]") &&
    (grupoDev?.textContent || "").includes("Scripts"));
  verificar("ícones novos de Gravar vídeo e Exportar Áudio (v0.54)",
    html.includes('"gravar-video"') &&
    !!document.querySelector("[data-gravar-video] svg .icone-acento-cheio") &&
    !!document.querySelector("[data-exportar-audio] svg .icone-acento") &&
    document.querySelector("[data-gravar-video] svg")?.innerHTML !==
      document.querySelector("[data-exportar-audio] svg")?.innerHTML);
  const motor = secao.__motor;
  await motor.carregar();
  const cliques48k = trilhaCliques(120, 8, 48000);
  for (const canal of motor.canais.filter((c) => c.buffer && !c.faixaAdicionada)) {
    const dados = canal.buffer.getChannelData(0);
    dados.fill(0);
    dados.set(cliques48k.subarray(0, Math.min(dados.length, cliques48k.length)));
  }
  for (let i = 0; i < 10; i++) document.querySelector("[data-bpm-mais]")?.click();
  await esperar(300);
  document.querySelector("[data-metronomo-botao]")?.click();
  await esperar(200);
  verificar("janelinha do metrônomo abre com o botão de detectar (v0.54)",
    modalMetronomo && !modalMetronomo.hidden);
  document.querySelector("[data-detectar-bpm-loop]")?.click();
  await esperar(600);
  const textoDeteccao =
    document.querySelector("[data-detectar-bpm-texto]")?.textContent || "";
  verificar("detector UI: mostra BPM, confiança, rivais e não aplica sozinho (v0.53)",
    textoDeteccao.includes("120") && textoDeteccao.includes("confiança") &&
    textoDeteccao.includes("rivais") &&
    document.querySelector("[data-bpm-valor]")?.textContent === "140" &&
    secao.dataset.bpmOriginal === "120");
  document.querySelector("[data-detectar-bpm-aplicar]")?.click();
  await esperar(300);
  verificar("detector UI: Usar este BPM ajusta só o seletor, cadastro intacto (v0.53)",
    document.querySelector("[data-bpm-valor]")?.textContent === "120" &&
    secao.dataset.bpmOriginal === "120");

  // Bolinhas em BPM extremo: instantes de acendimento derivados
  // da âncora espaçados de exatamente 60/BPM, troca durante o play.
  verificar("bolinhas sem transição CSS borrando o tempo (v0.53)",
    html.includes("transition: none;") &&
    !html.includes("transition: background-color 60ms"));
  document.querySelector("[data-tocar]")?.click();
  await esperar(900);
  for (let i = 0; i < 70; i++) document.querySelector("[data-bpm-mais]")?.click();
  await esperar(400);
  verificar("troca de BPM acompanha sem esperar parar de tocar (v0.53)",
    document.querySelector("[data-bpm-valor]")?.textContent === "260" &&
    Math.abs(motor.taxa - 260 / 120) < 0.001);
  for (let passo = 0; passo < 14; passo++) {
    registro.contexto.currentTime += 0.12;
    await esperar(90);
  }
  let temposLuzes = (secao.dataset.luzesTempos || "")
    .split(",").filter(Boolean).map(Number);
  let espacosLuzes = temposLuzes.slice(1).map((t, i) => t - temposLuzes[i]);
  verificar("bolinhas a 260 BPM: tempos espaçados de 60/260 (v0.53)",
    espacosLuzes.length >= 5 &&
    espacosLuzes.slice(-5).every((e) => Math.abs(e - 60 / 260) < 0.002) &&
    Math.abs(Number(secao.dataset.luzesDuracaoTempo) - 60 / 260) < 0.001 &&
    [...document.querySelectorAll("[data-luz-ciclo]")]
      .filter((l) => l.classList.contains("acesa")).length === 1);
  for (let i = 0; i < 110; i++) document.querySelector("[data-bpm-menos]")?.click();
  await esperar(400);
  for (let passo = 0; passo < 18; passo++) {
    registro.contexto.currentTime += 0.4;
    await esperar(90);
  }
  temposLuzes = (secao.dataset.luzesTempos || "")
    .split(",").filter(Boolean).map(Number);
  espacosLuzes = temposLuzes.slice(1).map((t, i) => t - temposLuzes[i]);
  verificar("bolinhas a 40 BPM: tempos espaçados de 60/40, troca no play (v0.53)",
    document.querySelector("[data-bpm-valor]")?.textContent === "40" &&
    espacosLuzes.slice(-3).every((e) => Math.abs(e - 60 / 40) < 0.002));
  document.querySelector("[data-tocar]")?.click();
  await esperar(400);
  verificar("bolinhas apagam ao parar, sem timer vivo (v0.53)",
    [...document.querySelectorAll("[data-luz-ciclo]")]
      .every((l) => !l.classList.contains("acesa")));
}

{
  // Gravação com BPM alterado (240, dobro do natural 120): aviso
  // honesto + botão do BPM natural; faixa guardada na forma
  // natural (metade das amostras) com taxa/BPM registrados, e o
  // buffer do canal alinhado ao ciclo inteiro (conversão única).
  await ir("#/", 600);
  await ir("#/ritmo/jongo/jongo-do-tamandare", 1100);
  const secao = document.querySelector("[data-player]");
  for (let i = 0; i < 60; i++) document.querySelector("[data-bpm-mais]")?.click();
  await esperar(300);
  document.querySelector("[data-adicionar-faixa]")?.click();
  await esperar(300);
  document.querySelector("[data-latencia-continuar]")?.click();
  await esperar(300);
  const aviso = document.querySelector("[data-gravacao-bpm-aviso]");
  verificar("gravar fora do BPM natural: aviso claro + botão natural (v0.53)",
    aviso && !aviso.hidden &&
    aviso.textContent.includes("240 BPM") &&
    aviso.textContent.includes("máxima qualidade") &&
    document.querySelector("[data-gravacao-bpm-natural]")
      ?.textContent.includes("120"));
  document.querySelector("[data-gravacao-bpm-natural]")?.click();
  await esperar(300);
  verificar("botão volta ao BPM natural e o aviso some (v0.53)",
    document.querySelector("[data-bpm-valor]")?.textContent === "120" &&
    document.querySelector("[data-gravacao-bpm-aviso]")?.hidden);
  for (let i = 0; i < 60; i++) document.querySelector("[data-bpm-mais]")?.click();
  await esperar(300);
  document.querySelector("[data-gravacao-parar]")?.click(); // Gravar
  await esperar(1200);
  const inicioCiclo = Number(secao.dataset.gravacaoInicioCiclo);
  registro.contexto.currentTime = inicioCiclo + 1.1;
  await esperar(250);
  document.querySelector("[data-gravacao-parar]")?.click(); // Parar (2 tempos)
  await esperar(900);
  const statusGravacao =
    document.querySelector("[data-gravacao-status]")?.textContent || "";
  verificar("gravação a 240 pronta declarando a conversão única (v0.53)",
    statusGravacao.includes("240 BPM") &&
    statusGravacao.includes("convertida uma única vez") &&
    !document.querySelector("[data-gravacao-nome]")?.hidden);
  document.querySelector("[data-gravacao-nome] button[type=submit]")?.click();
  await esperar(900);
  const faixasGuardadas = await new Promise((resolve) => {
    const pedido = window.indexedDB.open("povaria", 1);
    pedido.onsuccess = () => {
      const tx = pedido.result.transaction("kv", "readonly");
      const leitura = tx.objectStore("kv")
        .get("faixas:jongo:jongo-toque-de-referencia");
      leitura.onsuccess = () => resolve(leitura.result || []);
      leitura.onerror = () => resolve([]);
    };
    pedido.onerror = () => resolve([]);
  });
  const faixa240 = faixasGuardadas.find((f) => f.bpmGravacao === 240);
  verificar("faixa guardada natural: taxa 2, PCM de 2 s (não 4 s reamostrados) (v0.53)",
    !!faixa240 && faixa240.taxaGravacao === 2 &&
    faixa240.pcm.length === 96000 * (faixa240.canais === 2 ? 2 : 1) &&
    faixa240.ciclos === 1 && faixa240.duracaoCiclo === 4);
  const canal240 = secao.__motor.canais.find(
    (c) => c.faixaId === faixa240?.id);
  verificar("buffer do canal alinhado ao ciclo de 4 s ao tocar (v0.53)",
    !!canal240 && canal240.buffer.length === 192000 &&
    canal240.duracaoPropria === 4);
  console.log("EVIDENCIA-GRAVACAO-240", JSON.stringify({
    taxaGravacao: faixa240?.taxaGravacao,
    bpmGravacao: faixa240?.bpmGravacao,
    amostrasGuardadas: faixa240?.pcm?.length,
    canais: faixa240?.canais,
    bufferAlinhadoQuadros: canal240?.buffer?.length,
  }));
}


verificar("sem erros de JS", erros.length === 0);
verificar("sem código vazado como texto",
  !texto().includes("function render") && !texto().includes("const __CATALOGO__"));

console.log(`\n${ok} ok, ${falhas.length} falhas`);
if (falhas.length) { console.log("FALHAS:", falhas.join(" | ")); process.exit(1); }
process.exit(0);
