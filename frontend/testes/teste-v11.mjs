// Teste executando o artefato final (povaria-teste.html) em jsdom,
// com WebAudio, getUserMedia (câmera+microfone) e MediaRecorder
// simulados: v0.11 — loop para ao fim de gravação de vídeo/faixa em
// todos os caminhos (parar, limite, salvar, cancelar, descartar,
// erro, sair da tela), listas simples com menu ⋮, faixa sincronizada
// com renomear e ajuste fino em ms, rodapé só ícones, sino sem
// quebrar a barra, Versão no menu, Ajuda de Ritmos, Tour (primeira
// vez, pular, concluir, reexecutar), Sobre o Instrumento ocultável,
// tempo limite cabendo na tela e regressão.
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
        try { window.localStorage.setItem("povaria:tour-ritmos", "feito"); } catch { /* segue */ }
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

// --- Tour na primeira abertura: conduz até um ritmo ---
checar("primeira abertura conduz até a tela de um ritmo",
  window.location.hash === "#/ritmo/jongo" && Boolean(document.querySelector("[data-player]")));
const tour = document.querySelector("[data-tour]");
checar("tour ativo na primeira abertura, passo 1 de 9",
  Boolean(tour) && tour.querySelector("[data-tour-passo]").textContent.includes("Passo 1 de 9") &&
  tour.querySelector("[data-tour-titulo]").textContent === "O ritmo");
checar("tour destaca o elemento do passo",
  document.querySelector(".ritmo-topo").classList.contains("tour-destaque"));
checar("tour ainda não marcado como feito",
  window.localStorage.getItem("povaria:tour-ritmos") !== "feito");
const titulosTour = ["O ritmo"];
for (let i = 0; i < 8; i++) {
  document.querySelector("[data-tour-avancar]").click();
  await esperar(60);
  titulosTour.push(document.querySelector("[data-tour-titulo]")?.textContent);
}
checar("tour cobre ritmo, loop, play, volume, mudo, BPM, detalhes, faixa e vídeo",
  JSON.stringify(titulosTour) === JSON.stringify([
    "O ritmo", "O loop do ritmo", "Play e Pause", "Volume", "Mudo", "BPM",
    "Detalhes do instrumento", "Adicionar nova faixa", "Gravar vídeo",
  ]));
checar("último passo oferece Concluir e Voltar funciona",
  document.querySelector("[data-tour-avancar]").textContent === "Concluir");
document.querySelector("[data-tour-voltar]").click();
await esperar(60);
checar("voltar retorna ao passo anterior",
  document.querySelector("[data-tour-titulo]").textContent === "Adicionar nova faixa" &&
  document.querySelector("[data-tour-passo]").textContent.includes("Passo 8 de 9"));
document.querySelector("[data-tour-avancar]").click();
await esperar(60);
document.querySelector("[data-tour-avancar]").click(); // Concluir
await esperar(60);
checar("concluir fecha o tour, limpa destaque e marca inativo",
  !document.querySelector("[data-tour]") &&
  !document.querySelector(".tour-destaque") &&
  window.localStorage.getItem("povaria:tour-ritmos") === "feito");

// --- Rodapé só ícones + sino sem quebrar a barra ---
const abas = [...document.querySelectorAll("[data-aba]")];
checar("rodapé com 4 abas só de ícones, sem rótulo visível",
  abas.length === 4 &&
  abas.every((a) => a.textContent.trim() === "" && a.querySelector("svg")));
checar("abas mantêm aria-label e title",
  JSON.stringify(abas.map((a) => a.getAttribute("aria-label"))) ===
    JSON.stringify(["Home", "Ritmos", "Meus Vídeos", "Instrumentos"]) &&
  abas.every((a) => a.getAttribute("title") === a.getAttribute("aria-label")));
const css = document.querySelector("style").textContent;
checar("CSS do rodapé: 4 colunas e ícone ativo destacado",
  css.includes(".abas { grid-template-columns: repeat(4, 1fr); }") &&
  css.includes(".abas a.ativa svg { background: var(--rosa)"));
