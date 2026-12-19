// Teste executando o artefato final (povaria-teste.html) em jsdom,
// com WebAudio/getUserMedia e ponte nativa simulados: v0.32 —
// Valor padrão de ajuste 0/0 de fábrica sem sobrescrever valor
// salvo; seletor Loop da faixa adicionada (desmarcado toca uma
// vez, marcado repete, guardado e viajando no zip da variação);
// contador total de ciclos abaixo das bolinhas somando por ciclo,
// congelando ao parar e zerando no próximo Play; quadro Sobre o
// loop no detalhe do instrumento; menus de ação compactos com
// ícone em cada item. Regressão v0.31: Detectar latência presente,
// Home, Loja, Meus Arquivos, Versões e Ajuda.
// Uso: node frontend/testes/teste-v32.mjs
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
// v0.32
// ---------------------------------------------------------------------------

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

const erros = [];
await semearFaixa();
const { window, document, registro } = criarDom("https://povaria.local/", {
  erros,
  preferencias: {
    "povaria:tour-boas-vindas": "feito",
    "povaria:modo-desenvolvedor": "1",
  },
});
await esperarAte(() => document.querySelector("#lista-ritmos-home"), "home");

// Versões e Ajuda da v0.32.
window.location.hash = "#/versoes";
await esperarAte(
  () => document.querySelector("[data-versao-atual]")?.textContent === "0.32-teste",
  "versões v0.32",
);
verificar("v0.32 no topo de Versões",
  document.querySelector("[data-versao-item] strong")?.textContent === "v0.32-teste");
verificar("Versões explicam padrões 0, seletor Loop, contador e quadro",
  document.body.textContent.includes("nasce em 0 ms nos dois campos") &&
  document.body.textContent.includes("seletor Loop") &&
  document.body.textContent.includes("Contador total de ciclos") &&
  document.body.textContent.includes("quadro Sobre o loop"));
window.location.hash = "#/ajuda";
await esperarAte(() => document.body.textContent.includes("contador total soma 1"),
  "ajuda com contador total");
verificar("Ajuda documenta contador, seletor Loop e quadro do loop",
  document.body.textContent.includes("seletor Loop") &&
  document.body.textContent.includes("quadro Sobre o loop") &&
  document.body.textContent.includes("0 ms de fábrica"));

// Menu principal compacto com ícone em cada item.
const itensMenuPrincipal = [...document.querySelectorAll("#menu [role='menuitem']")];
verificar("menu principal: ícone em cada item",
  itensMenuPrincipal.length === 6 &&
  itensMenuPrincipal.every((a) => a.querySelector("svg.menu-item-icone")));
verificar("menus compactos no CSS (pouco espaço entre itens)",
  html.includes(".menu a, .video-menu button, .menu-dev button") &&
  html.includes("padding: 0.42rem 0.6rem") &&
  html.includes(".menu-item-icone"));

// Configurações: padrões de fábrica 0/0, Detectar latência presente.
window.location.hash = "#/configuracoes";
await esperarAte(() => document.querySelector("[data-ajuste-padrao-audio-valor]"),
  "configurações");
verificar("padrões de fábrica 0 ms nos dois campos",
  document.querySelector("[data-ajuste-padrao-audio-valor]").value === "0" &&
  document.querySelector("[data-ajuste-padrao-video-valor]").value === "0");
verificar("regressão v0.31: Detectar latência e grupo desenvolvedor presentes",
  Boolean(document.querySelector("[data-detectar-latencia-audio]")) &&
  Boolean(document.querySelector("[data-detectar-latencia-video]")) &&
  Boolean(document.querySelector("[data-limpar-cache]")) &&
  Boolean(document.querySelector("[data-apagar-ritmos]")));

// Valor já salvo no aparelho não é sobrescrito pelo padrão novo.
const salvo = criarDom("https://povaria.local/", {
  erros,
  preferencias: {
    "povaria:tour-boas-vindas": "feito",
    "povaria:ajuste-padrao-audio-ms": "-390",
    "povaria:ajuste-padrao-video-ms": "260",
  },
});
await esperarAte(
  () => salvo.document.querySelector("[data-ajuste-padrao-audio-valor]"),
  "configurações com valor salvo",
);
verificar("valor salvo (−390/260) não é sobrescrito pelo padrão 0",
  salvo.document.querySelector("[data-ajuste-padrao-audio-valor]").value === "-390" &&
  salvo.document.querySelector("[data-ajuste-padrao-video-valor]").value === "260" &&
  salvo.window.localStorage.getItem("povaria:ajuste-padrao-audio-ms") === "-390");
salvo.window.close();

// Tela de Ritmo: contador total + seletor Loop da faixa semeada.
window.location.hash = "#/ritmo/jongo/jongo-do-tamandare";
await esperarAte(() => document.querySelector("[data-faixa-loop]"),
  "faixa semeada no mixer");
