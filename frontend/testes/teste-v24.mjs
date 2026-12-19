// Teste executando o artefato final (povaria-teste.html) em jsdom,
// com WebAudio/getUserMedia/MediaRecorder e pontes nativas
// simuladas: v0.24 — bug gravar de novo (máquina de estados), Grid quadrado, notificações; regressão v0.23 — Home e Ritmos com variações (lista/grid/slide), toque na variação e no cabeçalho, busca/favoritos/modo; regressão v0.22: ciclos máximos ao exportar (30), ganho do
// microfone reforçado, valores padrão negativos, aviso de áudio
// salvo com caminho e Abrir, Meus Arquivos (Áudios/Vídeos, busca,
// menu do áudio), painel Ações oculto na Tela de Ritmo com áudios
// do loop, e regressão (gravação nativa, slide, Loja, luzes).
// Uso: node frontend/testes/teste-v24.mjs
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
          gravando: () => true,
          bytesCapturados: () => String(48000 * 8 * 4),
          ultimoErro: () => "",
        };
      }
      window.PovariaNativo = {
        salvarArquivo: (nome, base64, mime) => {
          registro.downloads.push({ nome, mime, nativo: true });
        },
        compartilharArquivo: (nome, base64, mime) => {
          registro.downloads.push({ nome, mime, compartilhar: true });
        },
      };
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

// Versões e Ajuda atualizadas
await ir("#/versoes", 400);
checar("Versões: 0.24 no topo",
  document.querySelector("[data-versao-atual]")?.textContent === "0.24-teste" &&
  document.querySelector("[data-versao-item] summary")?.textContent.includes("v0.24-teste"));
await ir("#/ajuda", 400);
const abasAjuda = [...document.querySelectorAll("[data-ajuda-aba]")].map((a) => a.dataset.ajudaAba);
checar("Ajuda lista Meus Arquivos no lugar de Meus Vídeos",
  abasAjuda.join() === "home,ritmos,meus-arquivos,instrumentos,loja");
await ir("#/ajuda/meus-arquivos", 400);
checar("Ajuda Meus Arquivos: abas, busca, menu do áudio e tour próprio",
  document.querySelector("[data-ajuda-tela='meus-arquivos']") &&
  document.body.textContent.includes("Ouvir, Renomear, Compartilhar e Excluir") &&
  document.querySelector("[data-tour-aba='meus-arquivos']"));


// Home e Ritmos com variações (v0.23, prévia aprovada)
await ir("#/", 700);
const gruposHome = [...document.querySelectorAll("#lista-ritmos-home [data-grupo-ritmo]")];
checar("Home: 4 ritmos como cabeçalho + variações abaixo",
  gruposHome.length === 4 &&
  gruposHome.every((g) => g.querySelector("[data-ritmo-detalhe]") &&
    g.querySelectorAll("[data-variacao-card]").length >= 1) &&
  document.querySelector("[data-painel-noticias]"));
const grupoCapoeira = document.querySelector("[data-grupo-ritmo='capoeira-angola']");
const varsCapoeira = [...grupoCapoeira.querySelectorAll("[data-variacao-card]")]
  .map((a) => a.dataset.variacao);
checar("Capoeira mostra as 5 variações (Angola…Regional)",
  varsCapoeira.join() === "toque-angola,toque-cavalaria,toque-iuna,toque-sao-bento,regional");
checar("modo padrão grid: pequenos quadrados 4 por linha, título sobre a imagem (CSS)",
  document.querySelector("#lista-ritmos-home .variacoes-grid") &&
  html.includes("grid-template-columns: repeat(4, 1fr)") &&
  html.includes("aspect-ratio: 1 / 1") &&
  /\.variacoes-grid \.variacao-nome \{[^}]*position: absolute/.test(html) &&
  /\.variacoes-grid \.variacao-nome \{[^}]*font-size: 0\.72rem/.test(html));
checar("variação com campo imagem próprio e fallback para a capa do ritmo",
  html.includes('"imagem": ""') &&
  html.includes("variacao?.imagem || ritmo.imagem_capa") &&
  document.querySelector("[data-grupo-ritmo='capoeira-angola'] .variacoes-grid .variacao-capa img")
    ?.dataset.midia.includes("capoeira"));