const sinoImg = document.querySelector("#icone-notificacoes");
const sinoFallback = document.querySelector("#icone-notificacoes-fallback");
checar("sino: só a imagem ilustrada visível, reserva oculta",
  sinoImg.hidden === false && sinoImg.src.startsWith("data:image/jpeg;base64,") &&
  sinoFallback.hidden === true);
checar("CSS do sino: hidden vence display e tamanhos fixos sem empurrar",
  css.includes("[hidden] { display: none !important; }") &&
  css.includes(".botao-notificacoes { flex: none; width: 2.6rem; height: 2.6rem;") &&
  css.includes("width: 1.9rem; height: 1.9rem; max-width: 100%"));
checar("contador do sino com 8 ativas",
  document.querySelector("#selo-notificacoes")?.textContent === "8");

// --- Menu principal: Versão logo após Sobre, Ajuda presente ---
const menuItens = [...document.querySelectorAll("#menu a")].map((a) => [
  a.textContent.trim(), a.getAttribute("href"),
]);
checar("menu: Perfil, Configurações, Sobre, Versão, Ajuda",
  JSON.stringify(menuItens) === JSON.stringify([
    ["Perfil", "#/perfil"], ["Configurações", "#/configuracoes"],
    ["Sobre", "#/sobre"], ["Versão", "#/versao"], ["Ajuda", "#/ajuda"],
  ]));

// --- Home: notícias, favoritos, busca, modos (regressão) ---
window.location.hash = "#/";
await esperar(500);
const slides = [...document.querySelectorAll("[data-noticia]")];
checar("carrossel com 8 notícias ativas e selo Exemplo",
  slides.length === 8 && slides.every((s) => s.textContent.includes("Exemplo")));
checar("links das notícias (interno, sobre, externo)",
  document.querySelector('[data-noticia="voce-conhece-o-jongo"] [data-noticia-link="interno"]')?.getAttribute("href") === "#/ritmo-detalhes/jongo" &&
  document.querySelector('[data-noticia="saiba-mais-povaria"] [data-noticia-link="interno"]')?.getAttribute("href") === "#/sobre" &&
  document.querySelector('[data-noticia="site-jongo-do-cerrado"] [data-noticia-link="externo"]')?.getAttribute("href") === "https://povaria.github.io/jongodocerrado/");
document.querySelector('[data-visualizacao="grid"]').click();
await esperar(400);
checar("modo Grid", Boolean(document.querySelector(".cartoes-grid")));
document.querySelector('[data-visualizacao="slide"]').click();
await esperar(400);
checar("modo Slide", Boolean(document.querySelector(".cartoes-slide")));
document.querySelector('[data-visualizacao="lista"]').click();
await esperar(400);
checar("modo Lista", Boolean(document.querySelector(".cartoes-lista")));
const busca = document.querySelector("#busca-home");
busca.value = "jongo";
busca.dispatchEvent(new window.Event("input", { bubbles: true }));
const visiveis = [...document.querySelectorAll("#lista-ritmos-home [data-busca]")]
  .filter((li) => !li.hidden);
checar("busca filtra para o jongo", visiveis.length === 1 && visiveis[0].textContent.includes("Jongo"));
busca.value = "";
busca.dispatchEvent(new window.Event("input", { bubbles: true }));
document.querySelector('[data-favoritar="jongo"]').click();
await esperar(500);
checar("favoritar cria seção Favoritos",
  document.body.textContent.includes("Favoritos") &&
  document.querySelector('[data-favoritar="jongo"]').classList.contains("ativo"));

// --- Sobre sem Versão; Versão em tela própria; Ajuda completa ---
window.location.hash = "#/sobre";
await esperar(400);
checar("Sobre não tem mais o tópico Versão",
  !document.querySelector("[data-sobre-versao]") &&
  !document.querySelector("#conteudo").textContent.includes("Versão atual"));
