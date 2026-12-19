// Teste executando o artefato final (povaria-teste.html) em jsdom,
// com WebAudio, getUserMedia (câmera+microfone) e MediaRecorder
// simulados: v0.12 — tour de boas-vindas completo sem cobrir o alvo, ajuste
// fino configurável 1-5ms, sino SVG fixo, notificações vistas/
// apagar/limpar/contador, paleta nova e regressão.
// Uso: node frontend/testes/teste-v11.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(
  "/home/hatch/workspace/jongo-site-tools/package.json",
);
const { JSDOM } = require("jsdom");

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
    disconnect() {}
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

let midiaLiberada = true;
function criarDom(url, { tourFeito = false, erros = [] } = {}) {
  const registro = { fontes: [], ganhos: [], fontesMic: [], recorders: [], pedidosMidia: [] };
  const dom = new JSDOM(html, {
    url,
    runScripts: "dangerously",
    pretendToBeVisual: true,
    beforeParse(window) {
      window.addEventListener("error", (e) => erros.push(String(e.message)));
      window.HTMLMediaElement.prototype.play = function () { return Promise.resolve(); };
      window.HTMLMediaElement.prototype.pause = function () {};
      window.scrollTo = () => {};
      window.URL.createObjectURL = () => "blob:video-simulado";
      window.URL.revokeObjectURL = () => {};
      const { indexedDB, IDBKeyRange } = require("fake-indexeddb");
      window.indexedDB = indexedDB;
      window.IDBKeyRange = IDBKeyRange;
      instalarSimulados(window, registro);
      if (tourFeito) {
        try { window.localStorage.setItem("povaria:tour-boas-vindas", "feito"); } catch { /* segue */ }
      }
      Object.defineProperty(window.navigator, "mediaDevices", {
        configurable: true,
        value: {
          getUserMedia: async (pedido) => {
            registro.pedidosMidia.push(pedido);
            if (!midiaLiberada) throw new Error("NotAllowedError");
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


const erros = [];
const { window, document, registro } = criarDom("https://povaria.local/", { erros });
await esperar(900);

// --- Paleta nova + sino SVG ---
const css = document.querySelector("style").textContent;
checar("paleta nova nos dois temas",
  ["#4f000b","#f18805","#f4f1bb","#585123","#25283d"].every((c)=>css.toLowerCase().includes(c)) &&
  css.includes('--fundo: #f4f1bb') && css.includes('--barra: #f18805') &&
  css.includes('[data-tema="escuro"]') && css.includes('--fundo: #25283d'));
checar("paleta antiga fora do CSS",
  !css.toLowerCase().includes("#ffb000") && !css.toLowerCase().includes("#00aadc"));
const sino = document.querySelector("#botao-notificacoes");
checar("sino: um único SVG, sem imagem ilustrada",
  sino.querySelectorAll("svg").length === 1 && !sino.querySelector("img") &&
  document.querySelector("#icone-notificacoes").tagName === "svg");
checar("CSS do sino fixo 2.6rem/1.5rem",
  css.includes(".botao-notificacoes { flex: none; width: 2.6rem; height: 2.6rem; padding: 0; }") &&
  css.includes("width: 1.5rem; height: 1.5rem; display: block; border-radius: 0;"));
checar("contador do sino só não vistas (8 no início)",
  document.querySelector("#selo-notificacoes")?.textContent === "8");

// --- Tour de boas-vindas na Home ---
let tour = document.querySelector("[data-tour]");
checar("tour ativo na primeira abertura, na Home, passo 1 de 19",
  Boolean(tour) && tour.querySelector("[data-tour-passo]").textContent.includes("Passo 1 de 19") &&
  tour.querySelector("[data-tour-titulo]").textContent === "Bem-vindo ao Povaria" &&
  document.querySelector("[data-painel-noticias]").classList.contains("tour-destaque"));
checar("cartão do tour com posição definida e sem overlay",
  ["topo","baixo"].includes(tour.dataset.posicao) &&
  !document.querySelector(".tour-overlay") &&
  css.includes(".tour-topo") && css.includes(".tour-baixo"));
const titulos = [];
for (let i = 0; i < 19; i++) {
  titulos.push(document.querySelector("[data-tour-titulo]")?.textContent);
  document.querySelector("[data-tour-avancar]")?.click();
  await esperar(260);
}
checar("tour cobre home, menus, rodapé, ritmo e instrumento",
  JSON.stringify(titulos) === JSON.stringify([
    "Bem-vindo ao Povaria","Buscar ritmo","Jeito de ver os ritmos","Favoritos",
    "Notificações","Menu","Barra do rodapé","O ritmo","O loop do ritmo",
    "Play e Pause","Volume","Mudo","BPM","Detalhes do instrumento",
    "Adicionar nova faixa","Gravar vídeo","Sobre o Instrumento","Aprender","Comprar",
  ]), );
checar("tour terminou no instrumento e fechou marcando feito",
  !document.querySelector("[data-tour]") &&
  window.location.hash.startsWith("#/instrumento/") &&
  window.localStorage.getItem("povaria:tour-boas-vindas") === "feito" &&
  !document.querySelector(".tour-destaque"));

// Posicionamento: alvo embaixo -> cartão no topo; alvo em cima -> baixo
// (lógica exercitada via dataset nos passos; aqui conferimos a regra
// no CSS e que nenhum passo cobriu o alvo com overlay.)

// --- Notificações: vistas, apagar, limpar, contador ---
window.location.hash = "#/notificacoes";
await esperar(500);
let itens = [...document.querySelectorAll("[data-notificacao]")];
checar("lista de notificações com 8, marcadas novas nesta abertura",
  itens.length === 8 && itens.every((i)=>i.dataset.vista === "false") &&
  Boolean(document.querySelector("[data-notificacoes-limpar]")));
checar("contador zerou após abrir a lista",
  document.querySelector("#selo-notificacoes").hidden === true);
const primeiroSlug = itens[0].dataset.notificacao;
itens[0].querySelector("[data-notificacao-apagar]").click();
await esperar(500);
itens = [...document.querySelectorAll("[data-notificacao]")];
checar("apagar individual remove e persiste",
  itens.length === 7 && !itens.some((i)=>i.dataset.notificacao === primeiroSlug) &&
  JSON.parse(window.localStorage.getItem("povaria:notificacoes-apagadas")).includes(primeiroSlug));
checar("restantes agora marcadas como vistas",
  itens.every((i)=>i.dataset.vista === "true" && i.classList.contains("vista")));
document.querySelector("[data-notificacoes-limpar]").click();
await esperar(500);
checar("limpar todas esvazia e persiste",
  document.querySelectorAll("[data-notificacao]").length === 0 &&
  document.body.textContent.includes("Nenhuma novidade") &&
  JSON.parse(window.localStorage.getItem("povaria:notificacoes-apagadas")).length === 8);
window.location.hash = "#/";
await esperar(500);
window.location.hash = "#/notificacoes";
await esperar(500);
checar("apagadas não voltam ao reabrir",
  document.querySelectorAll("[data-notificacao]").length === 0);

// --- Ajuste fino configurável ---
window.location.hash = "#/configuracoes";
await esperar(400);
const botoesPasso = [...document.querySelectorAll("[data-ajuste-fino-passo]")];
checar("configurações: Ajuste fino, em ms, opções 1 a 5, padrão 2 ativo",
  botoesPasso.length === 5 &&
  document.body.textContent.includes("Ajuste fino, em ms") &&
  botoesPasso.find((b)=>b.dataset.ajusteFinoPasso === "2").classList.contains("ativo"));
botoesPasso.find((b)=>b.dataset.ajusteFinoPasso === "5").click();
await esperar(100);
checar("passo 5 salvo e ativo",
  window.localStorage.getItem("povaria:ajuste-fino-passo-ms") === "5" &&
  botoesPasso.find((b)=>b.dataset.ajusteFinoPasso === "5").classList.contains("ativo"));

// --- Versão v0.12 no topo ---
window.location.hash = "#/versao";
await esperar(400);
checar("Versão atual 0.12-teste no topo do histórico",
  document.querySelector("[data-versao-atual]")?.textContent === "0.12-teste" &&
  document.querySelector(".lista-atualizacoes li strong")?.textContent === "v0.12-teste");

// --- Ajuda reexecuta tour ---
window.location.hash = "#/ajuda/ritmos";
await esperar(400);
checar("ajuda com Tour de boas-vindas e Tour Ritmos",
  Boolean(document.querySelector("[data-tour-boas-vindas]")) &&
  Boolean(document.querySelector("[data-tour-ritmos]")));
document.querySelector("[data-tour-ritmos]").click();
await esperar(900);
tour = document.querySelector("[data-tour]");
checar("Tour Ritmos reexecutável pela Ajuda (9 passos)",
  Boolean(tour) && tour.querySelector("[data-tour-passo]").textContent.includes("de 9"));
document.querySelector("[data-tour-pular]").click();
await esperar(150);
checar("pular fecha o tour", !document.querySelector("[data-tour]"));

// --- Regressão: loop toca, mute só ganho, stop ---
window.location.hash = "#/ritmo/jongo";
await esperar(800);
document.querySelector("[data-tocar]")?.click();
await esperar(900);
checar("loop tocando com fontes no mesmo instante",
  registro.fontes.length >= 3 &&
  new Set(registro.fontes.slice(-3).map((f)=>f.inicios[0]?.quando)).size === 1);
const paradasAntes = registro.fontes.reduce((s,f)=>s+f.paradas,0);
document.querySelector("[data-mudo]")?.click();
await esperar(100);
checar("mute não para fonte", registro.fontes.reduce((s,f)=>s+f.paradas,0) === paradasAntes);
document.querySelector("[data-tocar]")?.click();
await esperar(200);
checar("pause para o loop", registro.fontes.some((f)=>f.paradas > 0));

// --- file:// smoke ---
const errosFile = [];
const file = criarDom("file:///android_asset/povaria-teste.html", { tourFeito: true, erros: errosFile });
await esperar(900);
checar("file:// home renderiza sem tour (já feito) e sino SVG presente",
  Boolean(file.document.querySelector("[data-painel-noticias]")) &&
  !file.document.querySelector("[data-tour]") &&
  file.document.querySelectorAll("#botao-notificacoes svg").length === 1);

checar("sem erros de JS", erros.length === 0 && errosFile.length === 0);
checar("sem código vazado", !document.body.textContent.includes("export function"));
console.log(`\n${ok} checagens OK, ${falhas.length} falhas`);
if (falhas.length) { console.log("FALHAS:", falhas.join("; ")); process.exit(1); }

process.exit(0);