document.querySelector("[data-visualizacao='lista']").click();
await esperar(600);
checar("modo Lista: variações em linhas simples, modo persiste",
  document.querySelector("#lista-ritmos-home .variacoes-lista") &&
  window.localStorage.getItem("povaria:visualizacao") === "lista");
document.querySelector("[data-visualizacao='slide']").click();
await esperar(600);
const trilhoSlide = document.querySelector("[data-grupo-ritmo='capoeira-angola'] .variacoes-slide");
const pontosSlide = [...document.querySelectorAll("[data-grupo-ritmo='capoeira-angola'] [data-variacao-ir]")];
checar("modo Slide: cards grandes deslizáveis com pontos de posição",
  trilhoSlide && pontosSlide.length === 5 && pontosSlide[0].classList.contains("ativo"));
pontosSlide[4].click();
await esperar(200);
checar("ponto do slide marca a variação atual",
  trilhoSlide.dataset.atual === "4" && pontosSlide[4].classList.contains("ativo"));
// Toque na variação cai na Tela de Ritmo com ela selecionada
const cardPaulista = document.querySelector("[data-grupo-ritmo='jongo'] [data-variacao='jongo-paulista']");
window.location.hash = cardPaulista.getAttribute("href");
await esperar(900);
checar("toque na variação abre a Tela de Ritmo nela (Paulista)",
  window.location.hash === "#/ritmo/jongo/jongo-paulista" &&
  document.querySelector("[data-variacao-nome]")?.textContent.includes("Paulista"));
// Cabeçalho abre o Detalhe do Ritmo
await ir("#/", 700);
const cabecaJongo = document.querySelector("[data-ritmo-detalhe='jongo']");
window.location.hash = cabecaJongo.getAttribute("href");
await esperar(800);
checar("cabeçalho do ritmo abre o Detalhe do Ritmo",
  window.location.hash === "#/ritmo-detalhes/jongo" &&
  document.querySelector(".ritmo-detalhes"));
// Busca por variação filtra os grupos; favoritos continuam
await ir("#/", 700);
const buscaHome = document.querySelector("#busca-home");
buscaHome.value = "iuna";
buscaHome.dispatchEvent(new window.Event("input", { bubbles: true }));
await esperar(200);
const gruposVisiveis = [...document.querySelectorAll("#lista-ritmos-home [data-grupo-ritmo]")]
  .filter((g) => !g.hidden).map((g) => g.dataset.grupoRitmo);
checar("busca por variação (iuna) mostra só a Capoeira",
  gruposVisiveis.join() === "capoeira-angola");
buscaHome.value = "";
buscaHome.dispatchEvent(new window.Event("input", { bubbles: true }));
await esperar(200);
document.querySelector("[data-grupo-ritmo='coco'] [data-favoritar]").click();
await esperar(600);
checar("favoritar continua: seção Favoritos com o grupo do Coco",
  document.querySelector("#lista-favoritos [data-grupo-ritmo='coco']") &&
  window.localStorage.getItem("povaria:favoritos").includes("coco"));
// Tela de Ritmos no mesmo desenho e modo
await ir("#/ritmos", 700);
checar("Ritmos: grupos com variações e seletor de modo (slide persiste)",
  document.querySelectorAll("#lista-ritmos [data-grupo-ritmo]").length === 4 &&
  document.querySelector("#lista-ritmos .variacoes-slide") &&
  document.querySelector("[data-visualizacao='slide']")?.classList.contains("ativo"));
document.querySelector("[data-visualizacao='grid']").click();
await esperar(600);
checar("trocar o modo em Ritmos vale e persiste",
  document.querySelector("#lista-ritmos .variacoes-grid") &&
  window.localStorage.getItem("povaria:visualizacao") === "grid");
await ir("#/ajuda/home", 400);
checar("Ajuda Home explica ritmos e variações",
  document.body.textContent.includes("Ritmos e variações") &&
  document.body.textContent.includes("Detalhe do Ritmo"));

// Configurações: ciclos máximos, ganho até 300%, negativos
await ir("#/configuracoes", 500);
const campoCiclos = document.querySelector("[data-ciclos-maximos-exportar]");
checar("Áudio: Ciclos máximos de loop ao exportar, padrão 30",
  document.querySelector("[data-config-grupo='áudio']")?.contains(campoCiclos) &&
  campoCiclos.value === "30" && campoCiclos.max === "30");
