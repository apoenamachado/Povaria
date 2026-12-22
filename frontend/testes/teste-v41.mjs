// Teste executando o artefato final (povaria-teste.html) em jsdom,
// com WebAudio/getUserMedia e ponte nativa simulados: v0.41 —
// exemplos excluídos (só ritmos/variações reais), textos menores
// fora do mixer, Configurações nova com Permissões, botão de
// gravador e alto-falante na faixa adicionada, listas de áudios
// exportados compactas sem imagem, tags de instrumentos ocultas,
// Ajuda com campo de pergunta respondendo da base, Instrumentos
// em cards só com nome, Sobre com autor, Perfil estilo Instagram,
// Notificações compactas e splash abrindo e saindo.
// Regressão v0.40: Afro-brasileiros, card Autor/Tempo, busca na
// lupa, Termos, latência na 1ª gravação.
// Uso: node frontend/testes/teste-v41.mjs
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
      // Regional: MP3 de 116.397 bytes = ciclo de 4,800 s; Angola:
      // 340.461 bytes = ciclo de 14,1176 s (2 voltas a 68 BPM);
      // jongo: 4,004 s.
      const duracao = bytes.byteLength === 53613 ? 2.181818
        : bytes.byteLength === 116397 ? 4.8
        : bytes.byteLength === 340461 ? 14.117646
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











await semearFaixa();
const erros = [];
const { window, document, registro } = criarDom("https://povaria.teste/#/", { tourFeito: true, erros });
const ir = async (hash, espera = 500) => { window.location.hash = hash; await esperar(espera); };
const texto = () => document.querySelector("#conteudo").textContent;
const imgsMidia = () => [...document.querySelectorAll("img[data-midia]")].map((i) => i.dataset.midia);

// Splash: abre com logo, montagem e slogan, e sai sozinha
const splash = document.querySelector("[data-splash]");
verificar("splash presente ao abrir", !!splash);
verificar("splash com slogan", !!splash && splash.textContent.includes("A cultura popular se aprende tocando junto."));
verificar("splash com montagem dos 3 ritmos",
  !!splash && splash.querySelectorAll(".splash-montagem img").length === 3);
await esperarAte(() => !document.querySelector("[data-splash]"), "splash sair", 6000);
verificar("splash sai sozinha", !document.querySelector("[data-splash]"));

// Sem ritmos/variações de exemplo
const cards = [...document.querySelectorAll("[data-variacao-card]")];
verificar("Home só com 9 variações reais", cards.length === 9);
verificar("nenhuma variação com selo Exemplo na Home",
  cards.every((c) => !c.textContent.includes("Exemplo")));
for (const nome of ["Samba de Roda", "Coco", "Jongo Carioca", "Jongo Paulista",
                    "Toque Angola", "Cavalaria", "Iúna", "São Bento"]) {
  verificar(`Home sem ${nome}`, !texto().includes(nome));
}
for (const nome of ["Jongo do Tamandaré", "Regional", "Angola", "Congo de Ouro",
                    "Nagô", "Batá", "Ciranda", "Barravento", "Aguerê"]) {
  verificar(`Home com ${nome}`, texto().includes(nome));
}
verificar("Home com 3 ritmos", ["Jongo", "Capoeira", "Afro-brasileiros"]
  .every((n) => texto().includes(n)));

// Textos menores fora do mixer (CSS do artefato)
verificar("CSS com textos menores no geral", html.includes("body { font-size: 0.9rem; }"));
verificar("CSS mantendo tamanho na faixa do mixer",
  html.includes(".mixer .canal-sigla { font-size: 0.78rem; }"));

// Configurações nova + Permissões
await ir("#/configuracoes", 600);
const telaConfig = document.querySelector("#tela-configuracoes");
verificar("Configurações abre", !telaConfig.hidden);
const grupoPerm = telaConfig.querySelector("[data-config-grupo='permissões']");
verificar("tópico Permissões existe", !!grupoPerm
  && grupoPerm.textContent.includes("Permissões"));
for (const nome of ["Microfone", "Câmera", "Arquivos", "Notificações"]) {
  verificar(`Permissões explica ${nome}`, grupoPerm.textContent.includes(nome));
}
verificar("Permissões sem prometer notificação do sistema",
  grupoPerm.textContent.includes("não pede permissão"));
verificar("estado do microfone informado ou pergunta ao usar",
  /Permitido|Negado|Pergunta ao usar/.test(
    grupoPerm.querySelector("[data-permissao='microfone'] [data-permissao-estado]").textContent));

// Tela de Ritmo: gravador, tags ocultas, lista compacta
await ir("#/ritmo/jongo/jongo-do-tamandare", 900);
verificar("Tela de Ritmo Tamandaré abre", !!document.querySelector("[data-player]"));
verificar("tags de instrumentos ocultas no fim da tela",
  !document.querySelector("#conteudo .chips-instrumentos"));
await ir("#/ritmo-detalhes/jongo", 700);
verificar("Detalhe do Ritmo mantém instrumentos",
  !!document.querySelector("#conteudo .chips-instrumentos"));
