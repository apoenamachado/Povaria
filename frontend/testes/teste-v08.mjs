// Teste executando o artefato final (povaria-teste.html) em jsdom,
// com WebAudio e getUserMedia simulados: motor de relógio único
// (stems agendados no mesmo instante, loop sem gap, mute via ganho,
// BPM em todas as fontes) e fluxo de gravação de nova faixa.
// Uso: node frontend/testes/teste-v08.mjs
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

// --- WebAudio simulado, com relógio controlável pelo teste ---
function instalarAudioSimulado(window, registro) {
  class ParamSimulado {
    constructor(valor = 1) { this.value = valor; this.alvos = []; }
    setTargetAtTime(alvo, quando) { this.alvos.push({ alvo, quando }); this.value = alvo; }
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
      this.inicios = []; this.paradas = 0;
      registro.fontes.push(this);
    }
    connect() {}
    disconnect() {}
    start(quando = 0, deslocamento = 0) { this.inicios.push({ quando, deslocamento }); }
    stop() { this.paradas += 1; }
  }
  class GanhoSimulado {
    constructor() { this.gain = new ParamSimulado(1); registro.ganhos.push(this); }
    connect() {}
    disconnect() {}
  }
  class ContextoSimulado {
    constructor() {
      this.currentTime = 100; // relógio do teste, avançado à mão
      this.sampleRate = 48000;
      this.state = "running";
      this.outputLatency = 0.01;
      this.baseLatency = 0.005;
      this.destination = {};
      registro.contexto = this;
    }
    async resume() { this.state = "running"; }
    createGain() { return new GanhoSimulado(); }
    createBufferSource() { return new FonteSimulada(); }
    createBuffer(canal, amostras, sampleRate) {
      return new BufferSimulado(canal, amostras, sampleRate);
    }
    async decodeAudioData(bytes) {
      // MP3 do jongo: 4,004 s (com padding); WAV de teste: 2,5 s.
      const duracao = bytes.byteLength > 50000 ? 4.004 : 2.5;
      return new BufferSimulado(1, Math.round(duracao * this.sampleRate), this.sampleRate);
    }
    createMediaStreamSource() {
      return { connect() {}, disconnect() {} };
    }
    createScriptProcessor(tamanho) {
      const processador = {
        onaudioprocess: null,
        connect() {},
        disconnect() {},
        // O teste empurra pedaços como o aparelho faria.
        empurrar(amostras) {
          this.onaudioprocess?.({
            inputBuffer: { getChannelData: () => amostras },
          });
        },
      };
      registro.processador = processador;
      registro.tamanhoProcessador = tamanho;
      return processador;
    }
  }
  window.AudioContext = ContextoSimulado;
}

const erros = [];
const registro = { fontes: [], ganhos: [] };
let microfoneLiberado = true;
const dom = new JSDOM(html, {
  url: "https://povaria.local/",
  runScripts: "dangerously",
  pretendToBeVisual: true,
  beforeParse(window) {
    window.addEventListener("error", (e) => erros.push(String(e.message)));
    window.HTMLMediaElement.prototype.play = function () { return Promise.resolve(); };
    window.HTMLMediaElement.prototype.pause = function () {};
    window.scrollTo = () => {};
    const { indexedDB, IDBKeyRange } = require("fake-indexeddb");
    window.indexedDB = indexedDB;
    window.IDBKeyRange = IDBKeyRange;
    instalarAudioSimulado(window, registro);
    Object.defineProperty(window.navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: async () => {
          if (!microfoneLiberado) throw new Error("NotAllowedError");
          return { getTracks: () => [{ stop() { registro.micParado = true; } }] };
        },
      },
    });
  },
});
const { window } = dom;
const { document } = window;

await esperar(600);

// --- Regressão rápida: home/tema/ilustrações ---
checar("painel de notícias na Home", Boolean(document.querySelector("[data-painel-noticias]")));
const css = document.querySelector("style").textContent;
checar("tema Amarelo e Azul-Céu", css.includes("--barra: #ffb000") && css.includes("--azul: #00aadc"));
checar("sem referências originais", !html.includes("homem-pandeiro") && !html.includes("tambores-jongo"));