campoCiclos.value = "10";
campoCiclos.dispatchEvent(new window.Event("change", { bubbles: true }));
checar("ciclos máximos persiste (10)",
  window.localStorage.getItem("povaria:ciclos-maximos-exportar") === "10");
const volA = document.querySelector("[data-volume-entrada-audio]");
checar("volume de entrada vai até 300%", volA.max === "300" &&
  document.querySelector("[data-volume-entrada-video]").max === "300");
volA.value = "250";
volA.dispatchEvent(new window.Event("input", { bubbles: true }));
checar("ganho de 250% persiste",
  window.localStorage.getItem("povaria:volume-entrada-audio") === "250" &&
  document.querySelector("[data-volume-audio-valor]")?.textContent === "250%");
volA.value = "100";
volA.dispatchEvent(new window.Event("input", { bubbles: true }));
const padraoAudio = document.querySelector("[data-ajuste-padrao-audio-valor]");
const padraoVideo = document.querySelector("[data-ajuste-padrao-video-valor]");
checar("campos de valor padrão sem inputmode que bloqueie o sinal de menos",
  !padraoAudio.hasAttribute("inputmode") && !padraoVideo.hasAttribute("inputmode") &&
  padraoAudio.min === "-10000" && padraoVideo.min === "-10000");
padraoAudio.value = "-500";
padraoAudio.dispatchEvent(new window.Event("change", { bubbles: true }));
padraoVideo.value = "-120";
padraoVideo.dispatchEvent(new window.Event("change", { bubbles: true }));
checar("valores negativos salvos nos dois campos",
  window.localStorage.getItem("povaria:ajuste-padrao-audio-ms") === "-500" &&
  window.localStorage.getItem("povaria:ajuste-padrao-video-ms") === "-120" &&
  padraoAudio.value === "-500" && padraoVideo.value === "-120");
padraoAudio.value = "-390";
padraoAudio.dispatchEvent(new window.Event("change", { bubbles: true }));
padraoVideo.value = "260";
padraoVideo.dispatchEvent(new window.Event("change", { bubbles: true }));

// Tela de Ritmo: painel Ações oculto por padrão
await ir("#/ritmo/jongo", 1000);
const painelAcoes = document.querySelector("[data-painel-acoes]");
checar("painel Ações oculto por padrão, com gravar vídeo e exportar dentro",
  painelAcoes && painelAcoes.hidden === true &&
  painelAcoes.contains(document.querySelector("[data-gravar-video]")) &&
  painelAcoes.contains(document.querySelector("[data-exportar-audio]")) &&
  document.querySelector("[data-painel-acoes-botao]")?.getAttribute("aria-expanded") === "false");
checar("áudios exportados deste loop dentro do painel Ações",
  !document.querySelector("[data-audios-loop]").hidden &&
  document.querySelector("[data-audios-loop-lista]")?.textContent.includes("povaria-jongo-tamandare"));
document.querySelector("[data-painel-acoes-botao]").click();
await esperar(200);
checar("clicar em Ações abre o painel",
  painelAcoes.hidden === false &&
  document.querySelector("[data-painel-acoes-botao]")?.getAttribute("aria-expanded") === "true");
const selectCiclos = document.querySelector("[data-exportar-ciclos]");
const opcoes = [...selectCiclos.options].map((o) => Number(o.value));
checar("escolha de ciclos respeita o teto configurado (10)",
  Math.max(...opcoes) === 10 && opcoes.includes(10) && !opcoes.includes(16));

// Exportar: aviso com caminho e Abrir; registra em Meus Arquivos
selectCiclos.value = "1";
document.querySelector("[data-exportar-audio]").click();
await esperar(2500);
const aviso = document.querySelector("[data-aviso-central]");
checar("exportar exibe notificação de áudio salvo com caminho",
  aviso?.textContent.includes("Áudio salvo: Downloads/") &&
  aviso.textContent.includes(".mp3") &&
  aviso.textContent.includes("Meus Arquivos") &&
  registro.downloads.some((d) => d.nativo && d.nome.endsWith(".mp3")));