window.location.hash = "#/versao";
await esperar(400);
const cartaoVersao = document.querySelector("[data-sobre-versao]");
checar("tela Versão própria com 0.11-teste no topo",
  document.querySelector(".titulo-tela")?.textContent === "Versão" &&
  cartaoVersao?.querySelector("[data-versao-atual]")?.textContent === "0.11-teste" &&
  cartaoVersao.textContent.indexOf("v0.11-teste") < cartaoVersao.textContent.indexOf("v0.10-teste") &&
  cartaoVersao.textContent.includes("loop para ao terminar de gravar"));
window.location.hash = "#/ajuda";
await esperar(400);
checar("Ajuda lista o tópico Ritmos",
  document.querySelector('a[href="#/ajuda/ritmos"]')?.textContent.includes("Ritmos"));
window.location.hash = "#/ajuda/ritmos";
await esperar(400);
const textoAjuda = document.body.textContent;
checar("Ajuda de Ritmos cobre todas as funcionalidades",
  ["O ritmo", "loops de cada instrumento", "Play e Pause", "Volume", "Mudo",
   "BPM", "detalhes do instrumento", "Adicionar nova faixa", "Gravar vídeo",
   "ajuste fino", "⋮"].every((t) => textoAjuda.toLowerCase().includes(t.toLowerCase())));
checar("botão Tour Ritmos na Ajuda de Ritmos",
  document.querySelector("[data-tour-ritmos]")?.textContent.trim() === "Tour Ritmos");
document.querySelector("[data-tour-ritmos]").click();
await esperar(700);
checar("Tour Ritmos reexecuta conduzindo ao ritmo",
  window.location.hash === "#/ritmo/jongo" &&
  document.querySelector("[data-tour-passo]")?.textContent.includes("Passo 1 de 9"));
document.querySelector("[data-tour-pular]").click();
await esperar(60);
checar("pular fecha e mantém inativo",
  !document.querySelector("[data-tour]") &&
  window.localStorage.getItem("povaria:tour-ritmos") === "feito");

// --- Instrumento: Sobre o Instrumento ocultável antes de Aprender ---
window.location.hash = "#/instrumento/caxambu";
await esperar(500);
const painelSobre = document.querySelector("[data-sobre-instrumento]");
const htmlInstrumento = document.querySelector("#conteudo").innerHTML;
checar("painel Sobre o Instrumento antes de Aprender",
  Boolean(painelSobre) &&
  painelSobre.querySelector("summary")?.textContent.trim() === "Sobre o Instrumento" &&
  htmlInstrumento.indexOf("Sobre o Instrumento") < htmlInstrumento.indexOf(">Aprender<"));
checar("descrição a partir dos dados existentes, sem inventar",
  painelSobre.textContent.includes("Tambor grande do jongo, sustentação grave da roda.") &&
  painelSobre.textContent.includes("aparece no loop de Jongo"));
checar("painel começa aberto e é ocultável",
  painelSobre.open === true);
painelSobre.querySelector("summary").click();
await esperar(60);
checar("tocar no título recolhe o painel", painelSobre.open === false);
painelSobre.querySelector("summary").click();
await esperar(60);
checar("tocar de novo expande o painel", painelSobre.open === true);

// --- Configurações: limite cabendo na tela + tema ---
window.location.hash = "#/configuracoes";
await esperar(400);
checar("tempo limite em grade de 5 colunas que cabem na tela",
  css.includes(".visualizacao-limite-video {") &&
  css.includes("grid-template-columns: repeat(5, minmax(0, 1fr));") &&
  document.querySelectorAll("[data-video-limite]").length === 5 &&
  document.querySelector(".visualizacao-limite-video") !== null);
