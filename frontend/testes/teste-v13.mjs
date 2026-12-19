// Teste executando o artefato final (povaria-teste.html) em jsdom,
// com WebAudio, getUserMedia e MediaRecorder simulados: v0.13 —
// paleta Terra e Ouro, cards menos arredondados, ajuste fino do
// vídeo como atraso do loop na mixagem, salvar ajuste fino no
// áudio da faixa, Exportar Áudio MP3, vídeos com pop-up ao tocar
// e menu Exportar/Compartilhar (sem Ajuste fino), regressão de
// tour/sino/notificações/loop.
// Uso: node frontend/testes/teste-v13.mjs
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

// Semeia uma faixa gravada (impulso na amostra 1000) no IndexedDB,
// como se tivesse sido gravada numa abertura anterior.
async function semearFaixa() {
  const pcm = new Int16Array(192000); // 1 ciclo de 4s a 48kHz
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
async function lerFaixaSemeada() {
  return new Promise((resolve, reject) => {
    const pedido = indexedDB.open("povaria", 1);
    pedido.onsuccess = () => {
      const tx = pedido.result.transaction("kv", "readonly");
      const get = tx.objectStore("kv").get("faixas:jongo:jongo-toque-de-referencia");
      get.onsuccess = () => resolve(get.result?.[0]);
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
    constructor() {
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
      return new BufferSimulado(1, Math.round(duracao * this.sampleRate), this.sampleRate);
    }
    createMediaStreamSource(stream) {
      const fonte = { stream, ligacoes: [], connect(d) { this.ligacoes.push(d); }, disconnect() {} };
      registro.fontesMic.push(fonte);
      return fonte;
    }
    createMediaStreamDestination() {
      const destino = {
        stream: {
          getAudioTracks: () => [{ kind: "audio", origem: "mixer+mic" }],
          getTracks: () => [{ kind: "audio", origem: "mixer+mic" }],
        },
      };
      registro.destinoGravacao = destino;
      return destino;
    }
    createScriptProcessor(tamanho) {
      const processador = {
        tamanho, onaudioprocess: null, connect() {}, disconnect() {},
        empurrar(amostras, playbackTime) {
          this.onaudioprocess?.({
            inputBuffer: { getChannelData: () => amostras },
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
    static isTypeSupported(mime) { return mime.startsWith("video/webm"); }
    constructor(stream, opcoes) {
      this.stream = stream;
      this.mimeType = opcoes?.mimeType || "video/webm";
      this.state = "inactive";
      registro.recorders.push(this);
    }
    start() { this.state = "recording"; registro.recorderIniciouEm = registro.contexto.currentTime; }
    stop() {
      this.state = "inactive";
      this.ondataavailable?.({ data: new window.Blob(["video-simulado"], { type: this.mimeType }) });
      this.onstop?.();
    }
  };
}

function criarDom(url, { tourFeito = false, erros = [] } = {}) {
  const registro = {
    fontes: [], ganhos: [], fontesMic: [], recorders: [],
    pedidosMidia: [], atrasos: [], downloads: [], blobs: new Map(),
    compartilhamentos: [],
  };
  const dom = new JSDOM(html, {
    url,
    runScripts: "dangerously",
    pretendToBeVisual: true,
    beforeParse(window) {
      window.addEventListener("error", (e) => erros.push(String(e.message)));
      window.HTMLMediaElement.prototype.play = function () { return Promise.resolve(); };
      window.HTMLMediaElement.prototype.pause = function () {};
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
        // Ajuste fino configurado em 5 ms para provar o delay do vídeo.
        window.localStorage.setItem("povaria:ajuste-fino-passo-ms", "5");
        if (tourFeito) window.localStorage.setItem("povaria:tour-boas-vindas", "feito");
      } catch { /* segue */ }
      Object.defineProperty(window.navigator, "mediaDevices", {
        configurable: true,
        value: {
          getUserMedia: async (pedido) => {
            registro.pedidosMidia.push(pedido);
            const trilhas = [];
            if (pedido.video) trilhas.push({ kind: "video", stop() { registro.cameraParada = true; } });
            if (pedido.audio) {
              trilhas.push({
                kind: "audio",
                stop() { registro.micParado = true; },
                getSettings: () => ({ latency: 0.02 }),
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

// --- Paleta Terra e Ouro + cards menos arredondados + sino ---
const css = document.querySelector("style").textContent;
const cssMinusculo = css.toLowerCase();
checar("paleta Terra e Ouro no claro",
  css.includes("--fundo: #fff6e5") && css.includes("--barra: #b34700") &&
  css.includes("--texto: #3b1d0f") && css.includes("--amarelo: #e8a020") &&
  css.includes("--oliva: #6b7c3f"));
checar("paleta Terra e Ouro no escuro (fundo marrom, barra terracota, destaque dourado)",
  css.includes('[data-tema="escuro"]') && css.includes("--fundo: #2a150a") &&
  css.includes("--destaque: #e8a020"));
checar("paleta anterior fora do CSS",
  !["#f4f1bb", "#f18805", "#25283d", "#4f000b", "#585123"]
    .some((c) => cssMinusculo.includes(c)));
checar("cards com raio bem menor (0.35rem)",
  css.includes("--raio-card: 0.35rem") &&
  /\.cartao a, \.ritmo-capa, \.player/.test(css) &&
  css.includes("border-radius: var(--raio-card)"));
const sino = document.querySelector("#botao-notificacoes");
checar("sino: um único SVG, contador 8",
  sino.querySelectorAll("svg").length === 1 && !sino.querySelector("img") &&
  document.querySelector("#selo-notificacoes")?.textContent === "8");

// --- Tour presente e pulável; Versão 0.13 ---
let tour = document.querySelector("[data-tour]");
checar("tour de boas-vindas na primeira abertura", Boolean(tour));
document.querySelector("[data-tour-pular]")?.click();
await esperar(200);
checar("pular fecha o tour", !document.querySelector("[data-tour]"));
window.location.hash = "#/versao";
await esperar(400);
checar("Versão atual 0.13-teste no topo do histórico",
  document.querySelector("[data-versao-atual]")?.textContent === "0.13-teste" &&
  document.querySelector(".lista-atualizacoes li strong")?.textContent === "v0.13-teste");

// --- Tela do ritmo: faixa semeada, salvar ajuste no áudio ---
window.location.hash = "#/ritmo/jongo";
await esperar(1000);
const linhaFaixa = document.querySelector("[data-faixa-id='faixa-teste']");
checar("faixa gravada entra no mixer", Boolean(linhaFaixa));
linhaFaixa?.querySelector("[data-info-instrumento]")?.click();
await esperar(100);
const botaoSalvarAjuste = linhaFaixa?.querySelector("[data-ajuste-salvar]");
checar("Salvar no áudio presente e desabilitado sem ajuste",
  Boolean(botaoSalvarAjuste) && botaoSalvarAjuste.disabled === true &&
  linhaFaixa.querySelector("[data-ajuste-estado]")?.textContent.includes("Sem ajuste pendente"));
linhaFaixa?.querySelector("[data-ajuste-mais]")?.click(); // +5 ms (configurado)
await esperar(300);
checar("ajuste vira prévia de 5 ms, salvar habilita",
  linhaFaixa.querySelector("[data-ajuste-valor]")?.textContent === "5 ms" &&
  botaoSalvarAjuste.disabled === false &&
  linhaFaixa.querySelector("[data-ajuste-estado]")?.textContent.includes("Prévia"));
botaoSalvarAjuste?.click();
await esperar(400);
const faixaSalva = await lerFaixaSemeada();
checar("ajuste salvo no áudio: PCM rotacionado 240 amostras e ajuste zerado",
  faixaSalva?.ajusteMs === 0 &&
  faixaSalva?.pcm?.[1240] === 20000 &&
  faixaSalva?.pcm?.[1000] === 0 &&
  linhaFaixa.querySelector("[data-ajuste-valor]")?.textContent === "0 ms" &&
  linhaFaixa.querySelector("[data-ajuste-estado]")?.textContent.includes("salvo no áudio"));

// --- Exportar Áudio MP3 ---
const secaoPlayer = document.querySelector("[data-player]");
const motor = secaoPlayer?.__motor;
checar("opção Exportar Áudio presente com ciclos",
  Boolean(document.querySelector("[data-exportar-audio]")) &&
  Boolean(document.querySelector("[data-exportar-ciclos]")));
// Enche os buffers dos stems com som para a mixagem não ser silêncio.
await motor?.carregar();
for (const canal of motor?.canais || []) {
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
const downloadMp3 = registro.downloads.find((d) => d.nome.endsWith(".mp3"));
const blobMp3 = downloadMp3 && registro.blobs.get(downloadMp3.href);
const bytesMp3 = blobMp3 ? new Uint8Array(await blobMp3.arrayBuffer()) : new Uint8Array();
checar("MP3 exportado com nome e status",
  Boolean(downloadMp3) &&
  document.querySelector("[data-exportar-status]")?.textContent.includes("MP3 exportado"));
checar("MP3 válido: tipo, tamanho e frame sync",
  blobMp3?.type === "audio/mpeg" && bytesMp3.length > 20000 &&
  bytesMp3[0] === 0xff && (bytesMp3[1] & 0xe0) === 0xe0);

// --- Gravar vídeo: delay do mixer = ajuste configurado (5 ms) ---
document.querySelector("[data-gravar-video]")?.click();
await esperar(600);
checar("delay do mixer na mixagem igual ao ajuste configurado (5 ms)",
  registro.atrasos.length >= 1 &&
  Math.abs(registro.atrasos[0].delayTime.value - 0.005) < 1e-9 &&
  registro.atrasos[0].ligacoes.includes(registro.destinoGravacao) &&
  registro.ganhos.some((g) => g.ligacoes.includes(registro.atrasos[0])));
checar("microfone liga direto no destino, sem delay",
  registro.fontesMic.some((f) => f.ligacoes.includes(registro.destinoGravacao)));
registro.contexto.currentTime = 106; // passa da contagem de 2 ciclos
await esperar(500);
checar("gravação de vídeo iniciou após a contagem",
  registro.recorders.length >= 1 && registro.recorders[0].state === "recording");
document.querySelector("[data-video-parar]")?.click();
await esperar(500);
checar("loop parou ao fim da gravação de vídeo",
  motor.tocando === false &&
  !document.querySelector("[data-video-nome-form]")?.hidden);
document.querySelector("[data-video-nome-campo]").value = "Vídeo teste";
document.querySelector("[data-video-nome-form] .botao-gravar-salvar")?.click();
await esperar(700);
const itemVideo = document.querySelector("[data-videos-ritmo] [data-video-item]");
checar("vídeo salvo aparece na lista do ritmo", Boolean(itemVideo));

// --- Menu do vídeo: sem Ajuste fino, com Exportar/Compartilhar ---
itemVideo?.querySelector("[data-video-opcoes]")?.click();
await esperar(100);
const menuVideo = itemVideo?.querySelector("[data-video-menu]");
checar("menu do vídeo sem Ajuste fino e com Exportar/Compartilhar",
  Boolean(menuVideo) && !menuVideo.hidden &&
  !menuVideo.textContent.includes("Ajuste fino") &&
  Boolean(menuVideo.querySelector("[data-video-exportar]")) &&
  Boolean(menuVideo.querySelector("[data-video-compartilhar]")) &&
  Boolean(menuVideo.querySelector("[data-video-play]")) &&
  Boolean(menuVideo.querySelector("[data-video-renomear]")) &&
  Boolean(menuVideo.querySelector("[data-video-apagar]")));

// --- Tocar no vídeo abre pop-up com Fechar ---
itemVideo?.querySelector(".video-texto")?.click();
await esperar(200);
let popup = document.querySelector("[data-video-popup]");
checar("toque no vídeo abre pop-up tocando, com botão Fechar",
  Boolean(popup) &&
  popup.querySelector("video")?.getAttribute("src")?.startsWith("blob:") &&
  popup.querySelector("[data-video-popup-nome]")?.textContent === "Vídeo teste" &&
  Boolean(popup.querySelector("[data-video-popup-fechar]")));
popup?.querySelector("[data-video-popup-fechar]")?.click();
await esperar(100);
checar("Fechar fecha o pop-up", !document.querySelector("[data-video-popup]"));

// --- Exportar vídeo baixa o arquivo ---
itemVideo?.querySelector("[data-video-opcoes]")?.click();
itemVideo?.querySelector("[data-video-exportar]")?.click();
await esperar(400);
const downloadVideo = registro.downloads.find((d) => d.nome.endsWith(".webm"));
checar("Exportar vídeo baixa arquivo .webm com aviso",
  Boolean(downloadVideo) &&
  itemVideo.querySelector("[data-video-aviso]")?.textContent.includes("exportado"));

// --- Compartilhar sem Web Share: fallback honesto (baixa + avisa) ---
const downloadsAntes = registro.downloads.length;
itemVideo?.querySelector("[data-video-opcoes]")?.click();
itemVideo?.querySelector("[data-video-compartilhar]")?.click();
await esperar(400);
checar("Compartilhar sem suporte exporta e avisa",
  registro.downloads.length === downloadsAntes + 1 &&
  itemVideo.querySelector("[data-video-aviso]")?.textContent.includes("não está disponível"));

// --- Compartilhar com Web Share de arquivo ---
Object.defineProperty(window.navigator, "canShare", {
  configurable: true, value: () => true,
});
Object.defineProperty(window.navigator, "share", {
  configurable: true,
  value: async (dados) => { registro.compartilhamentos.push(dados); },
});
itemVideo?.querySelector("[data-video-opcoes]")?.click();
itemVideo?.querySelector("[data-video-compartilhar]")?.click();
await esperar(400);
checar("Compartilhar usa Web Share com o arquivo do vídeo",
  registro.compartilhamentos.length === 1 &&
  registro.compartilhamentos[0].files?.[0]?.name?.endsWith(".webm"));

// --- Regressão: loop toca, mute só ganho, pause para ---
document.querySelector("[data-tocar]")?.click();
await esperar(700);
checar("loop tocando com fontes no mesmo instante",
  motor.tocando === true &&
  new Set(registro.fontes.slice(-4).map((f) => f.inicios[0]?.quando)).size === 1);
const paradasAntes = registro.fontes.reduce((s, f) => s + f.paradas, 0);
document.querySelector("[data-mudo]")?.click();
await esperar(100);
checar("mute não para fonte",
  registro.fontes.reduce((s, f) => s + f.paradas, 0) === paradasAntes);
document.querySelector("[data-tocar]")?.click();
await esperar(200);
checar("pause para o loop", motor.tocando === false);

// --- Notificações regressão ---
window.location.hash = "#/notificacoes";
await esperar(500);
checar("notificações listadas e contador zerado ao abrir",
  document.querySelectorAll("[data-notificacao]").length === 8 &&
  document.querySelector("#selo-notificacoes").hidden === true);

// --- file:// smoke ---
const errosFile = [];
const file = criarDom("file:///android_asset/povaria-teste.html", { tourFeito: true, erros: errosFile });
await esperar(900);
checar("file:// home renderiza, sino SVG, lamejs embutido",
  Boolean(file.document.querySelector("[data-painel-noticias]")) &&
  file.document.querySelectorAll("#botao-notificacoes svg").length === 1 &&
  typeof file.window.lamejs?.Mp3Encoder === "function");

checar("sem erros de JS", erros.length === 0 && errosFile.length === 0);
checar("sem código vazado", !document.body.textContent.includes("export function"));
console.log(`\n${ok} checagens OK, ${falhas.length} falhas`);
if (falhas.length) { console.log("FALHAS:", falhas.join("; ")); process.exit(1); }
process.exit(0);