checar("aviso tem botão Abrir", Boolean(aviso?.querySelector("[data-aviso-acao]")));
aviso.querySelector("[data-aviso-acao]").click();
await esperar(300);
checar("Abrir toca o áudio em pop-up com Fechar",
  document.querySelector("[data-audio-popup] audio") &&
  document.querySelector("[data-audio-popup-fechar]"));
document.querySelector("[data-audio-popup-fechar]").click();

// Meus Arquivos: abas, busca, menu do áudio
checar("aba do rodapé é Meus Arquivos",
  document.querySelector("[data-aba='meus-arquivos']")?.getAttribute("aria-label") === "Meus Arquivos" &&
  !document.querySelector("[data-aba='meus-videos']"));
await ir("#/meus-arquivos", 900);
checar("Meus Arquivos abre na aba Áudios com exportados (nome, ritmo, variação)",
  document.querySelector(".meus-arquivos h2")?.textContent === "Meus Arquivos" &&
  document.querySelector("[data-arquivos-aba='audios']")?.classList.contains("ativo") &&
  !document.querySelector("[data-arquivos-painel='audios']").hidden &&
  document.querySelector("[data-arquivos-painel='videos']").hidden &&
  document.querySelectorAll("[data-audio-item]").length >= 2 &&
  document.querySelector("[data-arquivos-painel='audios']").textContent.includes("Jongo do Tamandaré"));
const busca = document.querySelector("[data-arquivos-busca]");
busca.value = "tamandare";
busca.dispatchEvent(new window.Event("input", { bubbles: true }));
await esperar(150);
const audiosVisiveis = [...document.querySelectorAll("[data-audio-item]")].filter((i) => !i.hidden);
checar("busca simples filtra os áudios", audiosVisiveis.length >= 1 &&
  audiosVisiveis.every((i) => i.dataset.busca.includes("tamandare")));
busca.value = "xyz-nada";
busca.dispatchEvent(new window.Event("input", { bubbles: true }));
await esperar(150);
checar("busca sem resultado avisa",
  [...document.querySelectorAll("[data-audio-item]")].every((i) => i.hidden) &&
  !document.querySelector("[data-arquivos-painel='audios'] [data-arquivos-sem-resultado]").hidden);
busca.value = "";
busca.dispatchEvent(new window.Event("input", { bubbles: true }));
await esperar(150);
// Menu do áudio semeado: ouvir, renomear, compartilhar, excluir
const itemAudio = [...document.querySelectorAll("[data-audio-item]")]
  .find((i) => i.textContent.includes("povaria-jongo-tamandare"));
itemAudio.querySelector("[data-audio-opcoes]").click();
await esperar(150);
const menuAudio = itemAudio.querySelector("[data-audio-menu]");
checar("menu do áudio: Ouvir, Renomear, Compartilhar, Excluir",
  !menuAudio.hidden &&
  menuAudio.textContent.includes("Ouvir") &&
  menuAudio.textContent.includes("Renomear") &&
  menuAudio.textContent.includes("Compartilhar") &&
  menuAudio.textContent.includes("Excluir"));
itemAudio.querySelector("[data-audio-ouvir]").click();
await esperar(250);
checar("Ouvir abre o tocador", Boolean(document.querySelector("[data-audio-popup] audio")));
document.querySelector("[data-audio-popup-fechar]").click();
itemAudio.querySelector("[data-audio-opcoes]").click();
itemAudio.querySelector("[data-audio-compartilhar]").click();
await esperar(400);
checar("Compartilhar usa a folha do Android (ponte nativa)",
  registro.downloads.some((d) => d.compartilhar && d.nome.endsWith(".mp3")));
itemAudio.querySelector("[data-audio-opcoes]").click();
itemAudio.querySelector("[data-audio-renomear]").click();
const campoNomeAudio = itemAudio.querySelector("[data-audio-nome-campo]");
campoNomeAudio.value = "Loop do Tamandaré";
itemAudio.querySelector("[data-audio-renomear-form]")
  .dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
await esperar(900);
checar("renomear áudio persiste e mantém a aba Áudios",
  document.body.textContent.includes("Loop do Tamandaré") &&
  document.querySelector("[data-arquivos-aba='audios']")?.classList.contains("ativo"));
// Aba Vídeos + busca
document.querySelector("[data-arquivos-aba='videos']").click();
await esperar(200);
checar("aba Vídeos mostra os vídeos gravados",
  !document.querySelector("[data-arquivos-painel='videos']").hidden &&
  document.querySelector("[data-arquivos-painel='audios']").hidden &&
  document.body.textContent.includes("Vídeo antigo"));
