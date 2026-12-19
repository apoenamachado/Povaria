// Teste executando o artefato final (povaria-teste.html) em jsdom,
// com WebAudio/getUserMedia e ponte nativa simulados: v0.34 —
// botão "Ajustar áudio" logo depois do Zerar no detalhe da faixa
// adicionada: primeira faixa da variação zera o ajuste padrão e
// salva no PCM; segunda e terceira zeram e acrescentam 1 ciclo
// em ms, salvando no PCM, sem reiniciar o loop. Regressão v0.33:
// ícones Renomear/Excluir, ciclo em ms, contador de ciclos,
// Detectar latência e Salvar/Zerar do ajuste fino.
// Uso: node frontend/testes/teste-v34.mjs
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
// v0.34
// ---------------------------------------------------------------------------

async function semearTresFaixas() {
  await new Promise((resolve, reject) => {
    const pedido = indexedDB.open("povaria", 1);
    pedido.onupgradeneeded = () => pedido.result.createObjectStore("kv");
    pedido.onsuccess = () => {
      const tx = pedido.result.transaction("kv", "readwrite");
      const faixas = [1, 2, 3].map((n) => {
        const pcm = new Int16Array(384000); // 2 ciclos de 4 s, mono
        pcm[1000] = 20000; // marcador para provar a rotação
        return {
          id: `faixa-${n}`, nome: `Faixa ${n}`,
          criadaEm: `2026-12-18T0${n}:00:00.000Z`, nivel: 0.9,
          pcm, sampleRate: 48000, ciclos: 2, duracaoCiclo: 4,
          ajusteMs: -390, // ajuste padrão aplicado ao gravar
        };
      });
      tx.objectStore("kv").put(faixas, "faixas:jongo:jongo-toque-de-referencia");
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    };
    pedido.onerror = () => reject(pedido.error);
  });
}
const posicaoMarcador = (faixa) => faixa.pcm.indexOf(20000);

const erros = [];
await semearTresFaixas();
const { window, document, registro } = criarDom("https://povaria.local/", {
  erros,
  preferencias: { "povaria:tour-boas-vindas": "feito" },
});
await esperarAte(() => document.querySelector("#lista-ritmos-home"), "home");

// Versões e Ajuda da v0.34.
window.location.hash = "#/versoes";
await esperarAte(
  () => document.querySelector("[data-versao-atual]")?.textContent === "0.34-teste",
  "versões v0.34",
);
verificar("v0.34 no topo de Versões",
  document.querySelector("[data-versao-item] strong")?.textContent === "v0.34-teste");
verificar("Versões explicam a regra do Ajustar áudio",
  document.body.textContent.includes("Ajustar áudio") &&
  document.body.textContent.includes("da segunda em diante, zera e acrescenta 1 ciclo em ms"));
window.location.hash = "#/ajuda";
await esperarAte(() => document.body.textContent.includes("Ajustar áudio"), "ajuda");
verificar("Ajuda documenta a regra do Ajustar áudio",
  document.body.textContent.includes("na primeira faixa adicionada da variação, zera o ajuste fino padrão") &&
  document.body.textContent.includes("da segunda faixa em diante, zera e acrescenta 1 ciclo em ms"));

// Tela de Ritmo com as três faixas adicionadas.
window.location.hash = "#/ritmo/jongo/jongo-do-tamandare";
await esperarAte(() => document.querySelectorAll("[data-ajuste-audio]").length === 3,
  "três faixas com Ajustar áudio");
const linhas = [...document.querySelectorAll("[data-faixa-id]")];
verificar("três faixas adicionadas no mixer, na ordem em que foram adicionadas",
  linhas.map((l) => l.dataset.faixaId).join(",") === "faixa-1,faixa-2,faixa-3");
const botoesPrimeira = [...linhas[0].querySelectorAll(".faixa-ajuste-botoes button")]
  .map((b) => b.textContent.trim());
verificar("Ajustar áudio logo depois do Zerar, antes do Salvar",
  botoesPrimeira.join("|") === "−10 ms|+10 ms|Zerar|Ajustar áudio|Salvar");
verificar("ajuste padrão de -390 ms visível nas três faixas",
  linhas.every((l) => l.querySelector("[data-ajuste-valor]").textContent === "-390 ms"));
verificar("ciclo em ms junto ao ajuste fino (regressão v0.33)",
  linhas[0].querySelector("[data-ciclo-ms]").textContent === "(Ciclo: 4000 ms)");
verificar("ícones Renomear/Excluir mantidos (regressão v0.33)",
  Boolean(linhas[0].querySelector("[data-renomear-faixa] svg")) &&
  Boolean(linhas[0].querySelector("[data-excluir-faixa] svg")));

// Loop tocando: ajustar não reinicia o loop.
const motor = document.querySelector("[data-player]").__motor;
document.querySelector("[data-tocar]").click();
await esperarAte(() => motor.tocando, "loop tocando");
const inicioLoop = motor.inicio;
const fontesAntes = registro.fontes.length;

// Primeira faixa: zera o ajuste padrão e salva (PCM sem rotação).
linhas[0].querySelector("[data-ajuste-audio]").click();
await esperarAte(() => linhas[0].querySelector("[data-ajuste-valor]").textContent === "0 ms",
  "primeira faixa ajustada");