const secao = document.querySelector("[data-player]");
const motor = secao.__motor;
const contador = document.querySelector("[data-contador-ciclos-total]");
const caixaBolinhas = document.querySelector("[data-luzes-ciclo]");
verificar("contador total logo abaixo das bolinhas, começando em 0",
  Boolean(contador) && contador.textContent === "Ciclos: 0" &&
  caixaBolinhas.parentElement.contains(contador) &&
  caixaBolinhas.compareDocumentPosition(contador) &
    window.Node.DOCUMENT_POSITION_FOLLOWING);
const seletorLoop = document.querySelector("[data-faixa-loop]");
verificar("faixa antiga (sem campo) nasce com Loop marcado",
  seletorLoop.checked === true &&
  document.body.textContent.includes("Desmarcado: toca uma vez"));

document.querySelector("[data-tocar]").click();
await esperarAte(() => motor.tocando, "loop tocando");
const fontesTocando = registro.fontes.filter((f) => f.inicios.length);
const fonteFaixa = fontesTocando.at(-1);
verificar("tocando: stems e faixa em loop",
  fontesTocando.length >= 4 && fontesTocando.every((f) => f.loop === true));

// Avança o relógio simulado: 2 ciclos completos e meio.
registro.contexto.currentTime = motor.inicio + motor.ciclo * 2 + motor.ciclo / 2;
await esperarAte(() => contador.textContent === "Ciclos: 2",
  "contador somando por ciclo");
verificar("contador total soma 1 a cada ciclo completo",
  motor.ciclosCompletos() === 2 && motor.cicloAtual() === 3);

// Mudar o BPM não zera a conta.
document.querySelector("[data-bpm-mais]").click();
document.querySelector("[data-bpm-mais]").click();
await esperar(250);
verificar("mudar o BPM não zera o contador total",
  contador.textContent === "Ciclos: 2" && motor.ciclosCompletos() === 2);

// Desmarcar o Loop: fonte para de repetir e a escolha persiste.
seletorLoop.click();
await esperarAte(async () => true, "clique no seletor");
await esperar(200);
let faixas = await lerFaixas();
verificar("Loop desmarcado: faixa toca uma vez e escolha guardada",
  seletorLoop.checked === false && fonteFaixa.loop === false &&
  faixas[0]?.loop === false &&
  [...document.querySelectorAll("[data-aviso-central]")]
    .some((a) => a.textContent.includes("toca uma vez só")));

// Fonte encerrada + remarcar: faixa religa alinhada, repetindo.
fonteFaixa.onended?.();
const fontesAntes = registro.fontes.length;
seletorLoop.click();
await esperar(200);
faixas = await lerFaixas();
const fonteReligada = registro.fontes.slice(fontesAntes)
  .find((f) => f.inicios.length);
verificar("Loop remarcado após encerrar: faixa religa repetindo",
  seletorLoop.checked === true && Boolean(fonteReligada) &&
  fonteReligada.loop === true && faixas[0]?.loop === true);

// Desmarca de novo para o zip levar loop=false.
seletorLoop.click();
await esperar(200);
faixas = await lerFaixas();
verificar("Loop desmarcado de novo antes de exportar",
  faixas[0]?.loop === false);

// Parar congela o total; próximo Play zera e recomeça.
document.querySelector("[data-tocar]").click();
await esperar(250);
verificar("parar congela o contador no total",
  !motor.tocando && contador.textContent === "Ciclos: 2" &&
  motor.ciclosCompletos() === 2 && motor.cicloAtual() === 3);
document.querySelector("[data-tocar]").click();
await esperarAte(() => motor.tocando, "loop tocando de novo");
await esperarAte(() => contador.textContent === "Ciclos: 0",
  "contador zerado no novo Play");
verificar("próximo Play zera o contador e recomeça",
  motor.ciclosCompletos() === 0 && motor.cicloAtual() === 1);
const fonteFaixaNova = registro.fontes.filter((f) => f.inicios.length).at(-1);
verificar("faixa sem Loop toca uma vez a cada Play",
  fonteFaixaNova.loop === false);
registro.contexto.currentTime = motor.inicio + motor.ciclo + 0.1;
await esperarAte(() => contador.textContent === "Ciclos: 1",
  "contador somando no novo Play");
document.querySelector("[data-tocar]").click();
await esperar(200);

// Quadro Sobre o loop no detalhe do instrumento (candongueiro).
window.location.hash = "#/instrumento/candongueiro";
await esperarAte(() => document.querySelector("[data-quadro-loop]"),
  "quadro sobre o loop");
const linhaQuadro = document.querySelector(
  "[data-quadro-loop-linha='jongo-toque-de-referencia']");