// --- Tela do loop do jongo: motor de relógio único ---
window.location.hash = "#/ritmo/jongo";
await esperar(500);
const player = document.querySelector("[data-player]");
checar("BPM 120 exibido", player.querySelector("[data-bpm-valor]")?.textContent === "120");
checar("sem elementos audio independentes", player.querySelectorAll("audio").length === 0);
checar("botão Adicionar nova faixa", player.querySelector("[data-adicionar-faixa]")?.textContent.includes("Adicionar nova faixa"));

player.querySelector("[data-tocar]").click();
await esperar(300);
const motor = player.__motor;
checar("motor tocando", motor?.tocando === true);
checar("ciclo aparado para 4s exatos (padding do MP3 cortado)", motor.ciclo === 4);
const fontes = motor.canais.map((c) => c.fonte);
checar("3 fontes criadas", fontes.length === 3 && fontes.every(Boolean));
checar("todas agendadas no mesmo instante",
  fontes.every((f) => f.inicios.length === 1 && f.inicios[0].quando === fontes[0].inicios[0].quando));
checar("loop sem gap por construção (loopEnd = ciclo)",
  fontes.every((f) => f.loop === true && f.loopStart === 0 && f.loopEnd === 4));
checar("buffers aparados ao ciclo",
  motor.canais.every((c) => Math.abs(c.buffer.duration - 4) < 0.001));

// Mute: só ganho, fonte intacta
const iniciosAntes = fontes.map((f) => f.inicios.length);
player.querySelector("[data-mudo]").click();
await esperar(50);
checar("mute zera o ganho do canal",
  motor.canais[0].ganho.gain.value === 0 && motor.canais[0].silenciado === true);
checar("mute não para nem reinicia fonte",
  fontes.every((f, i) => f.paradas === 0 && f.inicios.length === iniciosAntes[i]));
player.querySelector("[data-mudo]").click();
checar("desmutar restaura o ganho no mesmo tempo",
  motor.canais[0].ganho.gain.value === motor.canais[0].nivel &&
  fontes.every((f) => f.paradas === 0));

// BPM: playbackRate igual em todas, posição reancorada
registro.contexto.currentTime = motor.inicio + 1; // 1s dentro do ciclo
player.querySelector("[data-bpm-mais]").click();
checar("BPM 122 exibido", player.querySelector("[data-bpm-valor]")?.textContent === "122");
checar("playbackRate igual em todas as fontes",
  fontes.every((f) => Math.abs(f.playbackRate.value - 122 / 120) < 1e-9));
checar("posição no ciclo preservada na troca de BPM",
  Math.abs(motor.posicaoNoCiclo() - 1) < 0.01);
player.querySelector("[data-bpm-menos]").click();
checar("BPM de volta a 120", fontes.every((f) => f.playbackRate.value === 1));

// --- Gravação de nova faixa ---
// Relógio em inicio+1 (posição 1s do ciclo de 4s): próximo ciclo em +3s.
player.querySelector("[data-adicionar-faixa]").click();
await esperar(300);
const painel = player.querySelector("[data-gravacao-painel]");
checar("painel de gravação abre", !painel.hidden);
checar("aviso de fone de ouvido", painel.textContent.includes("fone de ouvido"));
checar("status de preparação até o próximo ciclo",
  player.querySelector("[data-gravacao-status]").textContent.includes("próximo ciclo"));
checar("botão parar visível", !player.querySelector("[data-gravacao-parar]").hidden);

// Empurra áudio simulado: do ponto de captura (início do ciclo -
// latência) por 4,2s de relógio -> 1 ciclo aparado.
const ctx = registro.contexto;
const inicioCiclo = motor.inicio + 4;
ctx.currentTime = inicioCiclo + 4.2;
const totalSegundos = 4.2 + 0.01; // + latência descontada
const amostras = new Float32Array(Math.round(totalSegundos * ctx.sampleRate)).fill(0.5);
registro.processador.empurrar(amostras);
player.querySelector("[data-gravacao-parar]").click();
await esperar(100);
checar("microfone parado ao parar", registro.micParado === true);
checar("formulário de nome abre", !player.querySelector("[data-gravacao-nome]").hidden);
checar("nome sugerido editável",
  player.querySelector("[data-gravacao-nome-campo]").value === "Minha faixa 1");
checar("status informa ciclos", player.querySelector("[data-gravacao-status]").textContent.includes("1 ciclo"));

