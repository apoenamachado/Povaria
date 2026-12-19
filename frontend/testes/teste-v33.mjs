// Teste executando o artefato final (povaria-teste.html) em jsdom,
// com WebAudio/getUserMedia e ponte nativa simulados: v0.33 —
// Renomear/Excluir da faixa como ícones; Loop da faixa nova
// desativado de fábrica e configuração "Loop ativo para novas
// faixas" em Configurações > Áudio (persistente, sem mudar
// faixas existentes); ciclo em ms junto ao ajuste fino, certo
// para o BPM e acompanhando a mudança de BPM. Regressão v0.32:
// contador de ciclos, seletor Loop, padrões 0 e Detectar
// latência presente.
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







// ---------------------------------------------------------------------------
// v0.33
// ---------------------------------------------------------------------------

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

// Versões e Ajuda da v0.33.
window.location.hash = "#/versoes";
await esperarAte(
  () => document.querySelector("[data-versao-atual]")?.textContent === "0.33-teste",
  "versões v0.33",
);
verificar("v0.33 no topo de Versões",
  document.querySelector("[data-versao-item] strong")?.textContent === "v0.33-teste");
verificar("Versões explicam ícones, Loop desativado e ciclo em ms",
  document.body.textContent.includes("Renomear e Excluir viraram ícones") &&
  document.body.textContent.includes("Loop ativo para novas faixas") &&
  document.body.textContent.includes("(Ciclo: YY ms)"));
window.location.hash = "#/ajuda";
await esperarAte(() => document.body.textContent.includes("Loop ativo para novas faixas"),
  "ajuda com Loop ativo");
verificar("Ajuda documenta ícones, Loop desativado e ciclo em ms",
  document.body.textContent.includes("ícones de lápis e lixeira") &&
  document.body.textContent.includes("nasce com o Loop desativado") &&
  document.body.textContent.includes("(Ciclo: YY ms"));

// Configurações > Áudio: Loop ativo para novas faixas desligado de
// fábrica, persistindo ao ligar/desligar.
window.location.hash = "#/configuracoes";
await esperarAte(() => document.querySelector("[data-loop-ativo-novas-faixas]"),
  "configurações");
const checkLoopNovas = document.querySelector("[data-loop-ativo-novas-faixas]");
verificar("Loop ativo para novas faixas desligado de fábrica, no grupo Áudio",
  checkLoopNovas.checked === false &&
  checkLoopNovas.closest("[data-config-grupo]")?.dataset.configGrupo === "áudio" &&
  document.body.textContent.includes("Loop ativo para novas faixas"));
checkLoopNovas.click();
await esperar(150);
verificar("ligar a configuração persiste no aparelho",
  checkLoopNovas.checked === true &&
  window.localStorage.getItem("povaria:loop-ativo-novas-faixas") === "1");
checkLoopNovas.click();
await esperar(150);
verificar("desligar a configuração persiste no aparelho",
  checkLoopNovas.checked === false &&
  window.localStorage.getItem("povaria:loop-ativo-novas-faixas") === "0");
verificar("regressão: padrões 0 e Detectar latência presentes",
  document.querySelector("[data-ajuste-padrao-audio-valor]").value === "0" &&
  document.querySelector("[data-ajuste-padrao-video-valor]").value === "0" &&
  Boolean(document.querySelector("[data-detectar-latencia-audio]")));

// Tela de Ritmo: ícones no detalhe da faixa semeada e ciclo em ms.
window.location.hash = "#/ritmo/jongo/jongo-do-tamandare";
await esperarAte(() => document.querySelector("[data-faixa-loop]"),
  "faixa semeada no mixer");
const secao = document.querySelector("[data-player]");
const motor = secao.__motor;
const botaoRenomear = document.querySelector("[data-renomear-faixa]");
const botaoExcluir = document.querySelector("[data-excluir-faixa]");
verificar("Renomear e Excluir como ícones, com rótulo acessível e sem texto visível",
  Boolean(botaoRenomear.querySelector("svg.menu-item-icone")) &&
  Boolean(botaoExcluir.querySelector("svg.menu-item-icone")) &&
  botaoRenomear.getAttribute("aria-label") === "Renomear faixa" &&
  botaoExcluir.getAttribute("aria-label") === "Excluir faixa" &&
  botaoRenomear.textContent.trim() === "" &&
  botaoExcluir.textContent.trim() === "");
verificar("Salvar do ajuste fino continua em texto, bem claro",
  document.querySelector("[data-ajuste-salvar]")?.textContent.trim() === "Salvar");
verificar("faixa antiga (sem campo) continua com Loop marcado",
  document.querySelector("[data-faixa-loop]").checked === true);
const cicloFaixa = document.querySelector("[data-faixa-id] [data-ciclo-ms]");
verificar("ciclo em ms junto ao ajuste fino da faixa: 4000 ms a 120 BPM",
  cicloFaixa?.textContent === "(Ciclo: 4000 ms)" &&
  cicloFaixa.closest(".faixa-ajuste").textContent.includes("Ajuste fino: 0 ms (Ciclo: 4000 ms)"));