document.querySelector('[data-video-limite="30"]').click();
checar("limite 30s salvo", window.localStorage.getItem("povaria:video-limite-segundos") === "30");
document.querySelector('[data-tema-opcao="escuro"]').click();
checar("tema escuro aplicado e salvo",
  document.documentElement.dataset.tema === "escuro" &&
  window.localStorage.getItem("povaria:tema") === "escuro");
document.querySelector('[data-tema-opcao="claro"]').click();
checar("tema claro de volta", document.documentElement.dataset.tema === "claro");

// --- Player: regressão motor/mute/BPM + sair para o loop ---
window.location.hash = "#/ritmo/jongo";
await esperar(600);
let player = document.querySelector("[data-player]");
player.querySelector("[data-tocar]").click();
await esperar(300);
let motor = player.__motor;
const ctx = registro.contexto;
checar("loop tocando, ciclo 4s, BPM 120",
  motor.tocando && motor.ciclo === 4 &&
  player.querySelector("[data-bpm-valor]").textContent === "120");
let fontes = motor.canais.map((c) => c.fonte);
checar("stems no mesmo instante, loop sem gap",
  fontes.every((f) => f.inicios[0].quando === fontes[0].inicios[0].quando && f.loopEnd === 4));
player.querySelector("[data-mudo]").click();
checar("mute só ganho, fonte intacta",
  motor.canais[0].ganho.gain.value === 0 && fontes.every((f) => f.paradas === 0));
player.querySelector("[data-mudo]").click();
player.querySelector("[data-bpm-mais]").click();
checar("BPM sobe para 122 em todas as fontes",
  player.querySelector("[data-bpm-valor]").textContent === "122" &&
  fontes.every((f) => Math.abs(f.playbackRate.value - 122 / 120) < 0.001));
player.querySelector("[data-bpm-menos]").click();
checar("BPM volta a 120", player.querySelector("[data-bpm-valor]").textContent === "120");
window.location.hash = "#/";
await esperar(500);
checar("sair da tela para o loop (sem loop eterno)",
  motor.tocando === false && fontes.every((f) => f.paradas >= 1));

// --- Faixa: sincronia na fronteira + parar/salvar param o loop ---
window.location.hash = "#/ritmo/jongo";
await esperar(600);
player = document.querySelector("[data-player]");
motor = player.__motor;
player.querySelector("[data-tocar]").click();
await esperar(300);
ctx.currentTime = motor.inicio + 1;
player.querySelector("[data-adicionar-faixa]").click();
await esperar(400);
checar("gravação de faixa pede microfone sem processamento",
  registro.pedidosMidia.some((p) => p.audio && p.audio.echoCancellation === false));
checar("bloco de captura fino (1024) para carimbo preciso",
  registro.processador.tamanho === 1024);
checar("status de preparação até a fronteira do ciclo",
  player.querySelector("[data-gravacao-status]").textContent.includes("próximo ciclo"));
// Impulso exatamente no ponto de corte (fronteira - latência total
// 0,03s = saída 0,01 + entrada 0,02): deve cair na amostra 0.
const inicioCaptura = motor.inicio + 4 - 0.03;
const bloco = new Float32Array(1024);
bloco[0] = 0.5;
registro.processador.empurrar(bloco, inicioCaptura + 1024 / 48000);
ctx.currentTime = motor.inicio + 8; // 1 ciclo inteiro após a fronteira
await esperar(300);
checar("gravando no ciclo 1", player.querySelector("[data-gravacao-status]").textContent.includes("ciclo 2") ||
  player.querySelector("[data-gravacao-status]").textContent.includes("Gravando"));
player.querySelector("[data-gravacao-parar]").click();
await esperar(200);
checar("parar a faixa PARA o loop", motor.tocando === false &&
  player.querySelector("[data-tocar]").getAttribute("aria-label") === "Tocar");
checar("formulário de nome da faixa abre",
  !player.querySelector("[data-gravacao-nome]").hidden);
player.querySelector("[data-gravacao-nome-campo]").value = "Faixa teste";
player.querySelector("[data-gravacao-nome]").dispatchEvent(
  new window.Event("submit", { bubbles: true, cancelable: true }));