verificar("quadro Sobre o loop: quantidade de ciclos, BPM e compasso",
  Boolean(linhaQuadro) &&
  linhaQuadro.textContent.includes("Quantidade de ciclos do loop: 1 ciclo por volta") &&
  linhaQuadro.textContent.includes("120 BPM") &&
  linhaQuadro.textContent.includes("compasso 4/4"));
verificar("quadro Sobre o loop: ciclo atual parado com total",
  linhaQuadro.querySelector("[data-quadro-loop-atual]").textContent
    .includes("Ciclo atual: 2 (parado; 1 ciclo completo)"));

// Menus ⋮ de vídeo/áudio com ícone em cada item (Meus Arquivos).
window.location.hash = "#/meus-arquivos";
await esperarAte(() => document.querySelector("[data-audio-menu], [data-video-menu]"),
  "menus de Meus Arquivos");
const itensMenusArquivos = [
  ...document.querySelectorAll("[data-audio-menu] [role='menuitem'], [data-video-menu] [role='menuitem']"),
];
verificar("menus ⋮ de áudio/vídeo: ícone em cada item",
  itensMenusArquivos.length >= 4 &&
  itensMenusArquivos.every((b) => b.querySelector("svg.menu-item-icone")));

// Exportar variação leva loop=false; importar em instalação limpa
// traz a faixa com o seletor desmarcado.
window.location.hash = "#/ritmo/jongo/jongo-do-tamandare";
await esperarAte(() => document.querySelector("[data-menu-dev-botao]"),
  "menu desenvolvedor");
document.querySelector("[data-menu-dev-botao]").click();
await esperar(150);
const itensMenuDev = [...document.querySelectorAll("[data-menu-dev] [role='menuitem']")];
verificar("menu do desenvolvedor: ícone em cada item",
  itensMenuDev.length === 2 &&
  itensMenuDev.every((b) => b.querySelector("svg.menu-item-icone")));
document.querySelector("[data-exportar-variacao]").click();
await esperarAte(() => registro.downloads.some((d) => d.nome?.endsWith(".zip")),
  "zip da variação exportado");
const zipDownload = registro.downloads.find((d) => d.nome?.includes("variacao"));
const zipVariacao = Buffer.from(zipDownload.base64, "base64");
const manifesto = JSON.parse(new TextDecoder().decode(
  lerZipNode(zipVariacao).get("manifesto.json")));
verificar("zip da variação leva o seletor Loop da faixa",
  manifesto.faixas.length === 1 && manifesto.faixas[0].faixa.loop === false);

const idbLimpo = new IDBFactory();
const limpo = criarDom("https://povaria.local/", {
  erros, idb: idbLimpo,
  preferencias: {
    "povaria:tour-boas-vindas": "feito",
    "povaria:modo-desenvolvedor": "1",
  },
});
await esperarAte(() => limpo.document.querySelector("#lista-ritmos-home"),
  "instalação limpa");
limpo.window.location.hash = "#/configuracoes";
await esperarAte(() => limpo.document.querySelector("[data-importar-variacao-botao]"),
  "importar variação");
limpo.document.querySelector("[data-importar-variacao-botao]").click();
await esperar(200);
limpo.window.dispatchEvent(new limpo.window.CustomEvent("povaria-arquivo", {
  detail: {
    tipo: "povaria-variacao",
    nome: "povaria-variacao-jongo.zip",
    base64: zipVariacao.toString("base64"),
  },
}));
await esperarAte(() => {
  const el = limpo.document.querySelector("[data-importar-resultado]");
  return el && !el.hidden && el.textContent.includes("importada");
}, "variação importada");
limpo.window.location.hash = "#/ritmo/jongo/jongo-do-tamandare";
await esperarAte(() => limpo.document.querySelector("[data-faixa-loop]"),
  "faixa importada no mixer");
verificar("importar variação: faixa volta com Loop desmarcado",
  limpo.document.querySelector("[data-faixa-loop]").checked === false &&
  limpo.document.body.textContent.includes("Minha faixa teste"));
limpo.window.close();

// Regressão v0.31: Home e Loja.
window.location.hash = "#/home";
await esperarAte(() => document.querySelector("#lista-ritmos-home"), "home");
verificar("regressão: Home com ritmos e variações",
  document.body.textContent.includes("Jongo") &&
  document.body.textContent.includes("Regional"));
window.location.hash = "#/loja";
await esperarAte(() => document.querySelector("[data-produto-card], .produto-card"),
  "loja");
verificar("regressão: Loja abre com produtos",
  document.body.textContent.includes("Loja"));

verificar("sem erros de JS", erros.length === 0);
verificar("sem código vazado como texto",
  !document.querySelector("#conteudo").textContent.includes("definirLoopCanal") &&
  !document.querySelector("#conteudo").textContent.includes("registrarEstadoLoop"));

console.log(`\n${ok} checagens OK, ${falhas.length} falhas`);
if (falhas.length) {
  console.log("Falhas:", falhas.join(" | "));
  process.exit(1);
}