let faixas = await lerFaixas();
verificar("primeira faixa: ajuste zerado e salvo, PCM sem rotação",
  faixas[0].ajusteMs === 0 && posicaoMarcador(faixas[0]) === 1000);
verificar("primeira faixa: estado visível conta o ajuste salvo",
  linhas[0].querySelector("[data-ajuste-estado]").textContent
    .includes("ajuste padrão zerado (0 ms)"));
verificar("loop não reiniciou ao ajustar a primeira faixa",
  motor.tocando && motor.inicio === inicioLoop);

// Segunda faixa: zera + 1 ciclo (4000 ms) e salva no PCM.
linhas[1].querySelector("[data-ajuste-audio]").click();
await esperarAte(() => linhas[1].querySelector("[data-ajuste-valor]").textContent === "0 ms",
  "segunda faixa ajustada");
faixas = await lerFaixas();
verificar("segunda faixa: PCM rotacionado de 1 ciclo (4000 ms) e ajuste pendente zerado",
  faixas[1].ajusteMs === 0 && posicaoMarcador(faixas[1]) === 1000 + 192000);
verificar("segunda faixa: estado visível conta 0 + 1 ciclo",
  linhas[1].querySelector("[data-ajuste-estado]").textContent
    .includes("ajuste padrão zerado + 1 ciclo (4000 ms)"));

// Terceira faixa: mesma regra da segunda em diante.
linhas[2].querySelector("[data-ajuste-audio]").click();
await esperarAte(() => linhas[2].querySelector("[data-ajuste-valor]").textContent === "0 ms",
  "terceira faixa ajustada");
faixas = await lerFaixas();
verificar("terceira faixa: PCM rotacionado de 1 ciclo e ajuste pendente zerado",
  faixas[2].ajusteMs === 0 && posicaoMarcador(faixas[2]) === 1000 + 192000);
verificar("loop seguiu tocando, sem reiniciar, e os canais entraram na posição nova",
  motor.tocando && motor.inicio === inicioLoop &&
  registro.fontes.length > fontesAntes);
verificar("notificação padrão do ajuste aparece",
  document.body.textContent.includes("ajustada: 0 + 1 ciclo (4000 ms), salvo no áudio"));

// Persistência: sair e voltar à Tela de Ritmo mantém o salvo.
document.querySelector("[data-tocar]").click();
await esperar(200);
window.location.hash = "#/";
await esperarAte(() => document.querySelector("#lista-ritmos-home"), "home de novo");
window.location.hash = "#/ritmo/jongo/jongo-do-tamandare";
await esperarAte(() => document.querySelectorAll("[data-ajuste-audio]").length === 3,
  "mixer de volta");
faixas = await lerFaixas();
verificar("ajustes persistem ao reabrir a tela (PCM e ajuste zerado)",
  faixas.every((f) => f.ajusteMs === 0) &&
  posicaoMarcador(faixas[0]) === 1000 &&
  posicaoMarcador(faixas[1]) === 1000 + 192000 &&
  posicaoMarcador(faixas[2]) === 1000 + 192000);
verificar("ajuste visível zerado nas três ao reabrir",
  [...document.querySelectorAll("[data-faixa-id] [data-ajuste-valor]")]
    .every((el) => el.textContent === "0 ms"));

// Regressão: Salvar e Zerar do ajuste fino continuam como eram.
const linha1 = document.querySelector("[data-faixa-id='faixa-1']");
linha1.querySelector("[data-ajuste-mais]").click();
await esperarAte(() => linha1.querySelector("[data-ajuste-valor]").textContent === "10 ms",
  "prévia +10 ms");
linha1.querySelector("[data-ajuste-salvar]").click();
await esperarAte(() => linha1.querySelector("[data-ajuste-valor]").textContent === "0 ms",
  "salvar ajuste");
faixas = await lerFaixas();
verificar("regressão: Salvar grava a prévia no PCM (+10 ms) e zera o ajuste",
  faixas[0].ajusteMs === 0 && posicaoMarcador(faixas[0]) === 1000 + 480);
linha1.querySelector("[data-ajuste-mais]").click();
await esperarAte(() => linha1.querySelector("[data-ajuste-valor]").textContent === "10 ms",
  "prévia de novo");
linha1.querySelector("[data-ajuste-zerar]").click();
await esperarAte(() => linha1.querySelector("[data-ajuste-valor]").textContent === "0 ms",
  "zerar prévia");
faixas = await lerFaixas();
verificar("regressão: Zerar volta a prévia a 0 sem mexer no PCM salvo",
  faixas[0].ajusteMs === 0 && posicaoMarcador(faixas[0]) === 1000 + 480);
verificar("regressão: contador de ciclos presente",
  Boolean(document.querySelector("[data-contador-ciclos-total]")));

verificar("sem erros de JS", erros.length === 0);
verificar("sem código vazado como texto",
  !document.querySelector("#conteudo").textContent.includes("salvarAjusteNoAudio") &&
  !document.querySelector("#conteudo").textContent.includes("data-ajuste-audio"));

console.log(`\n${ok} checagens OK, ${falhas.length} falhas`);
if (falhas.length) {
  console.log("Falhas:", falhas.join(" | "));
  process.exit(1);
}