await esperar(600);
checar("salvar a faixa mantém o loop parado", motor.tocando === false);
let linhaFaixa = player.querySelector("[data-faixa-id]");
checar("faixa salva vira canal do mixer", Boolean(linhaFaixa) &&
  linhaFaixa.textContent.includes("Faixa teste"));
let canalFaixa = motor.canais.find((c) => c.faixaId);
checar("impulso na fronteira caiu na amostra 0 (sincronia exata)",
  Math.abs(canalFaixa.buffer.getChannelData(0)[0] - 0.5) < 0.01 &&
  canalFaixa.buffer.length === 4 * 48000);

// Renomear ao lado de excluir + ajuste fino
linhaFaixa.querySelector("[data-info-instrumento]").click();
const acoesFaixa = linhaFaixa.querySelector(".faixa-acoes");
checar("Renomear faixa ao lado de Excluir faixa",
  acoesFaixa.querySelector("[data-renomear-faixa]")?.textContent.includes("Renomear faixa") &&
  acoesFaixa.querySelector("[data-excluir-faixa]")?.textContent.includes("Excluir faixa"));
linhaFaixa.querySelector("[data-renomear-faixa]").click();
linhaFaixa.querySelector("[data-renomear-faixa-campo]").value = "Minha percussão";
linhaFaixa.querySelector("[data-renomear-faixa-form]").dispatchEvent(
  new window.Event("submit", { bubbles: true, cancelable: true }));
await esperar(400);
checar("renomear atualiza nome e sigla",
  linhaFaixa.querySelector("[data-info] strong").textContent === "Minha percussão" &&
  linhaFaixa.querySelector(".canal-sigla").textContent === "MIN");
linhaFaixa.querySelector("[data-ajuste-mais]").click();
await esperar(300);
linhaFaixa.querySelector("[data-ajuste-mais]").click();
await esperar(300);
checar("ajuste fino +10+10 = 20 ms exibido e aplicado ao buffer",
  linhaFaixa.querySelector("[data-ajuste-valor]").textContent === "20 ms" &&
  Math.abs(canalFaixa.buffer.getChannelData(0)[Math.round(0.02 * 48000)] - 0.5) < 0.01);
linhaFaixa.querySelector("[data-ajuste-menos]").click();
await esperar(300);
checar("ajuste fino −10 volta a 10 ms",
  linhaFaixa.querySelector("[data-ajuste-valor]").textContent === "10 ms" &&
  Math.abs(canalFaixa.buffer.getChannelData(0)[Math.round(0.01 * 48000)] - 0.5) < 0.01);
// Ajuste com o loop tocando: só a faixa reinicia, no tempo
player.querySelector("[data-tocar]").click();
await esperar(300);
const fonteFaixaAntes = canalFaixa.fonte;
const fontesStems = motor.canais.filter((c) => !c.faixaId).map((c) => c.fonte);
ctx.currentTime = motor.inicio + 1.5;
linhaFaixa.querySelector("[data-ajuste-mais]").click();
await esperar(300);
checar("ajuste tocando reinicia só a faixa, na posição do ciclo",
  canalFaixa.fonte !== fonteFaixaAntes && fonteFaixaAntes.paradas >= 1 &&
  Math.abs(canalFaixa.fonte.inicios[0].deslocamento - 1.5) < 0.01 &&
  fontesStems.every((f) => f.paradas === 0) &&
  linhaFaixa.querySelector("[data-ajuste-valor]").textContent === "20 ms");
{
  player.querySelector("[data-tocar]").click();
  await esperar(150);
  checar("play/pause volta a comandar e para de verdade", motor.tocando === false);
}
// Persistência de nome e ajuste ao sair e voltar
window.location.hash = "#/";
await esperar(400);
window.location.hash = "#/ritmo/jongo";
await esperar(700);
player = document.querySelector("[data-player]");
motor = player.__motor;
linhaFaixa = player.querySelector("[data-faixa-id]");
checar("nome e ajuste fino persistem no aparelho",
  linhaFaixa?.querySelector("[data-info] strong")?.textContent === "Minha percussão" &&
  linhaFaixa?.querySelector("[data-ajuste-valor]")?.textContent === "20 ms");

