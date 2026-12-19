// Teste executando o artefato final (povaria-teste.html) em jsdom,
// com WebAudio/getUserMedia/MediaRecorder e ponte nativa
// PovariaGravacao simulados: v0.20 — slide da página do Ritmo
// fluido (1:1 com o dedo, flick, resistência nas pontas, uma
// família de eventos por gesto), descrição removida abaixo do nome
// da variação, Configurações compactas com todas as opções e
// regressão (gravação nativa + fallback, tour, sino, Loja, avisos,
// luzes, ajustes, exportar).
// Uso: node frontend/testes/teste-v20.mjs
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

// --- Versão + sino ---
await ir("#/versao", 400);
checar("Versão 0.20-teste no topo do histórico",
  document.querySelector("[data-versao-atual]")?.textContent === "0.20-teste" &&
  document.querySelector(".lista-atualizacoes li strong")?.textContent === "v0.20-teste");
checar("design Branco e Terracota no Claro e no Escuro, paleta anterior ausente",
  html.includes("--fundo: #fbfaf7") && html.includes("--barra: #ffffff") &&
  html.includes("--borda: #e8e0d4") && html.includes("--texto: #2b211c") &&
  html.includes("--destaque: #b34700") &&
  html.includes(':root[data-tema="escuro"]') && html.includes("--fundo: #211d1a") &&
  html.includes("--destaque: #d97a4a") &&
  !/#fff6e5|#e8a020|#6b7c3f|#3b1d0f|#2a150a/i.test(html));
checar("sino SVG único com contador 8",
  document.querySelectorAll("#botao-notificacoes svg").length === 1 &&
  document.querySelector("#selo-notificacoes")?.textContent === "8");

// --- Busca por variação na Home ---
await ir("#/", 600);
const busca = document.querySelector("#busca-home");
const buscar = async (termo) => {
  busca.value = termo;
  busca.dispatchEvent(new window.Event("input", { bubbles: true }));
  await esperar(120);
  return [...document.querySelectorAll("#lista-ritmos-home [data-busca]")]
    .filter((li) => !li.hidden)
    .map((li) => li.querySelector("strong")?.textContent);
};
checar("busca 'iuna' (sem acento) acha a Capoeira Angola",
  (await buscar("iuna")).join() === "Capoeira Angola");
checar("busca 'Paulista' acha o Jongo",
  (await buscar("Paulista")).join() === "Jongo");
await buscar("");

// --- Capoeira: slide da página inteira, setas e pontos ---
await ir("#/ritmo/capoeira-angola", 900);
const pagina = document.querySelector("[data-ritmo-pagina]");
const pontos = [...document.querySelectorAll("[data-variacao-ponto]")];
checar("página da variação: nome, 4 pontos, setas, BPM 96, 5 canais",
  pagina?.dataset.variacaoAtual === "toque-angola" &&
  document.querySelector("[data-variacao-nome]")?.textContent.includes("Toque Angola") &&
  pontos.map((pt) => pt.dataset.variacaoPonto).join() ===
    "toque-angola,toque-cavalaria,toque-iuna,toque-sao-bento" &&
  pontos[0].classList.contains("ativo") &&
  document.querySelector("[data-variacao-anterior]")?.disabled === true &&
  document.querySelector("[data-variacao-proxima]")?.disabled === false &&
  document.querySelector("[data-bpm-valor]")?.textContent === "96" &&
  document.querySelectorAll("[data-stem]").length === 5 &&
  document.querySelector("[data-player]")?.dataset.variacao === "toque-angola");
checar("sem descrição abaixo do nome da variação na tela do Ritmo (v0.20)",
  !document.querySelector(".variacao-descricao") &&
  !document.querySelector("[data-ritmo-pagina]").textContent.includes("O toque da capoeira angola"));
checar("gesto fluido no CSS: touch-action pan-y, só transform no arrasto",
  html.includes("touch-action: pan-y") &&
  html.includes(".ritmo-pagina-conteudo.arrastando-pagina") &&
  !html.includes("arrastoAtual * 0.85") &&
  !/conteudo\.style\.opacity/.test(html));
checar("página inteira abaixo do nome desliza: loop e instrumentos dentro dela, sem slide antigo",
  pagina.contains(document.querySelector("[data-player]")) &&
  pagina.contains(document.querySelector(".chips-instrumentos")) &&
  document.querySelector(".ritmo-topo").compareDocumentPosition(pagina) & 4 &&
  !document.querySelector("[data-variacoes-slide]") &&
  document.querySelectorAll("[data-variacao-chip]").length === 0 &&
  document.querySelectorAll("[data-lista-variacoes]").length === 0);

const gesto = (alvo, tipo, x, y) => {
  const evento = new window.Event(tipo, { bubbles: true, cancelable: true });
  evento.clientX = x; evento.clientY = y;
  alvo.dispatchEvent(evento);
};
// Gesto sobre o slider do mixer NÃO troca de variação
{
  const slider = document.querySelector("[data-nivel]");
  gesto(slider, "pointerdown", 300, 300);
  gesto(slider, "pointermove", 180, 302);
  gesto(slider, "pointerup", 150, 302);
  await esperar(450);
}
checar("gesto sobre slider não troca de variação nem move a página",
  window.location.hash === "#/ritmo/capoeira-angola" &&
  !document.querySelector("[data-ritmo-pagina-conteudo]")?.style.transform);
// Gesto vertical (rolagem) também não troca
{
  const cabeca = document.querySelector(".variacao-cabeca");
  gesto(cabeca, "pointerdown", 200, 200);
  gesto(cabeca, "pointermove", 205, 320);
  gesto(cabeca, "pointerup", 205, 380);
  await esperar(450);
}
checar("gesto vertical não troca de variação",
  window.location.hash === "#/ritmo/capoeira-angola");
// Resistência elástica na ponta: na primeira variação, arrastar
// para a direita move só ~1/3 e volta ao soltar.
{
  const cabeca = document.querySelector(".variacao-cabeca");
  gesto(cabeca, "pointerdown", 120, 200);
  gesto(cabeca, "pointermove", 210, 204);
  await esperar(60);
  checar("resistência na ponta: 90 px de dedo viram ~31 px de página",
    /translate3d\(3[12]px/.test(
      document.querySelector("[data-ritmo-pagina-conteudo]")?.style.transform || "") &&
    document.querySelector("[data-ritmo-pagina]")?.dataset.slideArrasto === "31");
  gesto(cabeca, "pointerup", 210, 204);
  await esperar(400);
}
checar("soltar na ponta volta ao lugar, sem trocar",
  window.location.hash === "#/ritmo/capoeira-angola" &&
  !document.querySelector("[data-ritmo-pagina-conteudo]")?.style.transform);
// Arrasto curto e lento não troca (sem limiar, sem velocidade)
{
  const cabeca = document.querySelector(".variacao-cabeca");
  gesto(cabeca, "pointerdown", 320, 200);
  await esperar(160);
  gesto(cabeca, "pointermove", 305, 202);
  await esperar(160);
  gesto(cabeca, "pointermove", 290, 202);
  gesto(cabeca, "pointerup", 290, 202);
  await esperar(450);
}
checar("arrasto curto e lento volta ao lugar, sem trocar",
  window.location.hash === "#/ritmo/capoeira-angola" &&
  !document.querySelector("[data-ritmo-pagina-conteudo]")?.style.transform);
// Flick curto e rápido troca, mesmo sem passar do limiar
{
  const cabeca = document.querySelector(".variacao-cabeca");
  gesto(cabeca, "pointerdown", 320, 200);
  await esperar(15);
  gesto(cabeca, "pointermove", 305, 201);
  await esperar(15);
  gesto(cabeca, "pointermove", 290, 201);
  gesto(cabeca, "pointerup", 290, 201);
  await esperar(900);
}
checar("flick curto (30 px rápido) troca para a Cavalaria",
  window.location.hash === "#/ritmo/capoeira-angola/toque-cavalaria" &&
  document.querySelector("[data-variacao-nome]")?.textContent.includes("Toque Cavalaria"));
// Arrastar a página para a esquerda: 1:1 com o dedo e troca p/ Iúna.
// Toque simultâneo (outra família) não interfere no gesto.
{
  const cabeca = document.querySelector(".variacao-cabeca");
  gesto(cabeca, "pointerdown", 320, 200);
  gesto(cabeca, "pointermove", 230, 206);
  await esperar(60);
  const conteudoEl = document.querySelector("[data-ritmo-pagina-conteudo]");
  checar("arrasto 1:1 com o dedo: 90 px de dedo, 90 px de página",
    /translate3d\(-90px/.test(conteudoEl?.style.transform || "") &&
    document.querySelector("[data-ritmo-pagina]")?.dataset.slideArrasto === "-90");
  const toque = new window.Event("touchmove", { bubbles: true, cancelable: true });
  toque.touches = [{ clientX: 100, clientY: 206 }];
  cabeca.dispatchEvent(toque);
  await esperar(60);
  checar("toque simultâneo não interfere (uma família por gesto)",
    /translate3d\(-90px/.test(conteudoEl?.style.transform || ""));
  gesto(cabeca, "pointerup", 180, 206);
  await esperar(900);
}
checar("deslizar a página troca para a Iúna, entrando da direita",
  window.location.hash === "#/ritmo/capoeira-angola/toque-iuna" &&
  document.querySelector("[data-ritmo-pagina-conteudo]")?.dataset.slideEntrada === "proxima" &&
  document.querySelector("[data-variacao-nome]")?.textContent.includes("Toque Iúna") &&
  document.querySelector("[data-bpm-valor]")?.textContent === "84" &&
  document.querySelectorAll("[data-stem]").length === 3 &&
  document.querySelector("[data-variacao-ponto='toque-iuna']")?.classList.contains("ativo") &&
  document.querySelector("[data-player]")?.dataset.loop === "capoeira-iuna");
// Seta lateral direita avança para o São Bento
document.querySelector("[data-variacao-proxima]")?.click();
await esperar(900);
checar("seta lateral troca p/ São Bento: rota, BPM 108, 4 canais, ponto ativo",
  window.location.hash === "#/ritmo/capoeira-angola/toque-sao-bento" &&
  document.querySelector("[data-bpm-valor]")?.textContent === "108" &&
  document.querySelectorAll("[data-stem]").length === 4 &&
  document.querySelector("[data-variacao-ponto='toque-sao-bento']")?.classList.contains("ativo") &&
  document.querySelector("[data-variacao-nome]")?.textContent.includes("Exemplo"));

// Loop da variação toca alinhado e luzes funcionam
document.querySelector("[data-tocar]")?.click();
await esperar(700);
const motor = document.querySelector("[data-player]")?.__motor;
checar("loop do São Bento toca com fontes no mesmo instante e luzes presentes",
  motor?.tocando === true &&
  registro.fontes.filter((f) => f.inicios.length).length >= 3 &&
  document.querySelectorAll("[data-luz-ciclo]").length === 4);
document.querySelector("[data-tocar]")?.click();
await esperar(250);
checar("pausa para o loop da variação", motor.tocando === false);

// --- Jongo: padrão Tamandaré, faixa antiga preservada ---
await ir("#/ritmo/jongo", 1000);
checar("jongo abre na variação padrão Tamandaré (BPM 120, MP3 reais)",
  document.querySelector("[data-player]")?.dataset.variacao === "jongo-do-tamandare" &&
  document.querySelector("[data-bpm-valor]")?.textContent === "120" &&
  [...document.querySelectorAll("[data-variacao-ponto]")].length === 3);
checar("faixa antiga continua na variação padrão",
  document.body.textContent.includes("Minha faixa teste"));
checar("vídeo antigo aparece com 'variação padrão'",
  document.body.textContent.includes("Vídeo antigo") &&
  document.body.textContent.includes("variação padrão"));

// --- Gravação nativa: cancelar solta a ponte e para o loop ---
document.querySelector("[data-adicionar-faixa]")?.click();
await esperar(800);
checar("ponte nativa iniciou a captura (48 kHz, estéreo, modo conectado)",
  registro.ponte.iniciar.length >= 1 &&
  registro.ponte.iniciar.at(-1).taxa === 48000 &&
  registro.ponte.iniciar.at(-1).canais === 2 &&
  registro.ponte.iniciar.at(-1).modo === "conectado");
document.querySelector("[data-gravacao-cancelar]")?.click();
await esperar(300);
checar("cancelar chama cancelar() da ponte nativa",
  registro.ponte.cancelar >= 1);

// --- Gravar faixa na variação Paulista: associada a ela ---
await ir("#/ritmo/jongo/jongo-paulista", 900);
checar("Paulista: 2 canais, BPM 104",
  document.querySelectorAll("[data-stem]").length === 2 &&
  document.querySelector("[data-bpm-valor]")?.textContent === "104" &&
  !document.body.textContent.includes("Minha faixa teste"));
document.querySelector("[data-tocar]")?.click();
await esperar(600);
const motorP = document.querySelector("[data-player]")?.__motor;
registro.contexto.currentTime = motorP.inicio + 1;
document.querySelector("[data-adicionar-faixa]")?.click();
await esperar(700);
checar("captura da faixa pela ponte nativa, sem getUserMedia de áudio",
  registro.ponte.iniciar.length >= 2 &&
  !registro.pedidosMidia.some((p) => p.audio && !p.video));
registro.contexto.currentTime = motorP.inicio + 8;
await esperar(200);
document.querySelector("[data-gravacao-parar]")?.click();
await esperar(400);
const campoNome = document.querySelector("[data-gravacao-nome-campo]");
if (campoNome) campoNome.value = "Faixa do Paulista";
document.querySelector("[data-gravacao-nome]")?.dispatchEvent(
  new window.Event("submit", { bubbles: true, cancelable: true }));
await esperar(600);
checar("parar recolheu o PCM da ponte nativa", registro.ponte.parar >= 1);
checar("faixa nova salva e visível na variação Paulista",
  document.body.textContent.includes("Faixa do Paulista") &&
  [...document.querySelectorAll("[data-aviso-central]")]
    .some((a) => a.textContent.includes("salva")));
const faixasPaulista = await new Promise((resolve) => {
  const pedido = indexedDB.open("povaria", 1);
  pedido.onsuccess = () => {
    const get = pedido.result.transaction("kv", "readonly")
      .objectStore("kv").get("faixas:jongo:jongo-paulista-loop");
    get.onsuccess = () => resolve(get.result || []);
    get.onerror = () => resolve([]);
  };
  pedido.onerror = () => resolve([]);
});
let picoFaixa = 0;
for (const v of faixasPaulista[0]?.pcm || []) picoFaixa = Math.max(picoFaixa, Math.abs(v) / 32767);
checar("normalização conservadora: pico 0,3 sobe no máx. ~6 dB (não ~12)",
  faixasPaulista.length === 1 && picoFaixa > 0.5 && picoFaixa <= 0.65);
await ir("#/ritmo/jongo", 900);
checar("faixa do Paulista NÃO aparece no Tamandaré; a antiga continua",
  ![...document.querySelectorAll("[data-mixer]")].some(
    (m) => m.textContent.includes("Faixa do Paulista")) &&
  document.body.textContent.includes("Minha faixa teste"));

// --- Exportar MP3 nomeado com a variação ---
await ir("#/ritmo/capoeira-angola/toque-iuna", 800);
document.querySelector("[data-exportar-audio]")?.click();
await esperar(1500);
checar("MP3 exportado com nome da variação",
  registro.downloads.some((d) => d.nome.includes("iuna") && d.nome.endsWith(".mp3")) ||
  [...document.querySelectorAll("[data-aviso-central]")]
    .some((a) => a.textContent.includes("MP3 exportado")));

// --- Instrumento: Onde aparece ---
await ir("#/instrumento/berimbau", 600);
const linhasBerimbau = [...document.querySelectorAll("[data-onde-aparece-linha]")];
checar("berimbau aparece nos 4 toques da capoeira, com links p/ variação",
  linhasBerimbau.length === 4 &&
  linhasBerimbau.map((a) => a.getAttribute("href")).join() ===
    "#/ritmo/capoeira-angola/toque-angola,#/ritmo/capoeira-angola/toque-cavalaria,#/ritmo/capoeira-angola/toque-iuna,#/ritmo/capoeira-angola/toque-sao-bento" &&
  document.querySelector("[data-onde-aparece]").textContent.includes("Capoeira Angola"));
await ir("#/instrumento/pandeiro", 600);
const linhasPandeiro = [...document.querySelectorAll("[data-onde-aparece-linha]")];
checar("pandeiro aparece em capoeira (4), samba de roda e coco",
  linhasPandeiro.length === 6 &&
  document.querySelector("[data-onde-aparece]").textContent.includes("Samba de Roda") &&
  document.querySelector("[data-onde-aparece]").textContent.includes("Coco"));
await ir(linhasPandeiro.find((a) => a.dataset.ondeApareceLinha === "coco/coco-referencia").getAttribute("href"), 800);
checar("tocar em Onde aparece leva ao loop da variação",
  window.location.hash === "#/ritmo/coco/coco-referencia" &&
  Boolean(document.querySelector("[data-player]")));

// --- Detalhes do ritmo lista variações; notícia p/ variação ---
await ir("#/ritmo-detalhes/jongo", 600);
const cardsDetalhe = [...document.querySelectorAll("[data-variacao-card]")];
checar("detalhe do jongo: 3 cards de variação fechados, sem navegar direto",
  cardsDetalhe.length === 3 &&
  cardsDetalhe.every((c) => !c.open) &&
  document.querySelectorAll("[data-variacao-linha]").length === 0);
cardsDetalhe[1].querySelector("summary")?.click();
await esperar(150);
checar("texto completo da variação continua no detalhe do ritmo",
  cardsDetalhe[0].textContent.includes("tambores reais gravados"));
checar("tocar abre o card com texto completo e botão Acessar o loop",
  cardsDetalhe[1].open === true &&
  cardsDetalhe[1].textContent.includes("áudio de teste") &&
  cardsDetalhe[1].querySelector("[data-variacao-acessar]")?.getAttribute("href") ===
    "#/ritmo/jongo/jongo-carioca" &&
  window.location.hash === "#/ritmo-detalhes/jongo");
await ir("#/ajuda/ritmos", 400);
checar("Ajuda explica as variações",
  document.body.textContent.includes("Variações do ritmo"));

// --- Vídeo novo associado à variação (fluxo curto simulado) ---
await ir("#/ritmo/capoeira-angola/toque-cavalaria", 900);
document.querySelector("[data-gravar-video]")?.click();
await esperar(1200);
registro.contexto.currentTime += 10; // contagem de 2 ciclos no relógio simulado
await esperar(800);
const pararVideo = document.querySelector("[data-video-parar]");
checar("gravação de vídeo inicia na variação Cavalaria", Boolean(pararVideo && !pararVideo.hidden));
registro.contexto.currentTime += 3;
pararVideo?.click();
await esperar(1500);
const formVideo = document.querySelector("[data-video-nome-form]");
checar("etapa de ajuste abre com nome sugerido da variação",
  document.querySelector("[data-video-nome-campo]")?.value.includes("Toque Cavalaria"));
formVideo?.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
await esperar(4000);
checar("vídeo salvo aparece na lista com a variação",
  document.body.textContent.includes("Toque Cavalaria") &&
  [...document.querySelectorAll(".video-item .meta")]
    .some((m) => m.textContent.includes("Toque Cavalaria")));

// --- Loja: aba, cards com foto/valor, filtro e busca ---
checar("rodapé com 5 abas, incluindo Loja só com ícone",
  document.querySelectorAll("[data-aba]").length === 5 &&
  Boolean(document.querySelector("[data-aba='loja'] svg")) &&
  document.querySelector("[data-aba='loja']").textContent.trim() === "");
await ir("#/loja", 700);
const cardsLoja = [...document.querySelectorAll("[data-loja-card]")];
checar("Loja reúne comprar+aprender de todos os instrumentos em cards",
  cardsLoja.length >= 40 &&
  cardsLoja.some((c) => c.dataset.lojaTipo === "comprar") &&
  cardsLoja.some((c) => c.dataset.lojaTipo === "aprender") &&
  document.querySelector("[data-aba='loja']").classList.contains("ativa"));
checar("produto em card com foto, valor e selo Exemplo",
  cardsLoja.some((c) =>
    c.dataset.lojaTipo === "comprar" &&
    c.querySelector(".produto-foto img")?.src.startsWith("data:image") &&
    c.querySelector(".produto-valor")?.textContent.includes("R$ 000") &&
    c.textContent.includes("Exemplo")));
document.querySelector("[data-loja-filtro='aprender']")?.click();
await esperar(150);
checar("filtro Aprender mostra só onde aprender",
  [...document.querySelectorAll("[data-loja-card]")]
    .filter((c) => !c.closest("li").hidden)
    .every((c) => c.dataset.lojaTipo === "aprender"));
document.querySelector("[data-loja-filtro='todos']")?.click();
const campoLoja = document.querySelector("[data-loja-campo-busca]");
campoLoja.value = "berimbau";
campoLoja.dispatchEvent(new window.Event("input", { bubbles: true }));
await esperar(150);
const visiveisLoja = [...document.querySelectorAll("[data-loja-card]")]
  .filter((c) => !c.closest("li").hidden);
checar("busca da Loja por berimbau filtra os cards",
  visiveisLoja.length >= 2 &&
  visiveisLoja.every((c) => c.dataset.lojaBusca.includes("berimbau")));
const hrefProduto = visiveisLoja.find((c) => c.dataset.lojaTipo === "comprar").getAttribute("href");
checar("card da Loja aponta para o detalhe do produto", hrefProduto.startsWith("#/produto/"));
await ir(hrefProduto, 600);
checar("detalhe do produto: galeria com foto, valor, dados e ações",
  Boolean(document.querySelector("[data-produto-detalhe]")) &&
  document.querySelector("[data-produto-galeria] img")?.src.startsWith("data:image") &&
  document.querySelector("[data-produto-valor]")?.textContent.includes("R$ 000") &&
  document.querySelector(".produto-dados")?.textContent.includes("Berimbau") &&
  document.querySelector(".produto-dados")?.textContent.includes("Exemplo") &&
  [...document.querySelectorAll(".produto-acoes a")].some((a) => a.textContent.includes("Ver loja")) &&
  [...document.querySelectorAll(".produto-acoes a")].some((a) => a.getAttribute("href") === "#/instrumento/berimbau") &&
  document.querySelector("[data-aba='loja']").classList.contains("ativa"));
await ir([...document.querySelectorAll(".produto-acoes a")]
  .find((a) => a.textContent.includes("Ver loja")).getAttribute("href"), 600);
checar("Ver loja abre a mini loja; card dela volta ao detalhe do produto",
  Boolean(document.querySelector("[data-produto-card] .produto-valor")) &&
  document.querySelector("[data-produto-card]")?.getAttribute("href")?.startsWith("#/produto/"));
await ir("#/loja", 600);
const cardAprender = [...document.querySelectorAll("[data-loja-card]")]
  .find((c) => c.dataset.lojaTipo === "aprender");
await ir(cardAprender.getAttribute("href"), 600);
checar("detalhe do serviço (Aprender): fotos, dados e Ver perfil",
  Boolean(document.querySelector("[data-produto-detalhe]")) &&
  document.body.textContent.includes("Serviço · Aprender") &&
  Boolean(document.querySelector("[data-produto-galeria] img")) &&
  [...document.querySelectorAll(".produto-acoes a")].some((a) => a.textContent.includes("Ver perfil")));

// --- Regressão rápida: tour, favoritos, configurações ---
await ir("#/", 600);
checar("favorito e notícias seguem na Home, favorito 50% menor no CSS",
  Boolean(document.querySelector("[data-favoritar]")) &&
  Boolean(document.querySelector("[data-painel-noticias]")) &&
  html.includes("width: 1.2rem; height: 1.2rem") &&
  html.includes(".cartoes-lista .botao-favorito { width: 1rem; height: 1rem"));
await ir("#/configuracoes", 500);
checar("Configurações compactas: CSS enxuto só nesta tela",
  html.includes("#tela-configuracoes .painel-offline") &&
  html.includes("padding: 0.6rem 0.75rem; margin-bottom: 0.5rem") &&
  html.includes("#tela-configuracoes .visualizacao-config button") &&
  html.includes("#tela-configuracoes .microfone-opcoes button"));
checar("Configurações: nenhuma opção a menos (tema, visualização, limite, ajustes, microfone, offline)",
  document.querySelectorAll("[data-tema-opcao]").length === 2 &&
  document.querySelectorAll("[data-visualizacao-padrao]").length === 3 &&
  document.querySelectorAll("[data-video-limite]").length === 5 &&
  document.querySelectorAll("[data-ajuste-fino-audio]").length === 3 &&
  document.querySelector("[data-ajuste-padrao-audio-valor]")?.value === "-390" &&
  Boolean(document.querySelector("[data-ajuste-padrao-audio-aplicar]")) &&
  document.querySelectorAll("[data-ajuste-fino-video]").length === 3 &&
  document.querySelector("[data-ajuste-padrao-video-valor]")?.value === "260" &&
  Boolean(document.querySelector("[data-ajuste-padrao-video-aplicar]")) &&
  document.querySelectorAll("[data-microfone-modo]").length === 2 &&
  Boolean(document.querySelector("[data-microfone-detectar]")) &&
  Boolean(document.querySelector("#botao-offline")) &&
  document.body.textContent.includes("Microfone padrão"));

// --- Fallback: ponte nativa falha -> grava pelo WebAudio ---
{
  const erros2 = [];
  const reserva = criarDom("file:///povaria-teste.html", {
    tourFeito: true, erros: erros2, ponte: "falha",
  });
  await esperar(900);
  reserva.window.location.hash = "#/ritmo/jongo";
  await esperar(1000);
  reserva.document.querySelector("[data-adicionar-faixa]")?.click();
  await esperar(1000);
  checar("ponte falhando cai para getUserMedia/WebAudio e grava",
    reserva.registro.ponte.iniciar.length >= 1 &&
    reserva.registro.pedidosMidia.some((p) => p.audio) &&
    reserva.registro.workletNos.length >= 1 &&
    !reserva.document.querySelector("[data-gravacao-parar]")?.hidden);
  reserva.document.querySelector("[data-gravacao-cancelar]")?.click();
  await esperar(300);
  checar("fallback sem erros de JS", erros2.length === 0);
  reserva.dom.window.close();
}

checar("sem erros de JS", erros.length === 0);
checar("sem código vazado como texto",
  !document.querySelector("#conteudo").textContent.includes("function renderRitmo") &&
  (html.match(/<\/scr/g) || []).length === 3);

console.log(`\n${ok} checagens OK, ${falhas.length} falhas`);
if (falhas.length) { console.log("FALHAS:", falhas.join(" | ")); process.exit(1); }

process.exit(0);