await ir("#/ritmo/jongo/jongo-do-tamandare", 900);
document.querySelector("[data-adicionar-faixa]").click();
await esperar(300);
const modalLat = document.querySelector("[data-latencia-modal]");
if (modalLat && !modalLat.hidden) {
  modalLat.querySelector("[data-latencia-continuar]").click();
  await esperar(300);
}
const botaoGravar = document.querySelector("[data-gravacao-iniciar]");
await esperar(800);
verificar("faixa adicionada com ícone de alto-falante",
  !!document.querySelector("[data-icone-faixa-adicionada='alto-falante']"));
verificar("botão de gravar como gravador com ícone universal",
  !!botaoGravar && botaoGravar.classList.contains("botao-gravador")
  && !!botaoGravar.querySelector(".gravador-icone"));

// Faixa adicionada com alto-falante (semeada no IndexedDB)
await ir("#/meus-arquivos", 700);
verificar("Meus Arquivos abre", texto().includes("Meus Arquivos"));
const linhaAudio = document.querySelector(".audio-linha");
verificar("lista de áudios exportados compacta e sem imagem",
  !!linhaAudio && !linhaAudio.querySelector("img")
  && linhaAudio.textContent.includes("povaria-jongo-tamandare"));

// Ajuda com campo de pergunta respondendo da base
await ir("#/ajuda", 600);
const formAjuda = document.querySelector("[data-ajuda-ia-form]");
verificar("Ajuda com campo de pergunta", !!formAjuda);
verificar("Ajuda honesta: base do próprio app, offline",
  texto().includes("base") && texto().includes("offline"));
const campoPergunta = document.querySelector("[data-ajuda-ia-pergunta]");
campoPergunta.value = "como gravo uma faixa de áudio?";
formAjuda.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
await esperar(200);
const resposta = document.querySelector("[data-ajuda-ia-resposta]");
verificar("pergunta respondida da base de ajuda",
  !resposta.hidden && resposta.textContent.length > 40
  && /faixa/i.test(resposta.textContent));
campoPergunta.value = "xyzzy plover inexistente";
formAjuda.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
await esperar(200);
verificar("pergunta sem resposta sugere caminhos, sem inventar",
  resposta.textContent.includes("Não achei"));

// Instrumentos: cards só com nome
await ir("#/instrumentos", 700);
const cardsInst = [...document.querySelectorAll("[data-instrumento-card]")];
verificar("Instrumentos em grade de cards", cardsInst.length >= 14);
verificar("card de instrumento só com nome, sem descrição",
  cardsInst.every((c) => !c.querySelector("p") && c.querySelector("strong")));

// Sobre apresentável com autor
await ir("#/sobre", 700);
verificar("Sobre com foto do Apoena", imgsMidia().includes("midia/sobre/apoena.jpg"));
verificar("Sobre informa que Apoena Machado é o autor",
  texto().includes("Apoena Machado é o autor do Povaria"));
verificar("Sobre com slogan", texto().includes("A cultura popular se aprende tocando junto."));

// Perfil estilo Instagram com dados dele
await ir("#/perfil", 700);
verificar("Perfil com foto dele", imgsMidia().includes("midia/sobre/apoena.jpg"));
verificar("Perfil com @apoenamachado", texto().includes("apoenamachado"));
verificar("Perfil com nome e área", texto().includes("Apoena Machado")
  && texto().includes("produtor cultural"));
verificar("Perfil sem seguidores inventados", !/seguidores/i.test(texto()));

// Notificações compactas
await ir("#/notificacoes", 700);
verificar("Notificações abre", texto().includes("Notificações"));
verificar("Notificações sem imagens de ritmos excluídos",
  !imgsMidia().some((m) => m.includes("samba-de-roda") || m.includes("/coco")));

// Regressão v0.40: card Autor/Tempo, busca na lupa, Termos
await ir("#/ritmo/afro-brasileiros/congo-de-ouro", 900);
document.querySelector("li.canal[data-stem] [data-info-instrumento]").click();
await esperar(200);
const info = document.querySelector("li.canal[data-stem] [data-info]");
verificar("card Autor André Hosoi (regressão)",
  info.textContent.includes("André Hosoi (@hosoi_music)"));
await ir("#/", 700);
const caixaBusca = () => document.querySelector("[data-busca-caixa]");
verificar("busca oculta atrás da lupa (regressão)", !!caixaBusca() && caixaBusca().hidden);
await ir("#/termos", 600);
verificar("Termos Autoria do Áudio (regressão)",
  texto().includes("Autoria do Áudio exportado"));

// Versões v0.41 no topo
await ir("#/versoes", 600);
verificar("Versões com v0.41 no topo", texto().includes("v0.41-teste")
  && texto().indexOf("v0.41-teste") < texto().indexOf("v0.40-teste"));
verificar("sem erros de JS", erros.length === 0);
verificar("sem código vazado como texto",
  !texto().includes("function renderFicha") && !texto().includes("const __CATALOGO__"));

console.log(`\n${ok} checagens OK, ${falhas.length} falhas`);
if (falhas.length) { console.log("Falhas:", falhas.join(" | ")); process.exit(1); }