// Faixa: fronteira perto demais espera o ciclo seguinte
player.querySelector("[data-tocar]").click();
await esperar(300);
ctx.currentTime = motor.inicio + 3.98;
player.querySelector("[data-adicionar-faixa]").click();
await esperar(400);
ctx.currentTime = motor.inicio + 4.1;
await esperar(300);
checar("fronteira perto demais: espera o próximo ciclo em vez de cortar no passado",
  player.querySelector("[data-gravacao-status]").textContent.includes("Prepare-se"));
player.querySelector("[data-gravacao-cancelar]").click();
await esperar(150);
checar("cancelar a faixa PARA o loop e fecha o painel",
  motor.tocando === false && player.querySelector("[data-gravacao-painel]").hidden);

// Faixa: descartar para o loop
player.querySelector("[data-adicionar-faixa]").click();
await esperar(400);
checar("adicionar faixa liga o loop para gravar junto", motor.tocando === true);
ctx.currentTime += 5;
player.querySelector("[data-gravacao-parar]").click();
await esperar(200);
player.querySelector("[data-gravacao-descartar]").click();
await esperar(150);
checar("descartar a faixa PARA o loop",
  motor.tocando === false && player.querySelector("[data-gravacao-painel]").hidden);

// Faixa: erro de permissão para o loop
player.querySelector("[data-tocar]").click();
await esperar(300);
midiaLiberada = false;
player.querySelector("[data-adicionar-faixa]").click();
await esperar(400);
checar("erro de permissão da faixa PARA o loop com mensagem clara",
  motor.tocando === false &&
  player.querySelector("[data-gravacao-status]").textContent.includes("Permissão de microfone negada"));
player.querySelector("[data-gravacao-cancelar]").click();
midiaLiberada = true;

// Faixa: sair da tela gravando para tudo
registro.micParado = false;
player.querySelector("[data-adicionar-faixa]").click();
await esperar(400);
checar("gravando faixa antes de sair", motor.tocando === true);
window.location.hash = "#/";
await esperar(500);
checar("sair da tela gravando faixa para loop e microfone",
  motor.tocando === false && registro.micParado === true);

// --- Vídeo: limite, parar, salvar, descartar, cancelar, erro ---
window.location.hash = "#/ritmo/jongo";
await esperar(600);
player = document.querySelector("[data-player]");
motor = player.__motor;
player.querySelector("[data-gravar-video]").click();
await esperar(400);
checar("gravar vídeo liga o loop e conta 2 ciclos",
  motor.tocando === true &&
  player.querySelector("[data-video-status]").textContent.includes("2 ciclos"));
let recorder = registro.recorders[registro.recorders.length - 1];
ctx.currentTime = motor.inicio + 4 + 8 + 0.1;
await esperar(300);
checar("vídeo gravando após a contagem", recorder.state === "recording");
ctx.currentTime += 31;
await esperar(400);
checar("limite encerra o vídeo e PARA o loop",
  recorder.state === "inactive" && motor.tocando === false &&
  !player.querySelector("[data-video-nome-form]").hidden);
player.querySelector("[data-video-nome-campo]").value = "Vídeo limite";
player.querySelector("[data-video-nome-form]").dispatchEvent(
  new window.Event("submit", { bubbles: true, cancelable: true }));
await esperar(700);
checar("salvar o vídeo mantém o loop parado", motor.tocando === false);
let itemLoop = player.querySelector("[data-videos-ritmo] [data-video-item]");
checar("lista de vídeos na tela do loop, simples com ⋮ à direita",
  Boolean(itemLoop) && itemLoop.textContent.includes("Vídeo limite") &&
  itemLoop.querySelector("[data-video-opcoes]")?.textContent.trim() === "⋮" &&
  itemLoop.querySelector("[data-video-menu]").hidden === true);