busca.value = "antigo";
busca.dispatchEvent(new window.Event("input", { bubbles: true }));
await esperar(150);
checar("busca também filtra os vídeos",
  [...document.querySelectorAll("[data-video-item]")].some((i) => !i.hidden));
busca.value = "";
busca.dispatchEvent(new window.Event("input", { bubbles: true }));
// Excluir áudio
document.querySelector("[data-arquivos-aba='audios']").click();
await esperar(200);
const itemRenomeado = [...document.querySelectorAll("[data-audio-item]")]
  .find((i) => i.textContent.includes("Loop do Tamandaré"));
itemRenomeado.querySelector("[data-audio-opcoes]").click();
itemRenomeado.querySelector("[data-audio-excluir]").click();
await esperar(150);
checar("excluir pede confirmação", !itemRenomeado.querySelector("[data-audio-confirmar]").hidden);
itemRenomeado.querySelector("[data-audio-excluir-confirmar]").click();
await esperar(900);
checar("áudio excluído da lista",
  ![...document.querySelectorAll("[data-audio-item]")]
    .some((i) => i.textContent.includes("Loop do Tamandaré")));
// Rota antiga continua funcionando
await ir("#/meus-videos", 700);
checar("rota antiga #/meus-videos abre Meus Arquivos",
  document.querySelector(".meus-arquivos h2")?.textContent === "Meus Arquivos");

// Ganho reforçado: faixa nativa baixa (pico 0,3) sai forte, sem clipar
await ir("#/ritmo/jongo", 1000);
document.querySelector("[data-adicionar-faixa]").click();
await esperar(250);
document.querySelector("[data-gravacao-iniciar]").click();
await esperar(900);
checar("gravação nativa chamada", registro.ponte.iniciar.length >= 1);
registro.contexto.currentTime += 5;
document.querySelector("[data-gravacao-iniciar]").click();
await esperar(700);
document.querySelector("[data-gravacao-nome] button[type='submit']").click();
await esperar(900);
const faixas = await lerFaixas();
const nova = faixas[faixas.length - 1];
let picoPcm = 0;
for (const v of nova.pcm) picoPcm = Math.max(picoPcm, Math.abs(v));
checar("ganho reforçado: pico 0,3 vira nível forte (≥0,8) sem clipar",
  picoPcm >= Math.round(0.8 * 32767) && picoPcm <= 32767);


// Bug v0.22: gravar de novo na mesma sessão, sem trocar microfone
const totalFaixasAntes = (await lerFaixas()).length;
let falharUmaVez = true;
const iniciarOriginal = window.PovariaGravacao.iniciar;
window.PovariaGravacao.iniciar = (...args) => {
  if (falharUmaVez) { falharUmaVez = false; return "erro:audio-record"; }
  return iniciarOriginal(...args);
};
document.querySelector("[data-adicionar-faixa]").click();
await esperar(200);
document.querySelector("[data-gravacao-iniciar]").click();
await esperar(1500);
checar("segunda faixa: ponte ocupada tenta de novo e grava",
  document.querySelector("[data-gravacao-iniciar]")?.dataset.estado === "gravando");
registro.contexto.currentTime += 5;
document.querySelector("[data-gravacao-iniciar]").click();
await esperar(700);
document.querySelector("[data-gravacao-nome] button[type='submit']").click();
await esperar(900);
checar("segunda faixa salva na mesma sessão",
  (await lerFaixas()).length === totalFaixasAntes + 1);
// Cancelar e gravar de novo também funciona
document.querySelector("[data-adicionar-faixa]").click();
await esperar(200);
document.querySelector("[data-gravacao-iniciar]").click();
await esperar(900);
document.querySelector("[data-gravacao-cancelar]").click();
await esperar(300);
document.querySelector("[data-adicionar-faixa]").click();
await esperar(200);
document.querySelector("[data-gravacao-iniciar]").click();
await esperar(900);
checar("após cancelar, gravar faixa de novo captura",
  document.querySelector("[data-gravacao-iniciar]")?.dataset.estado === "gravando");
