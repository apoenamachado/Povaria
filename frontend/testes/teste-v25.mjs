// Teste executando o artefato final (povaria-teste.html) em jsdom,
// com WebAudio/getUserMedia/MediaRecorder e pontes nativas
// simuladas: v0.25 — gravar aguardando 1 ciclo e parar no fim do
// ciclo (faixa e vídeo), janelas por cima de vídeo/exportar,
// ícones no painel Ações, salvar/exportar em background com
// progresso e cancelar navegando para outra tela, Grid só cor,
// Slide hero com descrição, notificações opacas, Meus Arquivos
// valorizado, Configurações colapsáveis e padrões novos (Slide,
// vídeo 1 min, microfone do aparelho) sem sobrescrever escolha
// salva; regressão v0.24 (máquina de estados, gravações
// repetidas, Regional, Loja, luzes, Meus Arquivos).
// Uso: node frontend/testes/teste-v25.mjs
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

function criarDom(url, { tourFeito = false, erros = [], worklet = true, ponte = "ok", preferencias = {} } = {}) {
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
async function esperarAte(condicao, limiteMs = 8000) {
  const inicio = Date.now();
  while (Date.now() - inicio < limiteMs) {
    if (condicao()) return true;
    await esperar(150);
  }
  return condicao();
}

// Versões e Ajuda atualizadas
await ir("#/versoes", 400);
checar("Versões: 0.25 no topo",
  document.querySelector("[data-versao-atual]")?.textContent === "0.25-teste" &&
  document.querySelector("[data-versao-item] summary")?.textContent.includes("v0.25-teste") &&
  document.body.textContent.includes("segundo plano"));
await ir("#/ajuda/ritmos", 400);
checar("Ajuda Ritmos: parar no fim do ciclo, janela por cima e background",
  document.body.textContent.includes("aguarda o fim do ciclo atual") &&
  document.body.textContent.includes("janela de gravação por cima da tela") &&
  document.body.textContent.includes("segundo plano"));
await ir("#/ajuda/home", 400);
checar("Ajuda Home: grid só cor e slide streaming",
  document.body.textContent.includes("só de cor") &&
  document.body.textContent.includes("portal de streaming"));

// Padrões novos sem preferência salva: Slide na Home
await ir("#/", 700);
checar("padrão novo: Home abre em Slide (hero)",
  document.querySelector("#lista-ritmos-home .variacoes-slide") &&
  document.querySelector("[data-visualizacao='slide']")?.classList.contains("ativo"));
const cardSlide = document.querySelector("[data-grupo-ritmo='capoeira-angola'] .variacoes-slide .variacao-card");
checar("Slide hero: imagem em todo o card, título e descrição pequena",
  cardSlide?.querySelector(".variacao-capa img") &&
  cardSlide?.querySelector(".variacao-hero-texto .variacao-nome")?.textContent.includes("Angola") &&
  cardSlide?.querySelector(".variacao-descricao-slide")?.textContent.length > 5 &&
  /\.variacoes-slide \.variacao-card \{[^}]*aspect-ratio: 16 \/ 10/.test(html) &&
  html.includes("linear-gradient(transparent, rgba(20, 14, 10, 0.88)"));
// Grid só cor
document.querySelector("[data-visualizacao='grid']").click();
await esperar(600);
const cardGrid = document.querySelector("[data-grupo-ritmo='capoeira-angola'] .variacoes-grid .variacao-card");
checar("Grid só cor: sem imagem, título pequeno, sombra leve (CSS)",
  cardGrid && !cardGrid.querySelector("img") &&
  cardGrid.querySelector(".variacao-nome")?.textContent.includes("Angola") &&
  /\.variacoes-grid \.variacao-card \{[^}]*background: var\(--destaque\)/.test(html) &&
  /\.variacoes-grid \.variacao-card \{[^}]*box-shadow: 0 3px 10px/.test(html) &&
  html.includes("grid-template-columns: repeat(4, 1fr)"));
document.querySelector("[data-visualizacao='lista']").click();
await esperar(600);
checar("Lista continua: linhas simples",
  document.querySelector("#lista-ritmos-home .variacoes-lista .variacao-card"));
// Busca/favoritos regressão
const buscaHome = document.querySelector("#busca-home");
buscaHome.value = "iuna";
buscaHome.dispatchEvent(new window.Event("input", { bubbles: true }));
await esperar(200);
checar("busca por variação continua",
  [...document.querySelectorAll("#lista-ritmos-home [data-grupo-ritmo]")]
    .filter((g) => !g.hidden).map((g) => g.dataset.grupoRitmo).join() === "capoeira-angola");
buscaHome.value = "";
buscaHome.dispatchEvent(new window.Event("input", { bubbles: true }));

// Configurações: padrões novos + colapsáveis
await ir("#/configuracoes", 500);
checar("padrão novo: visualização Slide marcada nas Configurações",
  document.querySelector("[data-visualizacao-padrao='slide']")?.classList.contains("ativo"));
checar("padrão novo: tempo limite de vídeo 1 min",
  document.querySelector("[data-video-limite='60']")?.classList.contains("ativo"));
checar("padrão novo: microfone sempre do aparelho",
  document.querySelector("[data-microfone-modo='nativo']")?.classList.contains("ativo"));
const grupoAudio = document.querySelector("[data-config-grupo='áudio']");
const corpoAudio = grupoAudio.querySelector("[data-config-grupo-corpo]");
const botaoGrupoAudio = grupoAudio.querySelector("[data-config-grupo-botao]");
checar("grupos de configuração abertos de fábrica",
  corpoAudio.hidden === false && botaoGrupoAudio.getAttribute("aria-expanded") === "true" &&
  document.querySelectorAll("[data-config-grupo-botao]").length === 5);
botaoGrupoAudio.click();
await esperar(150);
checar("tocar no título oculta o grupo e guarda a escolha",
  corpoAudio.hidden === true &&
  botaoGrupoAudio.getAttribute("aria-expanded") === "false" &&
  window.localStorage.getItem("povaria:config-grupos-fechados").includes("áudio"));
botaoGrupoAudio.click();
await esperar(150);
checar("tocar de novo exibe o grupo", corpoAudio.hidden === false);

// Tela de Ritmo: ícones no painel Ações + janelas por cima
await ir("#/ritmo/jongo", 1000);
const painelAcoes = document.querySelector("[data-painel-acoes]");
checar("painel Ações oculto por padrão com dois ícones",
  painelAcoes.hidden === true &&
  painelAcoes.querySelector("[data-gravar-video] svg") &&
  painelAcoes.querySelector("[data-exportar-audio] svg") &&
  painelAcoes.querySelector("[data-gravar-video]").getAttribute("aria-label") === "Gravar vídeo" &&
  painelAcoes.querySelector("[data-exportar-audio]").getAttribute("aria-label") === "Exportar Áudio");
document.querySelector("[data-painel-acoes-botao]").click();
await esperar(200);
document.querySelector("[data-exportar-audio]").click();
await esperar(200);
const modalExportar = document.querySelector("[data-exportar-modal]");
checar("Exportar abre janela por cima com ciclos, explicação e Salvar",
  modalExportar.hidden === false &&
  modalExportar.querySelector("[data-exportar-ciclos]") &&
  modalExportar.textContent.includes("segundo plano") &&
  modalExportar.querySelector("[data-exportar-salvar]")?.textContent === "Salvar");
document.querySelector("[data-exportar-fechar]").click();
await esperar(150);
checar("fechar a janela de exportar", modalExportar.hidden === true);

// Exportar em background: progresso, navegar para outra tela, concluir
document.querySelector("[data-exportar-audio]").click();
await esperar(150);
document.querySelector("[data-exportar-ciclos]").value = "2";
document.querySelector("[data-exportar-salvar]").click();
await esperar(120);
const avisoProgresso = document.querySelector("[data-aviso-progresso]");
checar("exportar fecha a janela e mostra aviso com progresso e cancelar",
  modalExportar.hidden === true && avisoProgresso &&
  avisoProgresso.querySelector("[data-aviso-progresso-barra]") &&
  avisoProgresso.querySelector("[data-aviso-cancelar]"));
await ir("#/ritmos", 500);
checar("navegar durante a exportação não cancela (aviso continua)",
  Boolean(document.querySelector("[data-aviso-central]")));
const exportou = await esperarAte(() =>
  document.querySelector("[data-aviso-central]")?.textContent.includes("Áudio salvo: Downloads/"), 12000);
checar("exportação conclui em background com caminho e Abrir",
  exportou &&
  registro.downloads.some((d) => d.nativo && d.nome.endsWith(".mp3")) &&
  document.querySelector("[data-aviso-acao]"));
document.querySelector("[data-aviso-acao]").click();
await esperar(300);
checar("Abrir toca o áudio exportado", Boolean(document.querySelector("[data-audio-popup] audio")));
document.querySelector("[data-audio-popup-fechar]").click();

// Exportar e cancelar pelo aviso
await ir("#/ritmo/jongo", 1000);
document.querySelector("[data-painel-acoes-botao]").click();
await esperar(150);
document.querySelector("[data-exportar-audio]").click();
await esperar(150);
document.querySelector("[data-exportar-ciclos]").value = "30";
const downloadsAntes = registro.downloads.length;
document.querySelector("[data-exportar-salvar]").click();
await esperar(250);
document.querySelector("[data-aviso-cancelar]")?.click();
const cancelouExport = await esperarAte(() =>
  document.querySelector("[data-aviso-central]")?.textContent.includes("Exportação cancelada"), 12000);
checar("cancelar a exportação pelo aviso não salva arquivo",
  cancelouExport && registro.downloads.length === downloadsAntes);

// Faixa: conta 1 ciclo, grava, parar aguarda o fim do ciclo
const faixasAntes = (await lerFaixas()).length;
document.querySelector("[data-adicionar-faixa]").click();
await esperar(200);
const botaoFaixa = document.querySelector("[data-gravacao-iniciar]");
botaoFaixa.click();
botaoFaixa.click(); // toque a mais na preparação: ignorado (v0.24)
await esperar(900);
checar("faixa: contagem de 1 ciclo antes de gravar de verdade",
  botaoFaixa.dataset.estado === "gravando" &&
  document.querySelector("[data-gravacao-nome]").hidden);
registro.contexto.currentTime += 5;
await esperar(300);
botaoFaixa.click(); // Parar: aguarda o fim do ciclo atual
await esperar(200);
checar("faixa: parar mostra Parando no fim do ciclo, sem salvar ainda",
  botaoFaixa.dataset.estado === "parando" &&
  botaoFaixa.textContent.includes("Parando no fim do ciclo") &&
  document.querySelector("[data-gravacao-nome]").hidden);
botaoFaixa.click(); // toque a mais na espera: ignorado
const faixaPronta = await esperarAte(() =>
  botaoFaixa.dataset.estado === "pendente" &&
  !document.querySelector("[data-gravacao-nome]").hidden, 7000);
checar("faixa: encerra sozinha no fim do ciclo e abre salvar", faixaPronta);
document.querySelector("[data-gravacao-nome] button[type='submit']").click();
await esperar(900);
const faixasDepois = await lerFaixas();
let picoFaixa = 0;
for (const v of faixasDepois[faixasDepois.length - 1].pcm) picoFaixa = Math.max(picoFaixa, Math.abs(v));
checar("faixa salva com PCM real", faixasDepois.length === faixasAntes + 1 && picoFaixa > 0);
// Gravar de novo na mesma sessão (regressão v0.24) + parar na contagem cancela
document.querySelector("[data-adicionar-faixa]").click();
await esperar(200);
botaoFaixa.click();
await esperar(900);
botaoFaixa.click(); // ainda na contagem (ctx não avançou): cancela
await esperar(300);
checar("parar na contagem cancela sem salvar (regressão)",
  botaoFaixa.dataset.estado === "pronto" &&
  document.querySelector("[data-gravacao-nome]").hidden);

// Vídeo: janela por cima, conta 1 ciclo, parar no fim do ciclo
if (document.querySelector("[data-painel-acoes]")?.hidden) {
  document.querySelector("[data-painel-acoes-botao]").click();
  await esperar(150);
}
document.querySelector("[data-gravar-video]").click();
await esperar(800);
const modalVideo = document.querySelector("[data-video-modal]");
const botaoVideo = document.querySelector("[data-video-parar]");
checar("vídeo abre em janela por cima com a câmera",
  modalVideo.hidden === false &&
  modalVideo.querySelector("[data-video-painel]").hidden === false &&
  botaoVideo.dataset.estado === "pronto");
botaoVideo.click();
await esperar(500);
checar("vídeo: contagem de 1 ciclo antes de gravar",
  botaoVideo.dataset.estado === "gravando" &&
  document.querySelector("[data-video-ajuste]").hidden);
registro.contexto.currentTime += 5;
await esperar(600);
botaoVideo.click(); // Parar: aguarda o fim do ciclo
await esperar(200);
checar("vídeo: parar aguarda o fim do ciclo",
  botaoVideo.dataset.estado === "parando" &&
  botaoVideo.textContent.includes("Parando no fim do ciclo") &&
  document.querySelector("[data-video-ajuste]").hidden);
const ajusteAbriu = await esperarAte(() =>
  !document.querySelector("[data-video-ajuste]").hidden, 7000);
checar("vídeo: encerra sozinho no fim do ciclo e abre o ajuste", ajusteAbriu);

// Salvar vídeo em background: navegar durante o salvamento
document.querySelector("[data-video-nome-form] button[type='submit']").click();
await esperar(200);
checar("salvar fecha a janela e mostra progresso com cancelar",
  modalVideo.hidden === true &&
  document.querySelector("[data-aviso-progresso] [data-aviso-progresso-barra]") &&
  document.querySelector("[data-aviso-cancelar]"));
await ir("#/meus-arquivos", 600);
const videoSalvo = await esperarAte(() =>
  document.querySelector("[data-aviso-central]")?.textContent.includes("salvo em Meus Arquivos"), 15000);
checar("vídeo salva em background mesmo navegando para outra tela", videoSalvo);
document.querySelector("[data-arquivos-aba='videos']").click();
await esperar(300);
checar("vídeo salvo aparece em Meus Arquivos",
  document.querySelectorAll("[data-video-item]").length >= 2);

// Meus Arquivos valorizado
checar("Meus Arquivos: resumo e contagens nas abas",
  document.querySelector(".arquivos-resumo")?.textContent.includes("guardados neste aparelho") &&
  /Áudios \(\d+\)/.test(document.querySelector("[data-arquivos-aba='audios']").textContent) &&
  /Vídeos \(\d+\)/.test(document.querySelector("[data-arquivos-aba='videos']").textContent));
const itemVideo = document.querySelector("[data-video-item]");
checar("card de vídeo: capa com duração e play, nome, ritmo/variação e data",
  itemVideo.querySelector(".arquivo-capa .arquivo-duracao") &&
  itemVideo.querySelector(".arquivo-play") &&
  itemVideo.querySelector("[data-video-nome]") &&
  itemVideo.querySelector(".arquivo-meta") &&
  itemVideo.querySelector(".arquivo-meta2"));
document.querySelector("[data-arquivos-aba='audios']").click();
await esperar(250);
const itemAudio = document.querySelector("[data-audio-item]");
checar("card de áudio: capa, duração, nome, ritmo/variação e data/ciclos",
  itemAudio.querySelector(".arquivo-capa-audio") &&
  itemAudio.querySelector("[data-audio-nome]") &&
  itemAudio.querySelector(".arquivo-meta")?.textContent.includes("Jongo"));
const busca = document.querySelector("[data-arquivos-busca]");
busca.value = "tamandare";
busca.dispatchEvent(new window.Event("input", { bubbles: true }));
await esperar(150);
checar("busca de Meus Arquivos continua",
  [...document.querySelectorAll("[data-audio-item]")].some((i) => !i.hidden));
busca.value = "";
busca.dispatchEvent(new window.Event("input", { bubbles: true }));

// Notificações opacas
await ir("#/notificacoes", 800);
const itensNotif = [...document.querySelectorAll("[data-notificacao]")];
checar("notificações opacas no CSS (sem opacity de marca d'água)",
  itensNotif.length > 0 &&
  /\.notificacao-conteudo,\s*\.notificacao\.vista \.notificacao-conteudo,\s*\.notificacao\.nao-vista \.notificacao-conteudo \{\s*opacity: 1; background: var\(--cartao\);/.test(html));
// Excluir uma não deixa as outras vermelhas (regressão v0.24)
const eventoPonteiro = (tipo, x) => {
  const ev = new window.Event(tipo, { bubbles: true });
  ev.clientX = x; ev.clientY = 100; ev.pointerId = 1;
  return ev;
};
const totalNotif = itensNotif.length;
itensNotif[0].dispatchEvent(eventoPonteiro("pointerdown", 320));
itensNotif[0].dispatchEvent(eventoPonteiro("pointermove", 120));
itensNotif[0].dispatchEvent(eventoPonteiro("pointerup", 120));
await esperar(600);
checar("excluir notificação: outras normais (regressão)",
  document.querySelectorAll("[data-notificacao]").length === totalNotif - 1 &&
  [...document.querySelectorAll("[data-notificacao]")].every((i) => !i.classList.contains("arrastando")));

// Regressão: loop/luzes, Regional, Loja, sino
await ir("#/ritmo/capoeira-angola/regional", 1000);
checar("Regional continua: 100 BPM e 4 canais",
  document.querySelector("[data-bpm-valor]")?.textContent === "100" &&
  document.querySelectorAll("[data-stem]").length === 4);
document.querySelector("[data-tocar]").click();
await esperar(800);
registro.contexto.currentTime += 1.1;
await esperar(300);
checar("loop toca e luz acende",
  document.querySelector("[data-tocar]")?.getAttribute("aria-label") === "Pausar" &&
  document.querySelectorAll(".luz-ciclo.acesa").length >= 1);
document.querySelector("[data-tocar]").click();
await esperar(200);
await ir("#/loja", 600);
checar("Loja abre", Boolean(document.querySelector("[data-loja-pagina]")));
checar("sem código vazado", !document.querySelector("#conteudo").textContent.includes("function ligarPlayer"));
checar("zero erros de JS", erros.length === 0);
if (erros.length) console.log("erros:", erros.slice(0, 5));

// Preferência já salva não é sobrescrita pelos padrões novos
const erros2 = [];
const segundo = criarDom("https://povaria.local/", {
  erros: erros2, tourFeito: true,
  preferencias: {
    "povaria:visualizacaoPadrao": "lista",
    "povaria:visualizacao": "lista",
    "povaria:video-limite-segundos": "120",
    "povaria:microfone-modo": "conectado",
  },
});
await esperar(900);
checar("escolha salva vale: Home em Lista, não Slide",
  Boolean(segundo.document.querySelector("#lista-ritmos-home .variacoes-lista")));
segundo.window.location.hash = "#/configuracoes";
await esperar(600);
checar("escolha salva vale: vídeo 2 min e microfone conectado",
  segundo.document.querySelector("[data-video-limite='120']")?.classList.contains("ativo") &&
  segundo.document.querySelector("[data-microfone-modo='conectado']")?.classList.contains("ativo") &&
  segundo.document.querySelector("[data-visualizacao-padrao='lista']")?.classList.contains("ativo"));
checar("zero erros de JS no segundo aparelho simulado", erros2.length === 0);
if (erros2.length) console.log("erros2:", erros2.slice(0, 5));

console.log(`\n${ok} checagens OK, ${falhas.length} falhas`);
if (falhas.length) { console.log("FALHAS:", falhas); process.exit(1); }
process.exit(0);