itemLoop.querySelector("[data-video-opcoes]").click();
await esperar(100);
checar("⋮ abre menu Play, Renomear, Apagar",
  itemLoop.querySelector("[data-video-menu]").hidden === false &&
  itemLoop.querySelector("[data-video-play]").textContent.includes("Play") &&
  itemLoop.querySelector("[data-video-renomear]").textContent.includes("Renomear") &&
  itemLoop.querySelector("[data-video-apagar]").textContent.includes("Apagar"));
itemLoop.querySelector("[data-video-renomear]").click();
itemLoop.querySelector("[data-video-nome-campo]").value = "Jongo em vídeo";
itemLoop.querySelector("[data-video-renomear-form]").dispatchEvent(
  new window.Event("submit", { bubbles: true, cancelable: true }));
await esperar(700);
itemLoop = player.querySelector("[data-videos-ritmo] [data-video-item]");
checar("renomear pela lista do loop atualiza o registro",
  itemLoop?.textContent.includes("Jongo em vídeo"));

// Vídeo: parar manual + descartar
player.querySelector("[data-gravar-video]").click();
await esperar(400);
recorder = registro.recorders[registro.recorders.length - 1];
ctx.currentTime = motor.inicio + 13;
await esperar(300);
player.querySelector("[data-video-parar]").click();
await esperar(300);
checar("parar o vídeo PARA o loop", motor.tocando === false);
player.querySelector("[data-video-descartar]").click();
await esperar(150);
checar("descartar o vídeo mantém o loop parado e fecha o painel",
  motor.tocando === false && player.querySelector("[data-video-painel]").hidden);

// Vídeo: cancelar na contagem
player.querySelector("[data-gravar-video]").click();
await esperar(400);
checar("contagem do vídeo com loop tocando", motor.tocando === true);
player.querySelector("[data-video-parar]").click();
await esperar(150);
checar("cancelar na contagem PARA o loop",
  motor.tocando === false && player.querySelector("[data-video-painel]").hidden);

// Vídeo: cancelar gravando
player.querySelector("[data-gravar-video]").click();
await esperar(400);
recorder = registro.recorders[registro.recorders.length - 1];
ctx.currentTime = motor.inicio + 13;
await esperar(300);
checar("gravando antes de cancelar", recorder.state === "recording" && motor.tocando);
player.querySelector("[data-video-cancelar]").click();
await esperar(150);
checar("cancelar gravando PARA o loop e o recorder",
  motor.tocando === false && recorder.state === "inactive" &&
  player.querySelector("[data-video-painel]").hidden);

// Vídeo: erro de permissão
player.querySelector("[data-tocar]").click();
await esperar(300);
midiaLiberada = false;
player.querySelector("[data-gravar-video]").click();
await esperar(400);
checar("erro de permissão do vídeo PARA o loop com mensagem clara",
  motor.tocando === false &&
  player.querySelector("[data-video-status]").textContent.includes("Permissão de câmera ou microfone negada"));
player.querySelector("[data-video-cancelar]").click();
midiaLiberada = true;

// Vídeo: sair da tela gravando
registro.cameraParada = false;
player.querySelector("[data-gravar-video]").click();
await esperar(400);
recorder = registro.recorders[registro.recorders.length - 1];
ctx.currentTime = motor.inicio + 13;
await esperar(300);
window.location.hash = "#/meus-videos";
await esperar(600);
checar("sair da tela gravando vídeo para loop, recorder e câmera",
  motor.tocando === false && recorder.state === "inactive" && registro.cameraParada === true);