registro.contexto.currentTime += 5;
document.querySelector("[data-gravacao-iniciar]").click();
await esperar(700);
document.querySelector("[data-gravacao-descartar]").click();
await esperar(300);

// Vídeo duas vezes seguidas (salvar, cancelar, salvar de novo)
async function gravarVideoUmaVez() {
  if (document.querySelector("[data-painel-acoes]")?.hidden) {
    document.querySelector("[data-painel-acoes-botao]").click();
    await esperar(150);
  }
  document.querySelector("[data-gravar-video]").click();
  await esperar(800);
  document.querySelector("[data-video-parar]").click();
  await esperar(400);
  registro.contexto.currentTime += 5;
  await esperar(600);
  return document.querySelector("[data-video-parar]")?.dataset.estado;
}
checar("vídeo 1: grava", (await gravarVideoUmaVez()) === "gravando");
document.querySelector("[data-video-parar]").click();
await esperar(1200);
checar("vídeo 1: etapa de ajuste abre", !document.querySelector("[data-video-ajuste]").hidden);
document.querySelector("[data-video-nome-form] button[type='submit']").click();
await esperar(6500);
checar("vídeo 1 salvo e painel fechou",
  document.querySelector("[data-video-painel]").hidden);
checar("vídeo 2: grava de novo após salvar", (await gravarVideoUmaVez()) === "gravando");
document.querySelector("[data-video-cancelar]").click();
await esperar(400);
checar("vídeo 3: grava de novo após cancelar", (await gravarVideoUmaVez()) === "gravando");
document.querySelector("[data-video-parar]").click();
await esperar(1200);
document.querySelector("[data-video-descartar]").click();
await esperar(400);

// Regressão: loop/luzes, slide de variações, Loja, sino
document.querySelector("[data-tocar]").click();
await esperar(700);
registro.contexto.currentTime += 1.1;
await esperar(300);
checar("loop toca e luz acende",
  document.querySelector("[data-tocar]")?.getAttribute("aria-label") === "Pausar" &&
  document.querySelectorAll(".luz-ciclo.acesa").length >= 1);
document.querySelector("[data-tocar]").click();
await esperar(200);
await ir("#/loja", 600);
checar("Loja abre", Boolean(document.querySelector("[data-loja-pagina]")));
checar("sino com contador", document.querySelector("#selo-notificacoes")?.textContent === "8");
checar("sem código vazado", !document.querySelector("#conteudo").textContent.includes("function ligarPlayer"));
checar("zero erros de JS", erros.length === 0);
if (erros.length) console.log("erros:", erros.slice(0, 5));

// Variação Regional (stems reais do reel, provisória)
await ir("#/ritmo/capoeira-angola", 1000);
checar("Regional entra no slide de variações da Capoeira",
  document.querySelector("[data-ritmo-pagina]")?.dataset.variacoesLista
    .endsWith("toque-sao-bento,regional") &&
  document.querySelectorAll("[data-variacao-ponto]").length === 5);
document.querySelector("[data-variacao-ponto='regional']").click();
await esperar(1000);
checar("Regional: 100 BPM, 4 canais reais (berimbau, atabaque, pandeiro, agogô)",
  window.location.hash === "#/ritmo/capoeira-angola/regional" &&
  document.querySelector("[data-variacao-nome]")?.textContent.includes("Regional") &&
  document.querySelector("[data-bpm-valor]")?.textContent === "100" &&
  document.querySelectorAll("[data-stem]").length === 4 &&
  [...document.querySelectorAll("[data-stem]")].every((c) =>
    (c.dataset.caminhoAudio || "").includes("capoeira-regional-")));
const fontesAntes = registro.fontes.length;
document.querySelector("[data-tocar]").click();
await esperar(900);
const fontesRegional = registro.fontes.slice(fontesAntes)
  .filter((f) => f.inicios.length);
checar("stems da Regional alinhados: 4 fontes, mesmo instante, loop de 4,8 s",
  fontesRegional.length === 4 &&
  new Set(fontesRegional.map((f) => f.inicios[0].quando)).size === 1 &&
  fontesRegional.every((f) => f.loop && Math.abs((f.loopEnd - f.loopStart) - 4.8) < 0.01));