// BPM sobe: o ciclo em ms acompanha (faixa e vídeo).
document.querySelector("[data-bpm-mais]").click();
document.querySelector("[data-bpm-mais]").click();
await esperar(150);
verificar("ciclo em ms atualiza ao mudar o BPM (124 BPM -> 3871 ms)",
  document.querySelector("[data-bpm-valor]").textContent === "124" &&
  cicloFaixa.textContent === "(Ciclo: 3871 ms)");
document.querySelector("[data-bpm-menos]").click();
document.querySelector("[data-bpm-menos]").click();
await esperar(150);
verificar("ciclo em ms volta a 4000 ms ao voltar o BPM",
  cicloFaixa.textContent === "(Ciclo: 4000 ms)");

// Gravar faixa nova com a configuração desligada: nasce sem Loop.
async function gravarFaixaNova() {
  document.querySelector("[data-adicionar-faixa]").click();
  await esperar(200);
  document.querySelector("[data-gravacao-iniciar]").click();
  await esperarAte(
    () => document.querySelector("[data-gravacao-iniciar]")?.dataset.estado === "gravando",
    "gravando faixa",
  );
  registro.contexto.currentTime += 7.9;
  document.querySelector("[data-gravacao-iniciar]").click();
  await esperarAte(
    () => !document.querySelector("[data-gravacao-nome]").hidden,
    "tela de salvar a faixa",
  );
  document.querySelector("[data-gravacao-nome] button[type='submit']").click();
  await esperar(600);
}
await gravarFaixaNova();
let faixas = await lerFaixas();
verificar("faixa nova nasce com Loop desativado (configuração desligada)",
  faixas.length === 2 && faixas.at(-1).loop === false);
await esperarAte(() => document.querySelectorAll("[data-faixa-loop]").length === 2,
  "duas faixas no mixer");
const seletores = [...document.querySelectorAll("[data-faixa-loop]")];
verificar("seletores: antiga marcada, nova desmarcada",
  seletores[0].checked === true && seletores[1].checked === false);

// Liga a configuração: faixa nova nasce repetindo, sem mudar as
// existentes.
window.location.hash = "#/configuracoes";
await esperarAte(() => document.querySelector("[data-loop-ativo-novas-faixas]"),
  "configurações de novo");
document.querySelector("[data-loop-ativo-novas-faixas]").click();
await esperar(150);
verificar("configuração ligada e persistida",
  document.querySelector("[data-loop-ativo-novas-faixas]").checked === true &&
  window.localStorage.getItem("povaria:loop-ativo-novas-faixas") === "1");
window.location.hash = "#/ritmo/jongo/jongo-do-tamandare";
await esperarAte(() => document.querySelectorAll("[data-faixa-loop]").length === 2,
  "mixer de volta");
await gravarFaixaNova();
faixas = await lerFaixas();
verificar("faixa nova nasce com Loop marcado (configuração ligada)",
  faixas.length === 3 && faixas.at(-1).loop === true);
verificar("configuração não muda faixas existentes",
  faixas[0].loop === undefined && faixas[1].loop === false);
await esperarAte(() => document.querySelectorAll("[data-faixa-loop]").length === 3,
  "três faixas no mixer");
verificar("seletor da faixa nova marcada na tela",
  [...document.querySelectorAll("[data-faixa-loop]")].at(-1).checked === true);

// Regressão v0.32: contador total de ciclos e ciclo do vídeo.
const motorAtual = document.querySelector("[data-player]").__motor;
const contador = document.querySelector("[data-contador-ciclos-total]");
document.querySelector("[data-tocar]").click();
await esperarAte(() => motorAtual.tocando, "loop tocando");
registro.contexto.currentTime = motorAtual.inicio + motorAtual.ciclo + 0.1;
await esperarAte(() => contador.textContent === "Ciclos: 1",
  "contador somando");
verificar("regressão: contador total soma por ciclo",
  motorAtual.ciclosCompletos() === 1);
document.querySelector("[data-tocar]").click();
await esperar(200);
verificar("ciclo em ms também no ajuste de vídeo, com o loop carregado",
  document.querySelector("[data-video-ajuste] [data-ciclo-ms]")?.textContent === "(Ciclo: 4000 ms)" &&
  document.querySelector("[data-video-ajuste]")?.textContent.includes("Ajuste fino: 0 ms (Ciclo: 4000 ms)"));

verificar("sem erros de JS", erros.length === 0);
verificar("sem código vazado como texto",
  !document.querySelector("#conteudo").textContent.includes("loopAtivoNovasFaixas") &&
  !document.querySelector("#conteudo").textContent.includes("pintarCicloMs"));

console.log(`\n${ok} checagens OK, ${falhas.length} falhas`);
if (falhas.length) {
  console.log("Falhas:", falhas.join(" | "));
  process.exit(1);
}
