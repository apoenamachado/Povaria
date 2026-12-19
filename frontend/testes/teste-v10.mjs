// Teste executando o artefato final (povaria-teste.html) em jsdom,
// com WebAudio, getUserMedia (câmera+microfone) e MediaRecorder
// simulados: gravação de vídeo após contagem de 2 ciclos, mix do
// mixer + microfone, limite das Configurações, aba Meus Vídeos com
// Play/Apagar/Renomear, e regressão do motor/faixa/tema.
// Uso: node frontend/testes/teste-v10.mjs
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
    createScriptProcessor() {
      const processador = {
        onaudioprocess: null, connect() {}, disconnect() {},
        empurrar(amostras) {
          this.onaudioprocess?.({ inputBuffer: { getChannelData: () => amostras } });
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

const erros = [];
const registro = { fontes: [], ganhos: [], fontesMic: [], recorders: [] };
let midiaLiberada = true;
const pedidosMidia = [];
const dom = new JSDOM(html, {
  url: "https://povaria.local/",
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
    Object.defineProperty(window.navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: async (pedido) => {
          pedidosMidia.push(pedido);
          if (!midiaLiberada) throw new Error("NotAllowedError");
          const trilhas = [];
          if (pedido.video) trilhas.push({ kind: "video", stop() { registro.cameraParada = true; } });
          if (pedido.audio) trilhas.push({ kind: "audio", stop() { registro.micParado = true; } });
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
const { window } = dom;
const { document } = window;
await esperar(600);

// --- Abas: Home, Ritmos, Meus Vídeos, Instrumentos ---
const abas = [...document.querySelectorAll("[data-aba]")].map((a) => a.dataset.aba);
checar("ordem das abas com Meus Vídeos antes de Instrumentos",
  JSON.stringify(abas) === JSON.stringify(["home", "ritmos", "meus-videos", "instrumentos"]));
checar("aba Meus Vídeos com ícone e rótulo",
  document.querySelector('[data-aba="meus-videos"]')?.textContent.includes("Meus Vídeos") &&
  Boolean(document.querySelector('[data-aba="meus-videos"] svg')));

// --- Carrossel de notícias com links ---
const slides = [...document.querySelectorAll("[data-noticia]")];
checar("carrossel com 8 notícias ativas (inativa fora)",
  slides.length === 8 &&
  !slides.some((slide) => slide.textContent.includes("Notícia inativa")));
checar("novas notícias de exemplo com selo",
  document.body.textContent.includes("Você conhece o Jongo?") &&
  document.body.textContent.includes("Saiba mais sobre o App Povaria") &&
  slides.every((slide) => slide.textContent.includes("Exemplo")));
const linkJongo = document.querySelector('[data-noticia="voce-conhece-o-jongo"] [data-noticia-link="interno"]');
checar("Você conhece o Jongo? linka para o detalhe do Jongo",
  linkJongo?.getAttribute("href") === "#/ritmo-detalhes/jongo");
const linkSobre = document.querySelector('[data-noticia="saiba-mais-povaria"] [data-noticia-link="interno"]');
checar("Saiba mais sobre o App Povaria linka para o Sobre",
  linkSobre?.getAttribute("href") === "#/sobre");
const linkExterno = document.querySelector('[data-noticia="site-jongo-do-cerrado"] [data-noticia-link="externo"]');
checar("link externo para o site do Jongo do Cerrado",
  linkExterno?.getAttribute("href") === "https://povaria.github.io/jongodocerrado/" &&
  linkExterno.getAttribute("target") === "_blank");
checar("notícia sem link continua só leitura",
  !document.querySelector('[data-noticia="aviso-exemplo"] [data-noticia-link]'));
checar("contador do sino com 8 ativas",
  document.querySelector("#selo-notificacoes")?.textContent === "8");
linkJongo.click();
await esperar(500);
checar("toque no cartão segue o link interno",
  window.location.hash === "#/ritmo-detalhes/jongo" &&
  document.body.textContent.includes("Sobre o ritmo"));
window.location.hash = "#/";
await esperar(500);

// --- Estado vazio ---
window.location.hash = "#/meus-videos";
await esperar(400);
checar("estado vazio elegante", document.body.textContent.includes("Nenhum vídeo gravado ainda"));
checar("aba Meus Vídeos ativa",
  document.querySelector('[data-aba="meus-videos"]').classList.contains("ativa"));

// --- Configurações: limite padrão 2 min, troca persiste ---
window.location.hash = "#/configuracoes";
await esperar(300);
checar("opção Tempo limite para vídeo nas Configurações",
  document.body.textContent.includes("Tempo limite para vídeo"));
checar("limite padrão 2 min marcado",
  document.querySelector('[data-video-limite="120"]').classList.contains("ativo"));
document.querySelector('[data-video-limite="30"]').click();
checar("limite 30s salvo e marcado",
  window.localStorage.getItem("povaria:video-limite-segundos") === "30" &&
  document.querySelector('[data-video-limite="30"]').classList.contains("ativo"));

// --- Tela do loop: botão e contagem de 2 ciclos ---
window.location.hash = "#/ritmo/jongo";
await esperar(500);
const player = document.querySelector("[data-player]");
checar("botão Gravar vídeo na tela do loop",
  player.querySelector("[data-gravar-video]")?.textContent.includes("Gravar vídeo"));
checar("botão Adicionar nova faixa continua",
  player.querySelector("[data-adicionar-faixa]")?.textContent.includes("Adicionar nova faixa"));

player.querySelector("[data-tocar]").click();
await esperar(300);
const motor = player.__motor;
const ctx = registro.contexto;
checar("loop tocando, ciclo 4s, BPM 120",
  motor.tocando && motor.ciclo === 4 &&
  player.querySelector("[data-bpm-valor]").textContent === "120");
const fontes = motor.canais.map((c) => c.fonte);
checar("stems no mesmo instante, loop sem gap",
  fontes.every((f) => f.inicios[0].quando === fontes[0].inicios[0].quando && f.loopEnd === 4));

// Mute continua só ganho
player.querySelector("[data-mudo]").click();
checar("mute só ganho, fonte intacta",
  motor.canais[0].ganho.gain.value === 0 && fontes.every((f) => f.paradas === 0));
player.querySelector("[data-mudo]").click();

// Posição 1s dentro do ciclo; próximo ciclo em +3s; grava após 2 ciclos.
ctx.currentTime = motor.inicio + 1;
player.querySelector("[data-gravar-video]").click();
await esperar(400);
checar("pediu câmera e microfone",
  pedidosMidia.some((p) => p.video && p.audio));
const painel = player.querySelector("[data-video-painel]");
checar("painel de vídeo abre com aviso de fone",
  !painel.hidden && painel.textContent.includes("fone de ouvido"));
checar("prévia da câmera visível", !player.querySelector("[data-video-previa]").hidden);
checar("contagem de 2 ciclos exibida",
  player.querySelector("[data-video-status]").textContent.includes("2 ciclos"));
checar("recorder ainda não começou na contagem",
  registro.recorders.length === 1 && registro.recorders[0].state === "inactive");
const recorder = registro.recorders[0];
checar("stream do recorder tem vídeo da câmera e áudio do mix",
  recorder.stream.getVideoTracks().length === 1 &&
  recorder.stream.getAudioTracks().length === 1 &&
  recorder.stream.getAudioTracks()[0].origem === "mixer+mic");
checar("saída do mixer ligada ao destino de gravação",
  motor.mestre.ligacoes.includes(registro.destinoGravacao));
checar("microfone misturado no mesmo destino",
  registro.fontesMic.some((f) => f.ligacoes.includes(registro.destinoGravacao)));
checar("canais passam pela saída mestre do mixer",
  motor.canais.every((c) => c.ganho.ligacoes.includes(motor.mestre)));

// Avança 1 ciclo: ainda contando (1 ciclo), sem gravar
ctx.currentTime = motor.inicio + 4 + 0.5;
await esperar(300);
checar("após 1 ciclo ainda em contagem",
  player.querySelector("[data-video-status]").textContent.includes("1 ciclo") &&
  recorder.state === "inactive");

// Completa 2 ciclos a partir do próximo início: gravação começa
ctx.currentTime = motor.inicio + 4 + 8 + 0.1;
await esperar(300);
checar("gravação começa após 2 ciclos", recorder.state === "recording");
checar("status mostra tempo e limite de 30s",
  player.querySelector("[data-video-status]").textContent.includes("de 0:30"));

// Limite de 30s encerra sozinho
ctx.currentTime += 31;
await esperar(400);
checar("limite encerra a gravação", recorder.state === "inactive");
checar("câmera e microfone parados", registro.cameraParada && registro.micParado);
checar("formulário de nome abre",
  !player.querySelector("[data-video-nome-form]").hidden);
checar("nome sugerido com o ritmo",
  player.querySelector("[data-video-nome-campo]").value.includes("Jongo"));

player.querySelector("[data-video-nome-campo]").value = "Meu jongo em vídeo";
player.querySelector("[data-video-nome-form]").dispatchEvent(
  new window.Event("submit", { bubbles: true, cancelable: true }),
);
await esperar(400);
checar("confirma salvamento em Meus Vídeos",
  player.querySelector("[data-video-status]").textContent.includes("salvo em Meus Vídeos"));

// --- Aba Meus Vídeos: lista, play, renomear, apagar ---
window.location.hash = "#/meus-videos";
await esperar(500);
const item = document.querySelector("[data-video-item]");
checar("vídeo listado com nome, ritmo e duração",
  Boolean(item) && item.textContent.includes("Meu jongo em vídeo") &&
  item.textContent.includes("Jongo") && item.textContent.includes("0:31"));
checar("miniatura presente", Boolean(item.querySelector(".video-miniatura")));
checar("opções Play, Renomear e Apagar",
  item.querySelector("[data-video-play]")?.textContent.includes("Play") &&
  item.querySelector("[data-video-renomear]")?.textContent.includes("Renomear") &&
  item.querySelector("[data-video-apagar]")?.textContent.includes("Apagar"));

item.querySelector("[data-video-play]").click();
await esperar(200);
const videoEl = item.querySelector("[data-video-palco] video");
checar("Play toca embutido com controles",
  Boolean(videoEl) && videoEl.hasAttribute("controls") &&
  videoEl.getAttribute("src") === "blob:video-simulado");

item.querySelector("[data-video-renomear]").click();
item.querySelector("[data-video-nome-campo]").value = "Jongo renomeado";
item.querySelector("[data-video-renomear-form]").dispatchEvent(
  new window.Event("submit", { bubbles: true, cancelable: true }),
);
await esperar(500);
checar("renomear atualiza a lista",
  document.querySelector("[data-video-item]")?.textContent.includes("Jongo renomeado"));

// Persistência ao sair e voltar
window.location.hash = "#/";
await esperar(300);
window.location.hash = "#/meus-videos";
await esperar(500);
checar("vídeo persiste no aparelho",
  document.querySelector("[data-video-item]")?.textContent.includes("Jongo renomeado"));

const item2 = document.querySelector("[data-video-item]");
item2.querySelector("[data-video-apagar]").click();
checar("apagar pede confirmação", !item2.querySelector("[data-video-confirmar]").hidden);
item2.querySelector("[data-video-apagar-confirmar]").click();
await esperar(500);
checar("apagar remove e volta ao estado vazio",
  !document.querySelector("[data-video-item]") &&
  document.body.textContent.includes("Nenhum vídeo gravado ainda"));

// --- Permissão negada: mensagem clara ---
midiaLiberada = false;
window.location.hash = "#/ritmo/jongo";
await esperar(500);
const player2 = document.querySelector("[data-player]");
player2.querySelector("[data-gravar-video]").click();
await esperar(400);
checar("sem permissão mostra mensagem clara",
  player2.querySelector("[data-video-status]").textContent.includes("Permissão de câmera ou microfone negada"));
player2.querySelector("[data-video-cancelar]").click();
checar("cancelar fecha o painel", player2.querySelector("[data-video-painel]").hidden);

// --- Sobre: tópico Versão com últimas atualizações ---
window.location.hash = "#/sobre";
await esperar(400);
const cartaoVersao = document.querySelector("[data-sobre-versao]");
checar("Sobre tem tópico Versão", Boolean(cartaoVersao) &&
  cartaoVersao.querySelector("h3")?.textContent === "Versão");
checar("versão atual 0.10-teste exibida",
  cartaoVersao.querySelector("[data-versao-atual]")?.textContent === "0.10-teste");
const textoVersao = cartaoVersao.textContent;
checar("lista cobre v0.10 a v0.4",
  ["v0.10-teste", "v0.9-teste", "v0.8-teste", "v0.7-teste", "v0.6-teste", "v0.5-teste", "v0.4-teste"]
    .every((v) => textoVersao.includes(v)));
checar("itens principais das atualizações",
  textoVersao.includes("Gravar vídeo") && textoVersao.includes("Meus Vídeos") &&
  textoVersao.includes("Tempo limite para vídeo") &&
  textoVersao.includes("fechamento do app ao abrir") &&
  textoVersao.includes("Loop sincronizado") &&
  textoVersao.includes("Amarelo e Azul-Céu") &&
  textoVersao.includes("Painel de notícias") &&
  textoVersao.includes("Favoritos e busca"));
checar("mais recente primeiro",
  textoVersao.indexOf("v0.10-teste") < textoVersao.indexOf("v0.4-teste"));

// Regressão tema
const css = document.querySelector("style").textContent;
checar("tema Amarelo e Azul-Céu", css.includes("--barra: #ffb000") && css.includes("--azul: #00aadc"));
checar("sem código vazado", !document.querySelector("#conteudo").textContent.includes("function renderHome"));
checar("zero erros de JS", erros.length === 0);
if (erros.length) console.log("erros:", erros);

// Smoke em file://
const registroFile = { fontes: [], ganhos: [], fontesMic: [], recorders: [] };
const domFile = new JSDOM(html, {
  url: "file:///android_asset/povaria-teste.html",
  runScripts: "dangerously",
  pretendToBeVisual: true,
  beforeParse(window) {
    window.HTMLMediaElement.prototype.play = function () { return Promise.resolve(); };
    window.HTMLMediaElement.prototype.pause = function () {};
    window.scrollTo = () => {};
    window.URL.createObjectURL = () => "blob:x";
    window.URL.revokeObjectURL = () => {};
    const { indexedDB, IDBKeyRange } = require("fake-indexeddb");
    window.indexedDB = indexedDB;
    window.IDBKeyRange = IDBKeyRange;
    instalarSimulados(window, registroFile);
  },
});
await esperar(700);
domFile.window.location.hash = "#/ritmo/jongo";
await esperar(500);
const docFile = domFile.window.document;
checar("file:// botão Gravar vídeo e aba Meus Vídeos",
  Boolean(docFile.querySelector("[data-gravar-video]")) &&
  Boolean(docFile.querySelector('[data-aba="meus-videos"]')));
docFile.querySelector("[data-tocar]").click();
await esperar(300);
checar("file:// loop toca pelo motor",
  docFile.querySelector("[data-player]").__motor.tocando === true);

console.log(`\n${ok} checagens OK, ${falhas.length} falhas`);
process.exit(falhas.length ? 1 : 0);