document.querySelector("[data-tocar]").click();
await esperar(200);
await ir("#/ritmo-detalhes/capoeira-angola", 800);
checar("Detalhe do Ritmo: card Regional com crédito e provisório",
  document.body.textContent.includes("Regional") &&
  document.body.textContent.includes("André Hosoi (@hosoi_music)") &&
  document.body.textContent.includes("provisório"));
await ir("#/", 800);
const campoBusca = document.querySelector(".home-busca input, [data-busca] input, input[type='search']");
campoBusca.value = "regional";
campoBusca.dispatchEvent(new window.Event("input", { bubbles: true }));
await esperar(500);
checar("busca encontra a Capoeira pela variação Regional",
  document.querySelector("#conteudo").textContent.includes("Capoeira"));
await ir("#/instrumento/agogo", 800);
checar("Onde aparece do agogô inclui a Regional",
  document.body.textContent.includes("Onde aparece") &&
  document.body.textContent.includes("Regional"));
await ir("#/instrumento/berimbau", 800);
checar("Onde aparece do berimbau inclui a Regional",
  document.body.textContent.includes("Regional"));

// --- v0.24: bug "gravar de novo pula para salvar" + notificações ---
await ir("#/ritmo/jongo", 1000);
const faixasAntes24 = (await lerFaixas()).length;
document.querySelector("[data-adicionar-faixa]").click();
await esperar(200);
const botaoFaixa24 = document.querySelector("[data-gravacao-iniciar]");
botaoFaixa24.click();
// Toque a mais durante a preparação: ignorado, sem tela de salvar.
botaoFaixa24.click();
checar("toque duplo na preparação não pula para salvar",
  ["preparando", "gravando"].includes(botaoFaixa24.dataset.estado) &&
  document.querySelector("[data-gravacao-nome]").hidden);
await esperar(900);
checar("preparação termina gravando (contagem de 1 ciclo)",
  botaoFaixa24.dataset.estado === "gravando" &&
  document.querySelector("[data-gravacao-nome]").hidden);
// Parar ainda na contagem cancela, sem tela de salvar.
botaoFaixa24.click();
await esperar(300);
checar("parar na contagem cancela sem tela de salvar",
  botaoFaixa24.dataset.estado === "pronto" &&
  document.querySelector("[data-gravacao-nome]").hidden &&
  document.querySelector("[data-gravacao-status]").textContent.includes("Contagem cancelada") &&
  (await lerFaixas()).length === faixasAntes24);
// Gravar de novo na mesma sessão: conta, grava PCM real e salva.
botaoFaixa24.click();
await esperar(900);
registro.contexto.currentTime += 5;
botaoFaixa24.click();
await esperar(700);
checar("gravar de novo: tela de salvar só depois de gravar",
  botaoFaixa24.dataset.estado === "pendente" &&
  !document.querySelector("[data-gravacao-nome]").hidden);
document.querySelector("[data-gravacao-nome] button[type='submit']").click();
await esperar(900);
const faixas24 = await lerFaixas();
const ultima24 = faixas24[faixas24.length - 1];
let pico24 = 0;
for (const v of ultima24.pcm) pico24 = Math.max(pico24, Math.abs(v));
checar("segunda gravação salva com PCM real",
  faixas24.length === faixasAntes24 + 1 && ultima24.pcm.length > 0 && pico24 > 0);
// Captura nativa vazia: erro exato, sem tela de salvar.
const pararOriginal24 = window.PovariaGravacao.parar;
const bytesOriginal24 = window.PovariaGravacao.bytesCapturados;
window.PovariaGravacao.parar = () => "";
window.PovariaGravacao.bytesCapturados = () => "0";
window.PovariaGravacao.ultimoErro = () => "leitura:-3";
document.querySelector("[data-adicionar-faixa]").click();
await esperar(200);
botaoFaixa24.click();
await esperar(900);
registro.contexto.currentTime += 5;
botaoFaixa24.click();
await esperar(700);
checar("captura vazia mostra erro exato e não abre salvar",
  botaoFaixa24.dataset.estado === "pronto" &&
  document.querySelector("[data-gravacao-nome]").hidden &&
  document.querySelector("[data-gravacao-status]").textContent.includes("0 amostras") &&
  document.querySelector("[data-gravacao-status]").textContent.includes("leitura:-3"));