// --- Meus Vídeos: lista simples com menu ⋮ ---
let item = document.querySelector("[data-video-item]");
checar("Meus Vídeos lista simples com nome e ⋮, sem botões de ação à mostra",
  Boolean(item) && item.textContent.includes("Jongo em vídeo") &&
  item.querySelector("[data-video-opcoes]")?.textContent.trim() === "⋮" &&
  item.querySelector("[data-video-menu]").hidden === true &&
  item.querySelector("[data-video-opcoes]").getAttribute("aria-expanded") === "false");
item.querySelector("[data-video-opcoes]").click();
await esperar(100);
checar("⋮ abre as opções e marca aria-expanded",
  item.querySelector("[data-video-menu]").hidden === false &&
  item.querySelector("[data-video-opcoes]").getAttribute("aria-expanded") === "true");
item.querySelector("[data-video-play]").click();
await esperar(200);
const videoEl = item.querySelector("[data-video-palco] video");
checar("Play do menu toca embutido com controles",
  Boolean(videoEl) && videoEl.hasAttribute("controls") &&
  videoEl.getAttribute("src") === "blob:video-simulado" &&
  item.querySelector("[data-video-menu]").hidden === true);
item.querySelector("[data-video-opcoes]").click();
item.querySelector("[data-video-apagar]").click();
await esperar(100);
checar("apagar pelo menu pede confirmação",
  !item.querySelector("[data-video-confirmar]").hidden);
item.querySelector("[data-video-apagar-cancelar]").click();
checar("manter cancela a exclusão", Boolean(document.querySelector("[data-video-item]")));
item.querySelector("[data-video-opcoes]").click();
item.querySelector("[data-video-apagar]").click();
item.querySelector("[data-video-apagar-confirmar]").click();
await esperar(600);
checar("apagar mesmo remove e volta ao estado vazio",
  !document.querySelector("[data-video-item]") &&
  document.body.textContent.includes("Nenhum vídeo gravado ainda"));

checar("sem código vazado", !document.querySelector("#conteudo").textContent.includes("function renderHome"));
checar("mídias como data URI", sinoImg.src.startsWith("data:image/"));
checar("zero erros de JS", erros.length === 0);
if (erros.length) console.log("erros:", erros);

// --- Tour: feito não volta; primeira vez em outro aparelho volta ---
const domFeito = criarDom("https://povaria.local/", { tourFeito: true });
await esperar(900);
checar("com tour feito, abertura fica na Home sem tour",
  domFeito.window.location.hash !== "#/ritmo/jongo" &&
  !domFeito.document.querySelector("[data-tour]"));
const domNovo = criarDom("https://povaria.local/");
await esperar(900);
checar("primeira abertura em aparelho novo ativa o tour",
  Boolean(domNovo.document.querySelector("[data-tour]")));
domNovo.document.querySelector("[data-tour-pular]").click();
await esperar(60);
checar("pular na primeira vez marca inativo",
  !domNovo.document.querySelector("[data-tour]") &&
  domNovo.window.localStorage.getItem("povaria:tour-ritmos") === "feito");

// --- Smoke em file:// (origem do APK) ---
const domFile = criarDom("file:///android_asset/povaria-teste.html", { tourFeito: true });
await esperar(900);
domFile.window.location.hash = "#/ritmo/jongo";
await esperar(700);
const docFile = domFile.document;
checar("file:// player, gravar vídeo e rodapé só ícones",
  Boolean(docFile.querySelector("[data-gravar-video]")) &&
  [...docFile.querySelectorAll("[data-aba]")].every((a) => a.textContent.trim() === ""));
docFile.querySelector("[data-tocar]").click();
await esperar(300);
const motorFile = docFile.querySelector("[data-player]").__motor;
checar("file:// loop toca e sair para", motorFile.tocando === true);
domFile.window.location.hash = "#/";
await esperar(500);
checar("file:// sair da tela para o loop", motorFile.tocando === false);

console.log(`\n${ok} checagens OK, ${falhas.length} falhas`);
process.exit(falhas.length ? 1 : 0);