player.querySelector("[data-gravacao-nome-campo]").value = "Meu caxambu";
player.querySelector("[data-gravacao-nome]").dispatchEvent(
  new window.Event("submit", { bubbles: true, cancelable: true }),
);
await esperar(400);
const linhaFaixa = player.querySelector("[data-faixa-id]");
checar("faixa salva entra no mixer", Boolean(linhaFaixa));
checar("faixa com nome e sigla", linhaFaixa.textContent.includes("Meu caxambu") &&
  linhaFaixa.querySelector(".canal-sigla").textContent === "MEU");
const canalFaixa = motor.canais.find((c) => c.faixaId);
checar("faixa tocando alinhada (fonte em loop de 1 ciclo)",
  Boolean(canalFaixa?.fonte) && canalFaixa.fonte.loop === true &&
  canalFaixa.fonte.loopEnd === 4);
checar("faixa entrou na posição atual do ciclo",
  Math.abs(canalFaixa.fonte.inicios[0].deslocamento - motor.posicaoNoCiclo()) < 0.05);

// Persistência: sair e voltar à tela mantém a faixa
window.location.hash = "#/";
await esperar(300);
window.location.hash = "#/ritmo/jongo";
await esperar(600);
const player2 = document.querySelector("[data-player]");
checar("faixa persiste no aparelho ao reabrir",
  player2.querySelector("[data-faixa-id]")?.textContent.includes("Meu caxambu"));

// Exclusão
player2.querySelector("[data-faixa-id] [data-info-instrumento]").click();
player2.querySelector("[data-excluir-faixa]").click();
await esperar(300);
checar("excluir faixa remove do mixer", !player2.querySelector("[data-faixa-id]"));

// Sem microfone: mensagem clara, sem quebrar
microfoneLiberado = false;
player2.querySelector("[data-adicionar-faixa]").click();
await esperar(300);
checar("sem permissão mostra mensagem clara",
  player2.querySelector("[data-gravacao-status]").textContent.includes("Permissão de microfone negada"));
player2.querySelector("[data-gravacao-cancelar]").click();
checar("cancelar fecha o painel", player2.querySelector("[data-gravacao-painel]").hidden);

// Outro ritmo (WAV de teste) no mesmo motor
window.location.hash = "#/ritmo/coco";
await esperar(500);
const playerCoco = document.querySelector("[data-player]");
playerCoco.querySelector("[data-tocar]").click();
await esperar(300);
const motorCoco = playerCoco.__motor;
checar("coco toca no motor de relógio único",
  motorCoco.tocando && motorCoco.canais.every((c) => c.fonte) &&
  motorCoco.canais.every((c) => c.fonte.inicios[0].quando === motorCoco.canais[0].fonte.inicios[0].quando));

checar("sem código vazado", !document.querySelector("#conteudo").textContent.includes("function renderHome"));
checar("zero erros de JS", erros.length === 0);
if (erros.length) console.log("erros:", erros);

// Smoke em file:// (como abre dentro do WebView do APK)
const registroFile = { fontes: [], ganhos: [] };
const domFile = new JSDOM(html, {
  url: "file:///android_asset/povaria-teste.html",
  runScripts: "dangerously",
  pretendToBeVisual: true,
  beforeParse(window) {
    window.HTMLMediaElement.prototype.play = function () { return Promise.resolve(); };
    window.HTMLMediaElement.prototype.pause = function () {};
    window.scrollTo = () => {};
    const { indexedDB, IDBKeyRange } = require("fake-indexeddb");
    window.indexedDB = indexedDB;
    window.IDBKeyRange = IDBKeyRange;
    instalarAudioSimulado(window, registroFile);
  },
});
await esperar(700);
domFile.window.location.hash = "#/ritmo/jongo";
await esperar(500);
const docFile = domFile.window.document;
checar("file:// tela do loop com botão de gravar",
  Boolean(docFile.querySelector("[data-adicionar-faixa]")));
docFile.querySelector("[data-tocar]").click();
await esperar(300);
checar("file:// loop toca pelo motor",
  docFile.querySelector("[data-player]").__motor.tocando === true);

console.log(`\n${ok} checagens OK, ${falhas.length} falhas`);
process.exit(falhas.length ? 1 : 0);