// Captura em silêncio absoluto: idem.
window.PovariaGravacao.parar = () => window.btoa("\0".repeat(48000 * 4));
window.PovariaGravacao.bytesCapturados = bytesOriginal24;
window.PovariaGravacao.ultimoErro = () => "";
botaoFaixa24.click();
await esperar(900);
registro.contexto.currentTime += 5;
botaoFaixa24.click();
await esperar(700);
checar("captura em silêncio mostra erro exato e não abre salvar",
  botaoFaixa24.dataset.estado === "pronto" &&
  document.querySelector("[data-gravacao-nome]").hidden &&
  document.querySelector("[data-gravacao-status]").textContent.includes("silêncio absoluto"));
window.PovariaGravacao.parar = pararOriginal24;
document.querySelector("[data-gravacao-cancelar]").click();
await esperar(300);
// Vídeo: parar na contagem cancela sem etapa de ajuste/salvar.
if (document.querySelector("[data-painel-acoes]")?.hidden) {
  document.querySelector("[data-painel-acoes-botao]").click();
  await esperar(150);
}
document.querySelector("[data-gravar-video]").click();
await esperar(800);
const botaoVideo24 = document.querySelector("[data-video-parar]");
botaoVideo24.click();
botaoVideo24.click(); // toque a mais na preparação: ignorado
await esperar(500);
checar("vídeo: preparação/contagem sem pular para salvar",
  botaoVideo24.dataset.estado === "gravando" &&
  document.querySelector("[data-video-ajuste]").hidden);
botaoVideo24.click();
await esperar(400);
checar("vídeo: parar na contagem cancela sem ajuste/salvar",
  document.querySelector("[data-video-painel]").hidden &&
  document.querySelector("[data-video-ajuste]").hidden);
// Notificações: excluir uma não deixa as outras vermelhas.
await ir("#/notificacoes", 800);
const itensNotif = () => [...document.querySelectorAll("[data-notificacao]")];
const totalNotif = itensNotif().length;
const eventoPonteiro = (tipo, x) => {
  const ev = new window.Event(tipo, { bubbles: true });
  ev.clientX = x; ev.clientY = 100; ev.pointerId = 1;
  return ev;
};
const primeiraNotif = itensNotif()[0];
primeiraNotif.dispatchEvent(eventoPonteiro("pointerdown", 320));
primeiraNotif.dispatchEvent(eventoPonteiro("pointermove", 120));
checar("arrasto mostra o vermelho só na notificação arrastada",
  primeiraNotif.classList.contains("arrastando") &&
  itensNotif().filter((i) => i.classList.contains("arrastando")).length === 1);
primeiraNotif.dispatchEvent(eventoPonteiro("pointerup", 120));
await esperar(600);
checar("excluir uma notificação: as outras voltam ao normal (sem vermelho)",
  itensNotif().length === totalNotif - 1 &&
  itensNotif().every((i) => !i.classList.contains("arrastando")) &&
  /\.notificacao-fundo \{[^}]*opacity: 0/.test(html) &&
  /\.notificacao\.arrastando \.notificacao-fundo \{ opacity: 1/.test(html) &&
  html.includes(".notificacao { background: var(--cartao); }"));
checar("card de notificação compacto no CSS (capa, padding, título, resumo)",
  html.includes(".notificacao-capa { width: 2.4rem; height: 2.4rem; }") &&
  /\.notificacao-conteudo \{[^}]*padding: 0\.45rem 0\.6rem/.test(html) &&
  html.includes(".notificacao-titulo { font-size: 0.92rem;") &&
  itensNotif()[0].querySelector(".notificacao-capa, .notificacao-titulo"));


// file:// sem worklet e ponte falhando: abre e cai para o caminho web
const erros2 = [];
const segundo = criarDom("file:///povaria-teste.html", { erros: erros2, worklet: false, ponte: "erro", tourFeito: true });
await esperar(900);
segundo.window.location.hash = "#/meus-arquivos";
await esperar(800);
checar("file:// Meus Arquivos abre sem worklet",
  segundo.document.querySelector(".meus-arquivos h2")?.textContent === "Meus Arquivos" &&
  erros2.length === 0);
if (erros2.length) console.log("erros2:", erros2.slice(0, 5));

console.log(`\n${ok} checagens OK, ${falhas.length} falhas`);
if (falhas.length) { console.log("FALHAS:", falhas); process.exit(1); }
process.exit(0);
