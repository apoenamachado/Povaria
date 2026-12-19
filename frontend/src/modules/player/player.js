// Player do loop como mixer compacto: canais com ícone + sigla de 3
// letras do instrumento (sem o nome, para os sliders ficarem
// alinhados e sempre do mesmo tamanho), slider e botão de silenciar.
// Tocar no ícone/sigla abre, logo abaixo, nome, descrição e link para
// o detalhe do instrumento. BPM visível e ajustável.
// Aprender/Comprar NÃO aparecem aqui — só no detalhe do instrumento.
//
// Motor de áudio (v0.8): relógio único via WebAudio. Os stems são
// decodificados para AudioBuffer, aparados para a duração exata do
// ciclo e tocados como AudioBufferSourceNode em loop, todos
// agendados no MESMO instante (start(when) comum). Mute/volume é só
// GainNode — nunca pausa, reinicia ou mexe na fonte —, então nenhum
// instrumento volta fora do tempo e não há gap entre ciclos (o
// padding do MP3 é cortado no aparo para o ciclo). BPM muda o
// playbackRate de todas as fontes juntas, com a âncora de posição
// recalculada para o alinhamento se manter.
//
// Gravação (v0.8): "Adicionar faixa de áudio" grava pelo microfone
// ouvindo o loop, começando alinhado ao início do próximo ciclo,
// aparado para ciclos inteiros e salvo no aparelho (IndexedDB)
// como novo canal do mixer, com nome definido pela pessoa.

import {
  ajusteInicialAudioMs,
  ciclosMaximosExportar,
  cameraVideo,
  volumeEntradaAudio,
  volumeEntradaVideo,
  ajusteInicialVideoMs,
  RESOLUCOES_VIDEO,
  espelharVideo,
  formatoCompartilhamentoVideo,
  resolucaoVideo,
  loopAtivoNovasFaixas,
  exibirAjusteFino,
  passoAjusteFinoAudioMs,
  passoAjusteFinoVideoMs,
  URL_MIDIA,
} from "../../shared/config.js";
import { avisar, avisarProgresso } from "../../shared/avisos.js";
import { db } from "../../shared/db.js";
import { icone, iconeInstrumento } from "../../shared/icones.js";
import {
  audioComMicrofoneEscolhido,
  cancelarGravacaoNativa,
  diagnosticoGravacaoNativa,
  gravacaoNativaDisponivel,
  iniciarGravacaoNativa,
  pararGravacaoNativa,
  pedirPermissaoGravacaoNativa,
} from "../../shared/microfone.js";
import { esc, lista, normalizarCaminhoMidia, porSlug, registrarEstadoLoop, slugDe } from "../../shared/util.js";
import { midiaImportada } from "../desenvolvedor/desenvolvedor.js";
import {
  adicionarAudio,
  adicionarVideo,
  abrirPopupAudio,
  baixarArquivo,
  formatarDuracao,
  lerAudios,
  lerVideos,
  ligarListaAudios,
  ligarListaVideos,
  limiteVideoSegundos,
  nomeArquivoSeguro,
  renderListaAudios,
  renderListaVideos,
} from "../videos/videos.js";

export function stemsDoLoop(catalogo, loop) {
  return lista(catalogo?.stems || catalogo?.instrumentos_do_loop)
    .filter((stem) => slugDe(stem.loop) === loop.slug)
    .sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0));
}

export function siglaInstrumento(nome) {
  const limpo = String(nome || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z]/g, "");
  return (limpo.slice(0, 3) || "INS").toUpperCase();
}

function linhaCanal({ indice, nome, imagem, slugInstrumento, caminhoAudio, nivel, faixaId }) {
  return `
        <li class="canal" data-stem="${indice}"${caminhoAudio ? ` data-caminho-audio="${esc(caminhoAudio)}"` : ""}${faixaId ? ` data-faixa-id="${esc(faixaId)}"` : ""}>
          <button type="button" class="canal-identidade" data-info-instrumento
                  aria-expanded="false" aria-label="Ver ${esc(nome)}">
            <span class="canal-icone">${
              imagem
                ? `<img data-midia="${esc(imagem)}" alt="" loading="lazy"><span data-midia-aviso hidden></span>`
                : iconeInstrumento(slugInstrumento, nome)
            }</span>
            <span class="canal-sigla" aria-hidden="true">${esc(siglaInstrumento(nome))}</span>
          </button>
          <span class="aviso-canal" data-aviso-canal hidden>sem áudio</span>
          <input type="range" class="canal-slider" min="0" max="1" step="0.01"
                 value="${nivel}" data-nivel aria-label="Nível de ${esc(nome)}">
          <button type="button" class="canal-mudo" data-mudo aria-pressed="false"
                  aria-label="Silenciar ${esc(nome)}">${icone("som")}</button>
          <div class="canal-info" data-info hidden>
            <strong>${esc(nome)}</strong>
            <span data-info-extra></span>
          </div>
        </li>`;
}

export function renderPlayer(catalogo, loop, variacao = null) {
  const instrumentos = porSlug(catalogo?.instrumentos);
  const stems = stemsDoLoop(catalogo, loop);
  const bpm = Number(loop.andamento_bpm) || 100;
  const ritmoSlug = slugDe(loop.ritmo) || "";
  const ritmo = porSlug(catalogo?.ritmos).get(ritmoSlug);
  const ritmoNome = ritmo?.nome || ritmoSlug;
  const capaRitmo = ritmo?.imagem_capa || ritmo?.imagem || "";

  const canais = stems
    .map((stem, indice) => {
      const instrumento = instrumentos.get(slugDe(stem.instrumento));
      const nome = instrumento?.nome || slugDe(stem.instrumento) || "Instrumento";
      const audio = stem.audio_stem || stem.audio;
      const nivel = Math.min(1, Math.max(0, Number(stem.volume_padrao ?? 1)));
      return linhaCanal({
        indice,
        nome,
        imagem: instrumento?.imagem,
        slugInstrumento: instrumento?.slug,
        caminhoAudio: audio ? normalizarCaminhoMidia(audio) : null,
        nivel,
      }).replace(
        "<span data-info-extra></span>",
        `${instrumento?.descricao ? `<p>${esc(instrumento.descricao)}</p>` : ""}${
          instrumento
            ? `<a href="#/instrumento/${encodeURIComponent(instrumento.slug)}">Detalhes do instrumento ›</a>`
            : ""
        }`,
      );
    })
    .join("");

  const mix = loop.audio_referencia || loop.audio;
  const canaisHtml = stems.length
    ? `<ul class="mixer" data-mixer>${canais}</ul>`
    : mix
      ? `<ul class="mixer" data-mixer>${linhaCanal({
          indice: 0,
          nome: "Loop",
          slugInstrumento: null,
          caminhoAudio: normalizarCaminhoMidia(mix),
          nivel: 1,
        })}</ul>`
      : `<p class="aviso">Loop ainda sem áudio.</p>`;

  // Bloco do loop/mixer e painel Ações em cartões DISTINTOS
  // (v0.14); desde a v0.22 o painel Ações (Gravar vídeo, Exportar
  // Áudio, vídeos e áudios deste loop) fica OCULTO por padrão e
  // abre ao clicar, para a Tela de Ritmo ficar mais limpa.
  const maxCiclos = ciclosMaximosExportar();
  const opcoesCiclos = [1, 2, 4, 8, 16, 30]
    .filter((n) => n <= maxCiclos);
  if (!opcoesCiclos.includes(maxCiclos)) opcoesCiclos.push(maxCiclos);
  const padraoCiclos = opcoesCiclos.includes(4) ? 4 : maxCiclos;
  const opcoesCiclosHtml = opcoesCiclos.map((n) =>
    `<option value="${n}"${n === padraoCiclos ? " selected" : ""}>${n} ${n === 1 ? "ciclo" : "ciclos"}</option>`,
  ).join("");
  return `
    <section class="player" data-player data-bpm-original="${bpm}"
             data-loop="${esc(loop.slug)}" data-ritmo="${esc(ritmoSlug)}"
             data-ritmo-nome="${esc(ritmoNome)}" data-capa-ritmo="${esc(capaRitmo)}"
             data-variacao="${esc(variacao?.slug || slugDe(loop.variacao) || "")}"
             data-variacao-nome="${esc(variacao?.nome || "")}">
     <div class="bloco-loop" data-bloco-loop>
      <div class="player-topo">
        <button type="button" class="botao-tocar" data-tocar aria-label="Tocar">${icone("tocar")}</button>
        <div class="contador-ciclo-caixa">
          <div class="luzes-ciclo" data-luzes-ciclo role="img"
               aria-label="Contador de ciclos: parado">
            <span class="luz-ciclo" data-luz-ciclo></span>
            <span class="luz-ciclo" data-luz-ciclo></span>
            <span class="luz-ciclo" data-luz-ciclo></span>
            <span class="luz-ciclo" data-luz-ciclo></span>
          </div>
          <span class="contador-ciclos-total" data-contador-ciclos-total
                role="status" aria-label="Total de ciclos completos: 0">Ciclos: 0</span>
        </div>
        <div class="bpm" role="group" aria-label="BPM">
          <button type="button" class="bpm-botao" data-bpm-menos aria-label="Diminuir BPM">−</button>
          <span class="bpm-valor"><strong data-bpm-valor>${bpm}</strong><small>BPM</small></span>
          <button type="button" class="bpm-botao" data-bpm-mais aria-label="Aumentar BPM">+</button>
        </div>
      </div>
      ${canaisHtml}
      <div class="gravacao">
        <button type="button" class="botao-adicionar-faixa" data-adicionar-faixa>
          <span aria-hidden="true">＋</span> Adicionar faixa de áudio
        </button>
        <div class="gravacao-painel" data-gravacao-painel hidden>
          <p class="gravacao-aviso">🎧 Use fone de ouvido para gravar ouvindo o loop sem microfonia.</p>
          <p class="contagem-ciclo" data-gravacao-contagem role="status" hidden></p>
          <p class="gravacao-status" data-gravacao-status role="status">Toque em Gravar: conto 1 ciclo e começo alinhado.</p>
          <div class="gravacao-acoes">
            <button type="button" class="botao-gravar-iniciar" data-gravacao-iniciar data-gravacao-parar data-estado="pronto" aria-label="Gravar faixa de áudio"><span aria-hidden="true">●</span> Gravar</button>
            <button type="button" class="botao-gravar-cancelar" data-gravacao-cancelar>Cancelar</button>
          </div>
          <form class="gravacao-nome" data-gravacao-nome hidden>
            <label>Nome da faixa
              <input type="text" data-gravacao-nome-campo maxlength="60" autocomplete="off">
            </label>
            <div class="gravacao-acoes">
              <button type="submit" class="botao-gravar-salvar">Salvar</button>
              <button type="button" class="botao-gravar-descartar" data-gravacao-descartar>Descartar</button>
            </div>
          </form>
        </div>
      </div>
     </div>
     <div class="bloco-acoes" data-bloco-acoes>
      <button type="button" class="botao-painel-acoes" data-painel-acoes-botao
              aria-expanded="false" aria-controls="painel-acoes-${esc(loop.slug)}">
        <span>Ações</span><span aria-hidden="true" data-painel-acoes-seta>▸</span>
      </button>
      <div class="painel-acoes-conteudo" id="painel-acoes-${esc(loop.slug)}"
           data-painel-acoes hidden>
      <div class="acoes-icones" role="group" aria-label="Gravar vídeo e exportar áudio">
        <button type="button" class="botao-acao-icone" data-gravar-video
                aria-label="Gravar vídeo" title="Gravar vídeo">
          ${icone("video")}<span class="sr-only">Gravar vídeo</span>
        </button>
        <button type="button" class="botao-acao-icone" data-exportar-audio
                aria-label="Exportar Áudio" title="Exportar Áudio">
          ${icone("baixar")}<span class="sr-only">Exportar Áudio</span>
        </button>
      </div>
      <div class="videos-do-ritmo" data-videos-ritmo hidden>
        <h3 class="secao-titulo">Meus vídeos deste ritmo</h3>
        <div data-videos-ritmo-lista></div>
      </div>
      <div class="audios-do-loop" data-audios-loop hidden>
        <h3 class="secao-titulo">Áudios exportados deste loop</h3>
        <div data-audios-loop-lista></div>
      </div>
      </div>
     </div>
     <div class="janela-modal" data-video-modal hidden>
       <div class="janela-modal-caixa" role="dialog" aria-modal="true"
            aria-label="Gravar vídeo">
         <div class="janela-modal-cabeca">
           <strong>Gravar vídeo</strong>
           <button type="button" class="janela-modal-fechar" data-video-fechar
                   aria-label="Fechar janela de vídeo">✕</button>
         </div>
         <div class="gravacao-painel" data-video-painel hidden>
          <p class="gravacao-aviso">🎧 Use fone de ouvido para gravar ouvindo o loop sem microfonia.</p>
          <div class="video-palco-gravacao">
            <video class="video-previa" data-video-previa autoplay muted playsinline hidden></video>
            <p class="video-tempo" data-video-tempo role="timer" hidden>0:00</p>
            <p class="contagem-ciclo" data-video-contagem role="status" hidden></p>
          </div>
          <p class="gravacao-status" data-video-status role="status">Confira o enquadramento e toque em Gravar: conto 1 ciclo e começo.</p>
          <div class="gravacao-acoes">
            <button type="button" class="botao-gravar-iniciar" data-video-iniciar data-video-parar data-estado="pronto" aria-label="Gravar vídeo"><span aria-hidden="true">●</span> Gravar</button>
            <button type="button" class="botao-gravar-cancelar" data-video-cancelar>Cancelar</button>
          </div>
          <div class="video-ajuste" data-video-ajuste hidden>
            <h3 class="video-ajuste-titulo">Ajuste o áudio de vídeo</h3>
            <p class="meta">Ouça o preview e desloque o áudio do loop
            em relação ao vídeo, no passo do Ajuste fino de vídeo
            das Configurações. O deslocamento é aplicado na mixagem
            final, ao salvar.</p>
            <video class="video-previa" data-video-ajuste-previa controls playsinline></video>
            <div class="faixa-ajuste">
              <span>Ajuste fino: <strong data-video-ajuste-valor>0 ms</strong> <span class="meta" data-ciclo-ms>(Ciclo: — ms)</span></span>
              <span class="faixa-ajuste-botoes">
                <button type="button" data-video-ajuste-menos aria-label="Adiantar o áudio do loop">−${passoAjusteFinoVideoMs()} ms</button>
                <button type="button" data-video-ajuste-mais aria-label="Atrasar o áudio do loop">+${passoAjusteFinoVideoMs()} ms</button>
                <button type="button" data-video-ajuste-zerar>Zerar</button>
              </span>
              <span class="meta">Negativo adianta o loop; positivo atrasa. Toque no preview para ouvir com o ajuste.</span>
            </div>
            <form class="gravacao-nome" data-video-nome-form>
              <label>Nome do vídeo
                <input type="text" data-video-nome-campo maxlength="60" autocomplete="off">
              </label>
              <div class="gravacao-acoes">
                <button type="submit" class="botao-gravar-salvar">Salvar</button>
                <button type="button" class="botao-gravar-descartar" data-video-descartar>Descartar</button>
              </div>
            </form>
          </div>
         </div>
       </div>
     </div>
     <div class="janela-modal" data-exportar-modal hidden>
       <div class="janela-modal-caixa" role="dialog" aria-modal="true"
            aria-label="Exportar Áudio">
         <div class="janela-modal-cabeca">
           <strong>Exportar Áudio</strong>
           <button type="button" class="janela-modal-fechar" data-exportar-fechar
                   aria-label="Fechar janela de exportar áudio">✕</button>
         </div>
         <p class="meta exportar-explicacao">O loop mixado — canais ativos,
         volumes, mudo, BPM atual e suas faixas gravadas — vira um arquivo
         MP3 (128 kbps), salvo em Downloads e registrado em Meus Arquivos.
         A exportação roda em segundo plano: você pode continuar usando
         o app enquanto ela termina.</p>
         <div class="exportar-opcoes">
          <label for="exportar-ciclos-${esc(loop.slug)}">Ciclos do loop</label>
          <select id="exportar-ciclos-${esc(loop.slug)}" data-exportar-ciclos
                  data-ciclos-maximos="${maxCiclos}">
            ${opcoesCiclosHtml}
          </select>
          <span class="meta">Máximo de ${maxCiclos} ciclos (Configurações).</span>
         </div>
         <p class="exportar-status" data-exportar-status role="status"></p>
         <div class="gravacao-acoes">
           <button type="button" class="botao-gravar-salvar" data-exportar-salvar>Salvar</button>
           <button type="button" class="botao-gravar-cancelar" data-exportar-cancelar>Cancelar</button>
         </div>
       </div>
     </div>
    </section>`;
}

// ---------------------------------------------------------------------------
// Motor de loop com relógio único (WebAudio)
// ---------------------------------------------------------------------------

let contextoCompartilhado = null;

// Streams de câmera/microfone abertas pelo player (faixa e vídeo).
// A entrada na Tela de Ritmo solta qualquer resíduo da visita
// anterior (v0.30): nenhuma stream antiga continua viva segurando
// câmera/microfone, mesmo se algum caminho de saída falhar.
const streamsMidiaVivas = new Set();
function acompanharStream(stream) {
  if (stream) streamsMidiaVivas.add(stream);
  return stream;
}
function esquecerStream(stream) {
  if (stream) streamsMidiaVivas.delete(stream);
}
function soltarStreamsMidia() {
  for (const stream of [...streamsMidiaVivas]) {
    for (const trilha of stream?.getTracks?.() || []) {
      try { trilha.stop(); } catch { /* já parada */ }
    }
  }
  streamsMidiaVivas.clear();
}

export function contextoAudio() {
  if (!contextoCompartilhado) {
    const Construtor = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Construtor) return null;
    // 48 kHz é a taxa nativa da maioria dos Android: pedir essa
    // taxa evita a reamostragem do microfone (e dos stems) para
    // 44,1 kHz, que degradava a faixa gravada (v0.14).
    try {
      contextoCompartilhado = new Construtor({
        sampleRate: 48000,
        latencyHint: "interactive",
      });
    } catch {
      contextoCompartilhado = new Construtor();
    }
  }
  return contextoCompartilhado;
}

// Captura de alta qualidade (v0.14): sem o processamento de voz do
// Android — cancelamento de eco, supressão de ruído e ganho
// automático são feitos para chamada e destroem percussão
// (bombeiam o ganho, comem o ataque e o corpo do tambor). Pede
// 48 kHz e estéreo; o aparelho entrega o que tiver. A cadeia de
// tentativas mantém o processamento desligado o máximo possível:
// só cai para o padrão do sistema se o aparelho recusar tudo.
const AUDIO_ALTA_QUALIDADE = {
  echoCancellation: false,
  noiseSuppression: false,
  autoGainControl: false,
  sampleRate: { ideal: 48000 },
  sampleSize: { ideal: 16 },
  channelCount: { ideal: 2 },
};
const AUDIO_SEM_PROCESSAMENTO = {
  echoCancellation: false,
  noiseSuppression: false,
  autoGainControl: false,
};
async function pedirMidia(pedidos, tentativa = 0) {
  let ultimoErro = null;
  for (const pedido of pedidos) {
    try {
      return acompanharStream(
        await navigator.mediaDevices.getUserMedia(pedido),
      );
    } catch (erro) {
      ultimoErro = erro;
      // Permissão negada não se resolve tentando outra constraint.
      if (erro?.name === "NotAllowedError" || erro?.name === "SecurityError") {
        throw erro;
      }
    }
  }
  // Microfone ainda soltando da gravação anterior (NotReadable /
  // Abort): espera um instante e tenta a cadeia de novo, em vez de
  // falhar a segunda gravação da sessão (bug v0.22 — só voltava
  // trocando o microfone nas Configurações).
  if (tentativa === 0 && ["NotReadableError", "AbortError"].includes(ultimoErro?.name)) {
    await new Promise((resolve) => setTimeout(resolve, 450));
    return pedirMidia(pedidos, 1);
  }
  throw ultimoErro;
}

// Captura via AudioWorklet (v0.15): o PCM é copiado na thread de
// áudio, em blocos de 128 amostras, e postado para a thread
// principal — sem depender dela a cada bloco, que era a fonte de
// falhas/engasgos do ScriptProcessor (depreciado) quando a tela
// ocupava a thread principal. O código do processador vai embutido
// (Blob URL) para o artefato único continuar offline em file://.
// Se o WebView recusar o módulo (origem opaca, navegador antigo),
// cai para o ScriptProcessor de 4096 da v0.14 — mesma qualidade de
// PCM, só menos robusto a engasgos. Nos dois caminhos o sinal
// capturado é o PCM cru Float32: nenhum ganho, atenuação ou
// processamento entre o microfone e o buffer salvo (a ligação
// muda ao destino só mantém o grafo de áudio vivo).
const CODIGO_WORKLET_CAPTURA = `
class PovariaCaptura extends AudioWorkletProcessor {
  process(entradas) {
    const canais = entradas[0];
    if (canais && canais.length && canais[0].length) {
      const copia = canais.map((canal) => new Float32Array(canal));
      this.port.postMessage(
        { canais: copia, tempo: currentTime },
        copia.map((canal) => canal.buffer),
      );
    }
    return true;
  }
}
registerProcessor("povaria-captura", PovariaCaptura);
`;
let promessaWorkletCaptura = null;
function prepararWorkletCaptura(ctx) {
  if (!ctx?.audioWorklet?.addModule || typeof AudioWorkletNode === "undefined") {
    return Promise.resolve(false);
  }
  if (!promessaWorkletCaptura) {
    promessaWorkletCaptura = (async () => {
      try {
        const url = URL.createObjectURL(
          new Blob([CODIGO_WORKLET_CAPTURA], { type: "text/javascript" }),
        );
        try {
          await ctx.audioWorklet.addModule(url);
        } finally {
          URL.revokeObjectURL(url);
        }
        return true;
      } catch {
        return false;
      }
    })();
  }
  return promessaWorkletCaptura;
}

function base64ParaArrayBuffer(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

// Bytes do stem: embutido no build de teste (data URI em memória,
// sem rede) ou buscado do pacote (service worker responde do cache
// no modo offline).
async function bytesDoCaminho(caminho) {
  // Áudio importado no modo desenvolvedor (v0.26) vence o embutido.
  const importada = await midiaImportada(caminho);
  if (importada) return importada.arrayBuffer();
  const embutida = globalThis.__POVARIA_MIDIAS__?.[caminho];
  if (embutida) {
    const virgula = embutida.indexOf(",");
    return base64ParaArrayBuffer(embutida.slice(virgula + 1));
  }
  const resposta = await fetch(URL_MIDIA(caminho));
  if (!resposta.ok) throw new Error(`Áudio ${caminho} não encontrado`);
  return resposta.arrayBuffer();
}

// Duração do ciclo: o esperado pelo BPM (tempos inteiros) quando os
// buffers estão perto dele — é o caso do MP3 com padding de encoder
// (4,004 s para um ciclo de 4 s a 120 BPM). Senão, a menor duração
// entre os stems, para nenhum canal passar do ciclo.
export function duracaoDoCiclo(duracoes, bpm) {
  const validas = duracoes.filter((d) => d > 0);
  if (!validas.length) return 0;
  const menor = Math.min(...validas);
  const tempos = Math.max(1, Math.round((menor * bpm) / 60));
  const esperado = (tempos * 60) / bpm;
  const perto = validas.every((d) => Math.abs(d - esperado) / esperado < 0.15);
  return perto ? esperado : menor;
}

// Copia o buffer aparado/completado para exatamente `segundos`
// (corta o padding do fim; completa com silêncio se faltar).
function bufferNoCiclo(ctx, buffer, segundos) {
  const amostras = Math.round(segundos * buffer.sampleRate);
  if (buffer.length === amostras) return buffer;
  const novo = ctx.createBuffer(buffer.numberOfChannels, amostras, buffer.sampleRate);
  for (let canal = 0; canal < buffer.numberOfChannels; canal++) {
    novo.copyToChannel(
      buffer.getChannelData(canal).subarray(0, Math.min(amostras, buffer.length)),
      canal,
    );
  }
  return novo;
}

class MotorLoop {
  constructor(bpmOriginal) {
    this.bpmOriginal = bpmOriginal;
    this.taxa = 1;
    this.canais = []; // {id, nome, caminho, bufferSalvo, duracaoPropria, nivel, silenciado, ganho, fonte, buffer}
    this.ciclo = 0; // segundos do ciclo no tempo do buffer (BPM original)
    this.tocando = false;
    this.inicio = 0; // ctx.currentTime em que a posição 0 do ciclo soou
    // Contador total de ciclos (v0.32): ciclos completos desde o
    // Play. ciclosBase acumula o que já passou quando o BPM muda
    // (a âncora de posição é recalculada e o total não pode zerar);
    // ao parar, o total congela onde estava e só zera no próximo
    // Play, que recomeça o loop do início.
    this.ciclosBase = 0;
    this.ciclosCongelados = 0;
    this.cicloAtualCongelado = 0;
    this.carregado = false;
    this.carregando = null;
    this.geracao = 0; // invalida um tocar() em andamento ao pausar/sair
    this.mestre = null; // saída do mixer (todos os canais passam aqui)
    this.destinoGravacao = null;
    this.atrasoGravacao = null; // DelayNode do ajuste fino do vídeo
    this.atrasoGravacaoMs = 0;
  }

  get ctx() {
    return contextoAudio();
  }

  async carregar() {
    if (this.carregado) return true;
    if (!this.carregando) {
      this.carregando = (async () => {
        const ctx = this.ctx;
        if (!ctx) return false;
        await Promise.all(
          this.canais.map(async (canal) => {
            if (canal.buffer) return;
            try {
              if (canal.bufferSalvo) {
                canal.buffer = canal.bufferSalvo;
              } else if (canal.caminho) {
                const bytes = await bytesDoCaminho(canal.caminho);
                canal.buffer = await ctx.decodeAudioData(bytes);
              }
            } catch {
              canal.buffer = null;
              canal.semAudio = true;
            }
          }),
        );
        const duracoes = this.canais
          .filter((c) => c.buffer && !c.duracaoPropria)
          .map((c) => c.buffer.duration);
        this.ciclo = duracaoDoCiclo(duracoes, this.bpmOriginal);
        if (this.ciclo > 0) {
          for (const canal of this.canais) {
            if (canal.buffer && !canal.duracaoPropria) {
              canal.buffer = bufferNoCiclo(ctx, canal.buffer, this.ciclo);
            }
          }
        }
        this.carregado = this.canais.some((c) => c.buffer);
        return this.carregado;
      })();
    }
    return this.carregando;
  }

  duracaoCanal(canal) {
    return canal.duracaoPropria || this.ciclo || canal.buffer?.duration || 0;
  }

  saidaMestre() {
    const ctx = this.ctx;
    if (!this.mestre) {
      this.mestre = ctx.createGain();
      this.mestre.connect(ctx.destination);
      // Para a gravação, o mixer passa pelo atraso do ajuste fino.
      if (this.atrasoGravacao) this.mestre.connect(this.atrasoGravacao);
      else if (this.destinoGravacao) this.mestre.connect(this.destinoGravacao);
    }
    return this.mestre;
  }

  // Destino de gravação do vídeo: o mix dos canais ativos
  // (volume/mute respeitados) entra na mixagem ATRASADO pelo
  // ajuste fino configurado (v0.13: o ajuste é o atraso do áudio
  // do loop em relação ao vídeo). O microfone liga direto no
  // destino, sem atraso — só o loop é deslocado.
  ligarDestinoGravacao(atrasoMs = 0) {
    const ctx = this.ctx;
    if (!ctx?.createMediaStreamDestination) return null;
    if (!this.destinoGravacao) {
      this.destinoGravacao = ctx.createMediaStreamDestination();
    }
    if (ctx.createDelay) {
      if (!this.atrasoGravacao) {
        this.atrasoGravacao = ctx.createDelay(1);
        this.atrasoGravacao.connect(this.destinoGravacao);
        if (this.mestre) {
          try { this.mestre.disconnect(this.destinoGravacao); } catch { /* sem ligação direta */ }
          this.mestre.connect(this.atrasoGravacao);
        }
      }
      this.atrasoGravacao.delayTime.value = Math.max(0, atrasoMs) / 1000;
    } else if (this.mestre) {
      this.mestre.connect(this.destinoGravacao);
    }
    this.atrasoGravacaoMs = atrasoMs;
    return this.destinoGravacao;
  }

  criarFonte(canal) {
    const ctx = this.ctx;
    if (!canal.ganho) {
      canal.ganho = ctx.createGain();
      canal.ganho.connect(this.saidaMestre());
    }
    canal.ganho.gain.value = canal.silenciado ? 0 : canal.nivel;
    const fonte = ctx.createBufferSource();
    fonte.buffer = canal.buffer;
    // Faixa adicionada com o seletor Loop desmarcado (v0.32) toca
    // uma vez só e silencia nos ciclos seguintes, sem sair do
    // mixer; stems e faixa marcada repetem como sempre.
    fonte.loop = canal.loop !== false;
    fonte.loopStart = 0;
    fonte.loopEnd = this.duracaoCanal(canal);
    fonte.playbackRate.value = this.taxa;
    fonte.connect(canal.ganho);
    canal.fonte = fonte;
    canal.fonteEncerrada = false;
    fonte.onended = () => {
      if (canal.fonte === fonte) canal.fonteEncerrada = true;
    };
    return fonte;
  }

  // Posição atual dentro do ciclo, em segundos de buffer.
  posicaoNoCiclo(agora = this.ctx.currentTime) {
    if (!this.tocando || !this.ciclo) return 0;
    const decorrido = (agora - this.inicio) * this.taxa;
    return ((decorrido % this.ciclo) + this.ciclo) % this.ciclo;
  }

  // Instante (ctx.currentTime) do próximo início de ciclo.
  proximoInicioCiclo() {
    const agora = this.ctx.currentTime;
    if (!this.tocando || !this.ciclo) return agora;
    const restante = (this.ciclo - this.posicaoNoCiclo(agora)) / this.taxa;
    return agora + restante;
  }

  // Total de ciclos completos desde o Play (v0.32). Parado, devolve
  // o total congelado no momento do parar.
  ciclosCompletos(agora = this.ctx?.currentTime ?? 0) {
    if (!this.tocando || !this.ciclo) return this.ciclosCongelados;
    const decorrido = Math.max(0, (agora - this.inicio) * this.taxa);
    return this.ciclosBase + Math.floor(decorrido / this.ciclo);
  }

  // Ciclo em que o loop está agora (1 no primeiro ciclo). Parado,
  // o último ciclo em que estava (0 se nunca tocou nesta abertura).
  cicloAtual(agora = this.ctx?.currentTime ?? 0) {
    if (!this.tocando || !this.ciclo) return this.cicloAtualCongelado;
    return this.ciclosCompletos(agora) + 1;
  }

  // Seletor Loop da faixa adicionada (v0.32): desmarcar faz a
  // fonte atual terminar a passagem e silenciar; remarcar com a
  // fonte já encerrada religa a faixa alinhada na posição atual.
  definirLoopCanal(canal, loop) {
    canal.loop = Boolean(loop);
    if (!this.tocando || !canal.buffer || !this.ctx) return;
    if (canal.fonte && !canal.fonteEncerrada) {
      canal.fonte.loop = canal.loop;
    } else if (canal.loop) {
      this.reiniciarCanal(canal);
    }
  }

  async tocar() {
    const ctx = this.ctx;
    if (!ctx) return false;
    const geracao = this.geracao;
    // "interrupted" (Android, após captura de microfone/câmera)
    // também precisa de resume — sem isso a segunda gravação da
    // sessão não anda (bug relatado na v0.22).
    if (ctx.state !== "running") { try { await ctx.resume(); } catch { /* segue */ } }
    if (!(await this.carregar())) return false;
    // Pausou/saiu da tela enquanto carregava: não começa atrasado.
    if (geracao !== this.geracao) return false;
    if (this.tocando) return true;
    // Relógio único: todas as fontes começam no mesmo instante.
    const quando = ctx.currentTime + 0.08;
    for (const canal of this.canais) {
      if (!canal.buffer) continue;
      this.criarFonte(canal).start(quando, 0);
    }
    this.inicio = quando;
    this.ciclosBase = 0;
    this.ciclosCongelados = 0;
    this.cicloAtualCongelado = 1;
    this.tocando = true;
    return true;
  }

  pausar() {
    if (this.tocando) {
      // Congela o contador onde parou (v0.32): a tela continua
      // mostrando o total e o detalhe do instrumento sabe o
      // último ciclo; o próximo Play zera e recomeça.
      this.ciclosCongelados = this.ciclosCompletos();
      this.cicloAtualCongelado = this.cicloAtual();
    }
    this.geracao += 1;
    for (const canal of this.canais) {
      try {
        canal.fonte?.stop();
      } catch {
        // Fonte já parada.
      }
      canal.fonte = null;
    }
    this.tocando = false;
  }

  // Mute/volume: só o ganho. A fonte nunca para nem reinicia.
  aplicarCanal(canal) {
    if (canal.ganho && this.ctx) {
      const alvo = canal.silenciado ? 0 : canal.nivel;
      canal.ganho.gain.setTargetAtTime(alvo, this.ctx.currentTime, 0.01);
    }
  }

  definirTaxa(taxa) {
    if (this.tocando && this.ctx) {
      // Reancora a posição para a troca de andamento não deslocar
      // nenhum canal em relação aos outros.
      const agora = this.ctx.currentTime;
      const posicao = this.posicaoNoCiclo(agora);
      // O total de ciclos não zera ao mudar o BPM: o que já
      // completou vai para a base e a âncora guarda só a posição
      // dentro do ciclo atual.
      this.ciclosBase = this.ciclosCompletos(agora);
      this.inicio = agora - posicao / taxa;
    }
    this.taxa = taxa;
    for (const canal of this.canais) {
      if (canal.fonte) canal.fonte.playbackRate.value = taxa;
    }
  }

  // Canal novo (faixa gravada) entra alinhado: começa já na posição
  // atual do ciclo, sem esperar o próximo.
  adicionarCanal(canal) {
    this.canais.push(canal);
    if (this.tocando && canal.buffer && this.ctx) {
      const agora = this.ctx.currentTime;
      const deslocamento = this.posicaoNoCiclo(agora) % this.duracaoCanal(canal);
      this.criarFonte(canal).start(agora, deslocamento);
    }
  }

  // Troca o buffer de um canal (ajuste fino da faixa) sem sair do
  // tempo: a fonte nova entra já na posição atual do ciclo.
  reiniciarCanal(canal) {
    if (!this.tocando || !canal.buffer || !this.ctx) return;
    const agora = this.ctx.currentTime;
    try {
      canal.fonte?.stop();
    } catch {
      // Fonte já parada.
    }
    const deslocamento = this.posicaoNoCiclo(agora) % this.duracaoCanal(canal);
    this.criarFonte(canal).start(agora, deslocamento);
  }

  removerCanal(canal) {
    try {
      canal.fonte?.stop();
    } catch {
      // Fonte já parada.
    }
    canal.fonte = null;
    canal.ganho?.disconnect();
    this.canais = this.canais.filter((c) => c !== canal);
  }

  // Saída da tela: desliga o grafo do mixer (mestre, atraso e
  // destino de gravação) e os ganhos dos canais. O próximo player
  // nasce com grafo novo; nada fica ligado ao AudioContext
  // compartilhado segurando resíduo da visita anterior.
  liberarSaidas() {
    this.pausar();
    for (const canal of this.canais) {
      try { canal.ganho?.disconnect(); } catch { /* já solto */ }
      canal.ganho = null;
    }
    for (const no of [this.mestre, this.atrasoGravacao]) {
      try { no?.disconnect(); } catch { /* já solto */ }
    }
    for (const trilha of this.destinoGravacao?.stream?.getTracks?.() || []) {
      try { trilha.stop(); } catch { /* já parada */ }
    }
    this.mestre = null;
    this.atrasoGravacao = null;
    this.destinoGravacao = null;
    this.atrasoGravacaoMs = 0;
  }
}

// Players vivos na tela atual. O roteador chama pararTodosPlayers()
// a cada troca de tela: sem isso o motor continuava tocando com a
// tela (e o botão de parar) já desmontados — o loop "eterno" da
// v0.10 relatado no aparelho.
const playersAtivos = new Set();

export function pararTodosPlayers() {
  for (const player of [...playersAtivos]) {
    try {
      player.encerrar();
    } catch {
      // Encerrar nunca pode travar a navegação.
    }
  }
  playersAtivos.clear();
}

// Entrada na Tela de Ritmo (v0.30, pedido dele: "reinicie a câmera
// e o áudio sempre que abrir a tela de Ritmo"). Com medida: a
// câmera NÃO abre aqui — ela só abre no Gravar Vídeo. O que esta
// preparação garante é estado limpo de mídia antes de ligar o
// player novo:
//   - players da visita anterior encerrados (loop, painéis e
//     gravações em curso cancelados; salvamento de vídeo em
//     background continua, como desde a v0.25);
//   - qualquer stream de câmera/microfone resíduo solta;
//   - ponte nativa sem captura pendurada (cancelar sem captura é
//     inofensivo no Android);
//   - AudioContext saudável: fechado é descartado (o próximo uso
//     cria outro, e o worklet de captura é repreparado nele);
//     suspenso/interrompido tenta retomar — se o Android exigir
//     gesto, o Play/Gravar retoma como sempre.
// Não apaga cache de áudio nem buffers: o loop continua rápido e
// a máquina de estados de gravação nasce "pronto" no DOM novo.
export async function prepararMidiaTelaRitmo() {
  pararTodosPlayers();
  soltarStreamsMidia();
  cancelarGravacaoNativa();
  const ctx = contextoCompartilhado;
  if (ctx?.state === "closed") {
    contextoCompartilhado = null;
    promessaWorkletCaptura = null;
  } else if (ctx && ctx.state !== "running") {
    try { await ctx.resume(); } catch { /* gesto retoma depois */ }
  }
}

// ---------------------------------------------------------------------------
// Faixas gravadas: persistência no aparelho (IndexedDB)
// ---------------------------------------------------------------------------

const chaveFaixas = (ritmo, loop) => `faixas:${ritmo}:${loop}`;

async function lerFaixas(ritmo, loop) {
  try {
    return (await db.obter(chaveFaixas(ritmo, loop))) || [];
  } catch {
    return [];
  }
}

async function guardarFaixas(ritmo, loop, faixas) {
  await db.guardar(chaveFaixas(ritmo, loop), faixas);
}

// PCM da faixa: Int16 intercalado por canal (v0.14: estéreo
// quando o microfone entrega 2 canais; faixas antigas, sem o
// campo `canais`, são mono).
function canaisDaFaixa(faixa) {
  return faixa.canais === 2 ? 2 : 1;
}
function pcmParaBuffer(ctx, faixa) {
  const pcm = faixa.pcm;
  const canais = canaisDaFaixa(faixa);
  const quadros = Math.floor(pcm.length / canais);
  const buffer = ctx.createBuffer(canais, quadros, faixa.sampleRate);
  for (let canal = 0; canal < canais; canal++) {
    const dados = buffer.getChannelData(canal);
    for (let i = 0; i < quadros; i++) {
      dados[i] = pcm[i * canais + canal] / 32768;
    }
  }
  return buffer;
}

// Buffer da faixa com o ajuste fino aplicado: o PCM é rotacionado
// dentro do próprio ciclo (ajuste positivo atrasa o conteúdo,
// negativo adianta), então o alinhamento vale em qualquer posição
// de início e a cada volta do loop.
function bufferDaFaixa(ctx, faixa) {
  const base = pcmParaBuffer(ctx, faixa);
  const deslocamento = Math.round(((Number(faixa.ajusteMs) || 0) / 1000) * faixa.sampleRate);
  if (!deslocamento || !base.length) return base;
  const novo = ctx.createBuffer(base.numberOfChannels, base.length, base.sampleRate);
  const total = base.length;
  for (let canal = 0; canal < base.numberOfChannels; canal++) {
    const origem = base.getChannelData(canal);
    const destino = novo.getChannelData(canal);
    for (let i = 0; i < total; i++) {
      destino[i] = origem[(((i - deslocamento) % total) + total) % total];
    }
  }
  return novo;
}

// Rotaciona o PCM intercalado por quadros (salvar o ajuste fino de
// vez no áudio, v0.13; estéreo desde a v0.14).
function rotacionarPcm(pcm, canais, deslocamentoQuadros) {
  const quadros = Math.floor(pcm.length / canais);
  const novo = new Int16Array(quadros * canais);
  for (let i = 0; i < quadros; i++) {
    const origem = (((i - deslocamentoQuadros) % quadros) + quadros) % quadros;
    for (let canal = 0; canal < canais; canal++) {
      novo[i * canais + canal] = pcm[origem * canais + canal];
    }
  }
  return novo;
}

function floatParaPcm16(amostras) {
  const pcm = new Int16Array(amostras.length);
  for (let i = 0; i < amostras.length; i++) {
    // Escala simétrica do Int16 (-32768..32767), sem clipar.
    const v = Math.max(-1, Math.min(1, amostras[i]));
    pcm[i] = Math.round(v < 0 ? v * 32768 : v * 32767);
  }
  return pcm;
}

// Reamostra linearmente para um número EXATO de amostras: a
// gravação é feita no andamento atual e o buffer salvo vive no
// tempo do BPM original, com duração de ciclos inteiros ao sample.
function reamostrarPara(amostras, alvoAmostras) {
  const saida = new Float32Array(alvoAmostras);
  if (!amostras.length || !alvoAmostras) return saida;
  const fator = amostras.length / alvoAmostras;
  for (let i = 0; i < alvoAmostras; i++) {
    const pos = i * fator;
    const a = Math.min(amostras.length - 1, Math.floor(pos));
    const b = Math.min(amostras.length - 1, a + 1);
    saida[i] = amostras[a] + (amostras[b] - amostras[a]) * (pos - a);
  }
  return saida;
}

// ---------------------------------------------------------------------------
// Ligação da tela
// ---------------------------------------------------------------------------


// Limpeza do chiado da faixa gravada (v0.17, retorno dele: "muito
// chiado"). Causa provável principal: a normalização de pico
// subia até ~12 dB e amplificava o ruído de fundo junto. Aqui,
// antes de normalizar: (1) se um canal estéreo estiver claramente
// mais ruidoso ou vazio que o outro, usa só o canal limpo nos dois
// lados; (2) gate suave com lookahead de ~5 ms abaixa o fundo
// entre os toques sem comer o ataque da percussão (nada de
// supressão de ruído de voz, que achata o tambor). Se o chiado
// vier do microfone/caminho do WebView, o teto continua sendo o
// aparelho — o próximo passo seria a ponte nativa AudioRecord.
function pisoDeRuido(amostras) {
  const janela = 2048;
  const rms = [];
  for (let i = 0; i + janela <= amostras.length; i += janela) {
    let soma = 0;
    for (let j = i; j < i + janela; j++) soma += amostras[j] * amostras[j];
    rms.push(Math.sqrt(soma / janela));
  }
  if (!rms.length) return 0;
  rms.sort((a, b) => a - b);
  return rms[Math.floor(rms.length * 0.1)] || 0;
}

function limparChiado(amostrasPorCanal) {
  let canais = amostrasPorCanal;
  if (canais.length === 2) {
    const info = canais.map((amostras) => {
      let pico = 0;
      for (let i = 0; i < amostras.length; i++) {
        pico = Math.max(pico, Math.abs(amostras[i]));
      }
      const piso = pisoDeRuido(amostras);
      return { pico, piso, snr: pico / Math.max(piso, 1e-5) };
    });
    const [a, b] = info;
    const melhor =
      a.pico < b.pico * 0.15 ? 1
      : b.pico < a.pico * 0.15 ? 0
      : a.snr > b.snr * 2.5 ? 0
      : b.snr > a.snr * 2.5 ? 1
      : -1;
    if (melhor >= 0) canais = [canais[melhor], canais[melhor]];
  }
  const piso = Math.max(...canais.map(pisoDeRuido));
  if (piso < 0.0015) return canais; // fundo já limpo: não mexe
  const limiar = piso * 2.2;
  return canais.map((amostras) => {
    const saida = new Float32Array(amostras.length);
    const bloco = 128;
    const olhar = bloco * 2; // lookahead ~5 ms a 48 kHz
    let ganho = 1;
    for (let i = 0; i < amostras.length; i++) {
      if (i % bloco === 0) {
        let amp = 0;
        const fim = Math.min(amostras.length, i + bloco + olhar);
        for (let j = i; j < fim; j++) amp = Math.max(amp, Math.abs(amostras[j]));
        const alvo = amp > limiar ? 1 : Math.max(0.3, (amp / limiar) * 0.7);
        // Sobe rápido (ataque intacto), desce devagar (sem bombeio).
        ganho += (alvo - ganho) * (alvo > ganho ? 0.9 : 0.08);
      }
      saida[i] = amostras[i] * ganho;
    }
    return saida;
  });
}

export function ligarPlayer(secao) {
  const botao = secao.querySelector("[data-tocar]");
  if (!botao) return;
  const bpmOriginal = Number(secao.dataset.bpmOriginal) || 100;
  const ritmoSlug = secao.dataset.ritmo || "";
  const loopSlug = secao.dataset.loop || "";
  let bpmAtual = bpmOriginal;

  const motor = new MotorLoop(bpmOriginal);
  secao.__motor = motor; // exposto para teste do artefato

  const mixer = secao.querySelector("[data-mixer]");
  let faixasSalvas = [];

  // Ciclo em ms (v0.33, pedido dele): duração calculada de um
  // ciclo do loop atual, exibida junto ao ajuste fino no formato
  // "Ajuste fino: X ms (Ciclo: YY ms)". A base é a duração real
  // do ciclo no BPM original (motor.ciclo, dos stems aparados;
  // antes de carregar, a duração do ciclo guardada na faixa) e
  // o valor acompanha o BPM atual: ciclo mais rápido, menos ms.
  function cicloMsAtual(baseSegundos = 0) {
    const base = motor.ciclo || Number(baseSegundos) || 0;
    return base > 0 ? Math.round((base * 1000 * bpmOriginal) / bpmAtual) : 0;
  }
  function textoCicloMs(baseSegundos = 0) {
    const ms = cicloMsAtual(baseSegundos);
    return ms ? `(Ciclo: ${ms} ms)` : "(Ciclo: — ms)";
  }
  function pintarCicloMs() {
    for (const el of secao.querySelectorAll("[data-ciclo-ms]")) {
      el.textContent = textoCicloMs(el.dataset.cicloBase);
    }
  }

  function ligarLinha(linha, canal) {
    const nivel = linha.querySelector("[data-nivel]");
    const mudo = linha.querySelector("[data-mudo]");
    const identidade = linha.querySelector("[data-info-instrumento]");
    const info = linha.querySelector("[data-info]");
    const pintarMudo = () => {
      mudo?.setAttribute("aria-pressed", String(canal.silenciado));
      if (mudo) mudo.innerHTML = icone(canal.silenciado ? "mudo" : "som");
      mudo?.classList.toggle("ativo", canal.silenciado);
    };
    pintarMudo();
    nivel?.addEventListener("input", () => {
      canal.nivel = Number(nivel.value);
      motor.aplicarCanal(canal);
    });
    mudo?.addEventListener("click", () => {
      canal.silenciado = !canal.silenciado;
      pintarMudo();
      motor.aplicarCanal(canal);
    });
    identidade?.addEventListener("click", () => {
      const abrir = info?.hidden;
      for (const outra of secao.querySelectorAll("[data-info]")) outra.hidden = true;
      for (const outro of secao.querySelectorAll("[data-info-instrumento]")) {
        outro.setAttribute("aria-expanded", "false");
      }
      if (info) info.hidden = !abrir;
      identidade.setAttribute("aria-expanded", String(Boolean(abrir)));
    });
    return { pintarMudo };
  }

  for (const linha of secao.querySelectorAll("[data-stem]")) {
    const canal = {
      nome: linha.querySelector("[data-info] strong")?.textContent || "Instrumento",
      caminho: linha.dataset.caminhoAudio || null,
      nivel: Number(linha.querySelector("[data-nivel]")?.value ?? 1),
      silenciado: false,
      buffer: null,
      ganho: null,
      fonte: null,
    };
    motor.canais.push(canal);
    ligarLinha(linha, canal);
    if (!canal.caminho) {
      const aviso = linha.querySelector("[data-aviso-canal]");
      if (aviso) aviso.hidden = false;
    }
  }

  // Faixas gravadas neste aparelho para este ritmo/loop entram no
  // mixer ao abrir a tela.
  async function carregarFaixasSalvas() {
    faixasSalvas = await lerFaixas(ritmoSlug, loopSlug);
    const ctx = motor.ctx;
    for (const faixa of faixasSalvas) {
      if (motor.canais.some((c) => c.faixaId === faixa.id)) continue;
      const canal = {
        faixaId: faixa.id,
        nome: faixa.nome,
        caminho: null,
        nivel: faixa.nivel ?? 0.9,
        silenciado: false,
        ajusteMs: Number(faixa.ajusteMs) || 0,
        // Seletor Loop (v0.32): faixa antiga, sem o campo, repete.
        loop: faixa.loop !== false,
        buffer: ctx ? bufferDaFaixa(ctx, faixa) : null,
        bufferSalvo: ctx ? bufferDaFaixa(ctx, faixa) : null,
        duracaoPropria: faixa.ciclos * (motor.ciclo || faixa.duracaoCiclo || 0) || null,
        ganho: null,
        fonte: null,
      };
      if (!canal.duracaoPropria && canal.buffer) {
        canal.duracaoPropria = canal.buffer.duration;
      }
      const molde = document.createElement("template");
      molde.innerHTML = linhaCanal({
        indice: motor.canais.length,
        nome: faixa.nome,
        slugInstrumento: null,
        nivel: canal.nivel,
        faixaId: faixa.id,
      }).replace(
        "<span data-info-extra></span>",
        `<p>Faixa gravada por você neste aparelho.</p>
         <div class="faixa-acoes">
           <button type="button" class="botao-renomear-faixa botao-icone-faixa" data-renomear-faixa aria-label="Renomear faixa" title="Renomear">${icone("lapis", "menu-item-icone")}</button>
           <button type="button" class="botao-excluir-faixa botao-icone-faixa" data-excluir-faixa aria-label="Excluir faixa" title="Excluir">${icone("lixeira", "menu-item-icone")}</button>
           <label class="faixa-loop-seletor">
             <input type="checkbox" data-faixa-loop${faixa.loop !== false ? " checked" : ""}
                    aria-label="Repetir a faixa em loop">
             <span>Loop</span>
           </label>
         </div>
         <p class="meta faixa-loop-ajuda">Loop marcado: a faixa repete junto com o loop. Desmarcado: toca uma vez e silencia nos ciclos seguintes, sem sair do mixer.</p>
         <form class="faixa-renomear" data-renomear-faixa-form hidden>
           <label>Novo nome da faixa
             <input type="text" data-renomear-faixa-campo maxlength="60" autocomplete="off"
                    value="${esc(faixa.nome)}">
           </label>
           <div class="faixa-acoes">
             <button type="submit" class="botao-renomear-faixa">Salvar</button>
             <button type="button" class="botao-excluir-faixa" data-renomear-faixa-cancelar>Cancelar</button>
           </div>
         </form>
         <div class="faixa-ajuste">
           <span class="faixa-ajuste-botoes">
             <button type="button" data-ajuste-audio${faixa.ajusteAudioUsado ? " disabled" : ""} title="${faixa.ajusteAudioUsado ? "Ajustar Áudio já foi usado nesta faixa" : "Corrigir a sincronia desta faixa (uso único)"}">Ajustar Áudio</button>
           </span>
           <div class="faixa-ajustar-alerta" data-ajustar-alerta hidden role="alertdialog" aria-label="Aviso do Ajustar Áudio">
             <p>Só use o Ajustar Áudio se o áudio <strong>não estiver sincronizado</strong>. Ele aplica a correção de sincronia, salva no áudio da faixa e só pode ser usado <strong>uma única vez</strong> nesta faixa.</p>
             <span class="faixa-ajuste-botoes">
               <button type="button" data-ajustar-confirmar>Confirmar</button>
               <button type="button" data-ajustar-cancelar>Cancelar</button>
             </span>
           </div>
           <div class="faixa-ajuste-fino" data-bloco-ajuste-fino${exibirAjusteFino() ? "" : " hidden"}>
             <span>Ajuste fino: <strong data-ajuste-valor>${canal.ajusteMs} ms</strong> <span class="meta" data-ciclo-ms data-ciclo-base="${Number(faixa.duracaoCiclo) || 0}">${textoCicloMs(faixa.duracaoCiclo)}</span></span>
             <span class="faixa-ajuste-botoes">
               <button type="button" data-ajuste-menos aria-label="Adiantar a faixa">−${passoAjusteFinoAudioMs()} ms</button>
               <button type="button" data-ajuste-mais aria-label="Atrasar a faixa">+${passoAjusteFinoAudioMs()} ms</button>
               <button type="button" data-ajuste-zerar>Zerar</button>
               <button type="button" data-ajuste-salvar>Salvar</button>
             </span>
             <span class="meta">Se a faixa soar um pouquinho fora do tempo: negativo adianta, positivo atrasa. O ajuste vale como prévia; “Salvar” grava o deslocamento de vez na faixa.</span>
           </div>
           <span class="faixa-ajuste-estado" data-ajuste-estado role="status"></span>
         </div>`,
      );
      const linha = molde.content.firstElementChild;
      mixer?.append(linha);
      motor.adicionarCanal(canal);
      ligarLinha(linha, canal);
      linha.querySelector("[data-faixa-loop]")?.addEventListener("change", async (evento) => {
        const repetir = Boolean(evento.target.checked);
        faixa.loop = repetir;
        motor.definirLoopCanal(canal, repetir);
        faixasSalvas = faixasSalvas.map((f) =>
          f.id === faixa.id ? { ...f, loop: repetir } : f,
        );
        await guardarFaixas(ritmoSlug, loopSlug, faixasSalvas);
        avisar(
          repetir
            ? `Faixa “${faixa.nome}” repetindo em loop.`
            : `Faixa “${faixa.nome}” toca uma vez só.`,
          "info",
        );
      });
      linha.querySelector("[data-excluir-faixa]")?.addEventListener("click", async () => {
        motor.removerCanal(canal);
        linha.remove();
        faixasSalvas = faixasSalvas.filter((f) => f.id !== faixa.id);
        await guardarFaixas(ritmoSlug, loopSlug, faixasSalvas);
        avisar(`Faixa “${faixa.nome}” apagada.`, "sucesso");
      });
      const formRenomearFaixa = linha.querySelector("[data-renomear-faixa-form]");
      linha.querySelector("[data-renomear-faixa]")?.addEventListener("click", () => {
        formRenomearFaixa.hidden = false;
        formRenomearFaixa.querySelector("[data-renomear-faixa-campo]")?.focus?.();
      });
      linha
        .querySelector("[data-renomear-faixa-cancelar]")
        ?.addEventListener("click", () => {
          formRenomearFaixa.hidden = true;
        });
      formRenomearFaixa?.addEventListener("submit", async (evento) => {
        evento.preventDefault();
        const nome = formRenomearFaixa
          .querySelector("[data-renomear-faixa-campo]")
          .value.trim();
        if (!nome) return;
        faixa.nome = nome;
        canal.nome = nome;
        faixasSalvas = faixasSalvas.map((f) =>
          f.id === faixa.id ? { ...f, nome } : f,
        );
        await guardarFaixas(ritmoSlug, loopSlug, faixasSalvas);
        const titulo = linha.querySelector("[data-info] strong");
        if (titulo) titulo.textContent = nome;
        const sigla = linha.querySelector(".canal-sigla");
        if (sigla) sigla.textContent = siglaInstrumento(nome);
        linha
          .querySelector("[data-info-instrumento]")
          ?.setAttribute("aria-label", `Ver ${nome}`);
        linha.querySelector("[data-nivel]")?.setAttribute("aria-label", `Nível de ${nome}`);
        linha.querySelector("[data-mudo]")?.setAttribute("aria-label", `Silenciar ${nome}`);
        formRenomearFaixa.hidden = true;
        avisar(`Faixa renomeada para “${nome}”.`, "sucesso");
      });
      const pintarAjuste = (mensagem = "") => {
        const valor = linha.querySelector("[data-ajuste-valor]");
        if (valor) valor.textContent = `${canal.ajusteMs} ms`;
        const salvar = linha.querySelector("[data-ajuste-salvar]");
        if (salvar) salvar.disabled = !canal.ajusteMs;
        const estado = linha.querySelector("[data-ajuste-estado]");
        if (estado) {
          estado.textContent = mensagem || (canal.ajusteMs
            ? "Prévia do ajuste — toque em “Salvar” para gravar o deslocamento na faixa."
            : "Sem ajuste pendente.");
        }
      };
      pintarAjuste();
      const aplicarAjuste = async (novoMs) => {
        canal.ajusteMs = Math.max(-5000, Math.min(5000, novoMs));
        faixa.ajusteMs = canal.ajusteMs;
        faixasSalvas = faixasSalvas.map((f) =>
          f.id === faixa.id ? { ...f, ajusteMs: canal.ajusteMs } : f,
        );
        await guardarFaixas(ritmoSlug, loopSlug, faixasSalvas);
        const ctxAtual = motor.ctx;
        if (ctxAtual) {
          canal.buffer = bufferDaFaixa(ctxAtual, faixa);
          canal.bufferSalvo = canal.buffer;
          motor.reiniciarCanal(canal);
        }
        pintarAjuste();
      };
      linha.querySelector("[data-ajuste-menos]")?.addEventListener("click", () =>
        aplicarAjuste(canal.ajusteMs - passoAjusteFinoAudioMs()),
      );
      linha.querySelector("[data-ajuste-mais]")?.addEventListener("click", () =>
        aplicarAjuste(canal.ajusteMs + passoAjusteFinoAudioMs()),
      );
      linha.querySelector("[data-ajuste-zerar]")?.addEventListener("click", () =>
        aplicarAjuste(0),
      );
      // Salvar no áudio: rotaciona o PCM salvo até o ajuste alvo
      // (mesma rotação da prévia) e zera o ajuste pendente — o
      // deslocamento passa a morar no próprio áudio. O canal entra
      // de novo na posição atual do ciclo (reiniciarCanal), sem
      // reiniciar o loop nem os outros canais.
      const salvarAjusteNoAudio = async (alvoMs, mensagem, aviso, { marcarAjusteAudioUsado = false } = {}) => {
        // O ajuste pendente é só prévia sobre o PCM salvo; gravar o
        // alvo no áudio é rotacionar o PCM salvo pelo próprio alvo
        // (no Salvar comum, alvo = ajuste pendente, e o som não muda).
        const deslocamento = Math.round((alvoMs / 1000) * faixa.sampleRate);
        const novo = faixa.pcm?.length
          ? rotacionarPcm(
              Int16Array.from(faixa.pcm),
              canaisDaFaixa(faixa),
              deslocamento,
            )
          : faixa.pcm;
        faixa.pcm = novo;
        faixa.ajusteMs = 0;
        canal.ajusteMs = 0;
        if (marcarAjusteAudioUsado) faixa.ajusteAudioUsado = true;
        faixasSalvas = faixasSalvas.map((f) =>
          f.id === faixa.id
            ? { ...f, pcm: novo, ajusteMs: 0,
                ...(marcarAjusteAudioUsado ? { ajusteAudioUsado: true } : {}) }
            : f,
        );
        if (marcarAjusteAudioUsado) {
          const botaoAjustar = linha.querySelector("[data-ajuste-audio]");
          if (botaoAjustar) {
            botaoAjustar.disabled = true;
            botaoAjustar.title = "Ajustar Áudio já foi usado nesta faixa";
          }
        }
        await guardarFaixas(ritmoSlug, loopSlug, faixasSalvas);
        const ctxAtual = motor.ctx;
        if (ctxAtual) {
          canal.buffer = bufferDaFaixa(ctxAtual, faixa);
          canal.bufferSalvo = canal.buffer;
          motor.reiniciarCanal(canal);
        }
        pintarAjuste(mensagem);
        avisar(aviso, "sucesso");
      };
      linha.querySelector("[data-ajuste-salvar]")?.addEventListener("click", async () => {
        if (!canal.ajusteMs || !faixa.pcm?.length) return;
        await salvarAjusteNoAudio(
          canal.ajusteMs,
          "",
          "Ajuste salvo no áudio da faixa.",
        );
      });
      // Ajustar Áudio (v0.34, lógica identificada por ele; v0.35:
      // botão acima do texto do ajuste fino, uso único por faixa e
      // alerta antes): corrige a sincronia da faixa adicionada e já
      // salva. A ordem é a das faixas adicionadas desta variação
      // (ordem em faixasSalvas, que é a ordem em que foram
      // gravadas/importadas): a primeira (única ou não) zera o
      // ajuste fino padrão aplicado; da segunda em diante, zera e
      // acrescenta 1 ciclo em ms — o mesmo valor exibido em
      // "(Ciclo: YY ms)", no BPM atual. O uso único fica guardado
      // na faixa (ajusteAudioUsado), sobrevive a fechar/abrir e
      // viaja no zip da variação. Faixa ajustada na v0.34 não tinha
      // essa marca, então pode usar uma vez na v0.35 — depois disso
      // trava igual às outras.
      const alertaAjustar = linha.querySelector("[data-ajustar-alerta]");
      linha.querySelector("[data-ajuste-audio]")?.addEventListener("click", () => {
        if (faixa.ajusteAudioUsado) return;
        if (alertaAjustar) alertaAjustar.hidden = false;
      });
      linha.querySelector("[data-ajustar-cancelar]")?.addEventListener("click", () => {
        // Cancelar não faz nada e não consome o uso único.
        if (alertaAjustar) alertaAjustar.hidden = true;
      });
      linha.querySelector("[data-ajustar-confirmar]")?.addEventListener("click", async () => {
        if (alertaAjustar) alertaAjustar.hidden = true;
        if (faixa.ajusteAudioUsado) return;
        const indice = faixasSalvas.findIndex((f) => f.id === faixa.id);
        const cicloMs = cicloMsAtual(faixa.duracaoCiclo);
        if (indice > 0 && !cicloMs) {
          avisar(
            "Não deu para calcular o ciclo desta faixa para ajustar o áudio.",
            "erro",
          );
          return;
        }
        const alvoMs = indice > 0 ? cicloMs : 0;
        await salvarAjusteNoAudio(
          alvoMs,
          indice > 0
            ? `Áudio ajustado e salvo: ajuste padrão zerado + 1 ciclo (${cicloMs} ms).`
            : "Áudio ajustado e salvo: ajuste padrão zerado (0 ms).",
          indice > 0
            ? `Faixa “${faixa.nome}” ajustada: 0 + 1 ciclo (${cicloMs} ms), salvo no áudio.`
            : `Faixa “${faixa.nome}” ajustada: ajuste zerado (0 ms), salvo no áudio.`,
          { marcarAjusteAudioUsado: true },
        );
      });
    }
  }
  carregarFaixasSalvas();

  const aplicarBpm = () => {
    motor.definirTaxa(bpmAtual / bpmOriginal);
    const valor = secao.querySelector("[data-bpm-valor]");
    if (valor) valor.textContent = String(bpmAtual);
    pintarCicloMs();
  };
  secao.querySelector("[data-bpm-menos]")?.addEventListener("click", () => {
    bpmAtual = Math.max(40, bpmAtual - 2);
    aplicarBpm();
  });
  secao.querySelector("[data-bpm-mais]")?.addEventListener("click", () => {
    bpmAtual = Math.min(220, bpmAtual + 2);
    aplicarBpm();
  });

  const pintarBotao = () => {
    pintarCicloMs();
    botao.innerHTML = icone(motor.tocando ? "pausar" : "tocar");
    botao.setAttribute("aria-label", motor.tocando ? "Pausar" : "Tocar");
    botao.classList.toggle("tocando", motor.tocando);
    if (motor.tocando) iniciarLuzesCiclo();
    else pararLuzesCiclo();
  };

  // Contador de ciclos (v0.16): 4 luzes verdes ao lado do Play,
  // como um metrônomo — acendem uma a uma a cada tempo do ciclo
  // (o ciclo dividido em 4), apagam/zeram ao fim do ciclo e
  // recomeçam. Sincronizado ao relógio único do motor (posição
  // real do loop, respeitando BPM); parado, luzes apagadas.
  const caixaLuzes = secao.querySelector("[data-luzes-ciclo]");
  const luzesCiclo = [...secao.querySelectorAll("[data-luz-ciclo]")];
  const contadorTotal = secao.querySelector("[data-contador-ciclos-total]");
  let quadroLuzes = null;
  let tempoLuzes = -1;
  let totalCiclosPintado = -1;
  // Estado compartilhado do loop (v0.32): o quadro "Sobre o loop"
  // do detalhe do instrumento lê daqui o ciclo atual/total.
  function atualizarEstadoLoop() {
    registrarEstadoLoop({
      loop: loopSlug,
      ritmo: ritmoSlug,
      variacao: secao.dataset.variacao || "",
      tocando: motor.tocando,
      ciclosCompletos: motor.ciclosCompletos(),
      cicloAtual: motor.cicloAtual(),
      // Um loop do catálogo é um ciclo por volta (os stems são
      // aparados para o ciclo); campo futuro pode declarar mais.
      ciclosDoLoop: 1,
    });
  }
  function pintarLuzesCiclo() {
    const ctx = motor.ctx;
    let acesas = 0;
    if (motor.tocando && motor.ciclo && ctx && ctx.currentTime >= motor.inicio) {
      const tempo = Math.min(
        3,
        Math.floor((motor.posicaoNoCiclo() / motor.ciclo) * 4),
      );
      acesas = tempo + 1;
    }
    // Contador total de ciclos (v0.32), logo abaixo das bolinhas:
    // soma 1 a cada ciclo completo; ao parar congela no total e
    // o próximo Play zera e recomeça do início.
    const total = motor.ciclosCompletos();
    if (total !== totalCiclosPintado) {
      totalCiclosPintado = total;
      if (contadorTotal) {
        contadorTotal.textContent = `Ciclos: ${total}`;
        contadorTotal.setAttribute(
          "aria-label",
          `Total de ciclos completos: ${total}`,
        );
      }
      atualizarEstadoLoop();
    }
    if (acesas === tempoLuzes) return;
    tempoLuzes = acesas;
    luzesCiclo.forEach((luz, i) => luz.classList.toggle("acesa", i < acesas));
    caixaLuzes?.setAttribute(
      "aria-label",
      acesas
        ? `Contador de ciclos: tempo ${acesas} de 4`
        : "Contador de ciclos: parado",
    );
  }
  function iniciarLuzesCiclo() {
    if (quadroLuzes !== null) return;
    const passo = () => {
      quadroLuzes = null;
      pintarLuzesCiclo();
      if (motor.tocando && secao.isConnected) {
        quadroLuzes = requestAnimationFrame(passo);
      }
    };
    quadroLuzes = requestAnimationFrame(passo);
  }
  function pararLuzesCiclo() {
    if (quadroLuzes !== null) cancelAnimationFrame(quadroLuzes);
    quadroLuzes = null;
    tempoLuzes = -1;
    pintarLuzesCiclo();
  }
  // Parar de verdade, com a UI em sincronia: é o que faltava ao
  // fim das gravações (a gravação ligava o motor, mas nenhum
  // caminho de saída desligava).
  const pararLoop = () => {
    motor.pausar();
    atualizarEstadoLoop();
    pintarBotao();
  };
  let encerrarAoSair = () => pararLoop();
  const registroPlayer = { encerrar: () => encerrarAoSair() };
  playersAtivos.add(registroPlayer);
  secao.__pararLoop = pararLoop; // exposto para teste do artefato

  botao.addEventListener("click", async () => {
    if (motor.tocando) {
      pararLoop();
      return;
    }
    botao.disabled = true;
    const tocou = await motor.tocar();
    botao.disabled = false;
    if (!tocou) botao.setAttribute("aria-label", "Áudio não baixado");
    atualizarEstadoLoop();
    pintarBotao();
  });


  // -------------------------------------------------------------------------
  // Exportar Áudio: loop mixado em MP3 (v0.13)
  // -------------------------------------------------------------------------
  // Renderiza a mixagem fora do tempo real (canais ativos, volumes,
  // mudo, BPM atual e faixas gravadas, com o ajuste fino de cada
  // faixa já no buffer) por N ciclos e codifica MP3 de verdade com
  // o lamejs embutido (frontend/vendor/lame.min.js, ~156 KB).
  const botaoExportar = secao.querySelector("[data-exportar-audio]");
  const modalExportar = secao.querySelector("[data-exportar-modal]");
  const botaoExportarSalvar = secao.querySelector("[data-exportar-salvar]");
  const selectCiclos = secao.querySelector("[data-exportar-ciclos]");
  const statusExportar = secao.querySelector("[data-exportar-status]");
  const mostrarStatusExportar = (texto) => {
    if (statusExportar) statusExportar.textContent = texto;
  };
  let exportandoAudio = false;

  // Geração em pedaços (v0.25): mixagem, conversão e codificação
  // cedem a vez à tela a cada bloco, reportam progresso e podem
  // ser canceladas — exportar roda em background sem travar o app
  // nem bloquear a navegação.
  async function gerarMp3DoLoop(controle, aoProgresso) {
    const erroCancelado = () => {
      const erro = new Error("exportação cancelada");
      erro.name = "ExportacaoCancelada";
      return erro;
    };
    const ctx = motor.ctx;
    if (!ctx) throw new Error("Áudio não disponível neste aparelho.");
    if (!globalThis.lamejs?.Mp3Encoder) {
      throw new Error("Codificador MP3 não carregou neste aparelho.");
    }
    await motor.carregar();
    if (controle?.cancelado) throw erroCancelado();
    if (!motor.ciclo) throw new Error("Loop ainda sem áudio para exportar.");
    const ciclos = Math.max(1, Math.min(ciclosMaximosExportar(), Number(selectCiclos?.value) || 4));
    const taxasSuportadas = [48000, 44100, 32000, 24000, 22050, 16000];
    const sampleRate = taxasSuportadas.includes(ctx.sampleRate)
      ? ctx.sampleRate
      : 44100;
    const duracao = (ciclos * motor.ciclo) / motor.taxa;
    const total = Math.round(duracao * sampleRate);
    const esquerdo = new Float32Array(total);
    const direito = new Float32Array(total);
    const canaisAtivos = motor.canais.filter(
      (canal) => canal.buffer && !canal.silenciado && canal.nivel && motor.duracaoCanal(canal),
    );
    const BLOCO = 24000; // 0,5 s por vez: a tela continua respondendo
    for (let inicio = 0; inicio < total; inicio += BLOCO) {
      if (controle?.cancelado) throw erroCancelado();
      const fimBloco = Math.min(total, inicio + BLOCO);
      for (const canal of canaisAtivos) {
        const duracaoCanal = motor.duracaoCanal(canal);
        const canaisBuffer = canal.buffer.numberOfChannels || 1;
        const dados = [];
        for (let c = 0; c < canaisBuffer; c++) dados.push(canal.buffer.getChannelData(c));
        const taxaBuffer = canal.buffer.sampleRate;
        for (let i = inicio; i < fimBloco; i++) {
          const tempoDecorrido = (i / sampleRate) * motor.taxa;
          // Faixa com Loop desmarcado (v0.32) soa só na primeira
          // passagem também no MP3 exportado.
          if (canal.loop === false && tempoDecorrido >= duracaoCanal) continue;
          const tempoBuffer = tempoDecorrido % duracaoCanal;
          const pos = tempoBuffer * taxaBuffer;
          const a = Math.floor(pos) % canal.buffer.length;
          const b = (a + 1) % canal.buffer.length;
          const fracao = pos - Math.floor(pos);
          const amostra = (dadosCanal) =>
            dadosCanal[a] + (dadosCanal[b] - dadosCanal[a]) * fracao;
          esquerdo[i] += amostra(dados[0]) * canal.nivel;
          direito[i] += amostra(dados[canaisBuffer > 1 ? 1 : 0]) * canal.nivel;
        }
      }
      aoProgresso?.(0.45 * (fimBloco / total), "Mixando o loop…");
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    let pico = 0;
    for (let i = 0; i < total; i++) {
      pico = Math.max(pico, Math.abs(esquerdo[i]), Math.abs(direito[i]));
    }
    const escala = pico > 0.99 ? 0.99 / pico : 1;
    const pcmEsquerdo = new Int16Array(total);
    const pcmDireito = new Int16Array(total);
    for (let inicio = 0; inicio < total; inicio += BLOCO) {
      if (controle?.cancelado) throw erroCancelado();
      const fimBloco = Math.min(total, inicio + BLOCO);
      for (let i = inicio; i < fimBloco; i++) {
        pcmEsquerdo[i] = Math.round(Math.max(-1, Math.min(1, esquerdo[i] * escala)) * 32767);
        pcmDireito[i] = Math.round(Math.max(-1, Math.min(1, direito[i] * escala)) * 32767);
      }
      aoProgresso?.(0.45 + 0.15 * (fimBloco / total), "Preparando o MP3…");
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    const codificador = new globalThis.lamejs.Mp3Encoder(2, sampleRate, 128);
    const pedacos = [];
    for (let i = 0; i < total; i += 1152) {
      const dados = codificador.encodeBuffer(
        pcmEsquerdo.subarray(i, i + 1152),
        pcmDireito.subarray(i, i + 1152),
      );
      if (dados.length) pedacos.push(new Int8Array(dados));
      if ((i / 1152) % 40 === 39) {
        if (controle?.cancelado) throw erroCancelado();
        aoProgresso?.(
          0.6 + 0.35 * (i / total),
          `Gerando MP3… ${Math.round((i / total) * 100)}%`,
        );
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    }
    const fim = codificador.flush();
    if (fim.length) pedacos.push(new Int8Array(fim));
    const blob = new Blob(pedacos, { type: "audio/mpeg" });
    const nome = nomeArquivoSeguro(
      `povaria ${secao.dataset.ritmoNome || ritmoSlug} ${secao.dataset.variacaoNome || loopSlug} ${bpmAtual}bpm`,
      "mp3",
    );
    return { blob, nome, ciclos, duracao };
  }

  // Exportar Áudio (v0.25): o ícone abre a janela por cima com
  // ciclos, explicação e Salvar; salvar fecha a janela e a
  // exportação roda em background com aviso de progresso e
  // cancelar — dá para navegar enquanto ela termina.
  async function exportarAudio() {
    if (exportandoAudio) return;
    exportandoAudio = true;
    if (botaoExportar) botaoExportar.disabled = true;
    if (modalExportar) modalExportar.hidden = true;
    const controle = { cancelado: false };
    const aviso = avisarProgresso("Exportando áudio…", {
      aoCancelar: () => { controle.cancelado = true; },
    });
    try {
      const { blob, nome, ciclos, duracao } = await gerarMp3DoLoop(
        controle,
        (fracao, texto) => aviso.atualizar(fracao, texto),
      );
      if (controle.cancelado) {
        const erro = new Error("exportação cancelada");
        erro.name = "ExportacaoCancelada";
        throw erro;
      }
      aviso.atualizar(0.97, "Salvando o áudio…");
      const como = await baixarArquivo(blob, nome);
      // Registra em Meus Arquivos (v0.22): nome, ritmo e variação,
      // para ouvir, renomear, compartilhar e excluir depois.
      const audio = await adicionarAudio({
        id: `audio-${Date.now()}`,
        nome: nome.replace(/\.mp3$/i, ""),
        arquivoNome: nome,
        ritmo: ritmoSlug,
        ritmoNome: secao.dataset.ritmoNome || ritmoSlug,
        variacao: secao.dataset.variacao || "",
        variacaoNome: secao.dataset.variacaoNome || "",
        capaRitmo: secao.dataset.capaRitmo || null,
        loop: loopSlug,
        criadoEm: new Date().toISOString(),
        blob,
        mimeType: "audio/mpeg",
        duracaoSegundos: duracao,
        ciclos,
      });
      const caminho = como === "nativo" ? `Downloads/${nome}` : nome;
      aviso.concluir(
        `Áudio salvo: ${caminho} (${ciclos} ${ciclos === 1 ? "ciclo" : "ciclos"}, 128 kbps). Também ficou em Meus Arquivos.`,
        { rotulo: "Abrir", aoClicar: () => abrirPopupAudio(audio) },
      );
      if (secao.isConnected) await carregarAudiosDoLoop();
    } catch (erro) {
      if (erro?.name === "ExportacaoCancelada") {
        aviso.falhar("Exportação cancelada — nenhum arquivo foi salvo.", "info");
      } else {
        aviso.falhar(erro?.message || "Não consegui gerar o MP3 neste aparelho.");
      }
    } finally {
      exportandoAudio = false;
      if (botaoExportar) botaoExportar.disabled = false;
    }
  }
  botaoExportar?.addEventListener("click", () => {
    mostrarStatusExportar("");
    if (modalExportar) modalExportar.hidden = false;
    botaoExportarSalvar?.focus?.();
  });
  botaoExportarSalvar?.addEventListener("click", exportarAudio);
  for (const fechar of secao.querySelectorAll("[data-exportar-fechar], [data-exportar-cancelar]")) {
    fechar.addEventListener("click", () => {
      if (modalExportar) modalExportar.hidden = true;
    });
  }
  modalExportar?.addEventListener("click", (evento) => {
    if (evento.target === modalExportar) modalExportar.hidden = true;
  });

  // -------------------------------------------------------------------------
  // Gravação de nova faixa pelo microfone
  // -------------------------------------------------------------------------
  const botaoAdicionar = secao.querySelector("[data-adicionar-faixa]");
  const painel = secao.querySelector("[data-gravacao-painel]");
  const status = secao.querySelector("[data-gravacao-status]");
  const botaoParar = secao.querySelector("[data-gravacao-parar]");
  const botaoIniciarFaixa = botaoParar;
  const contagemFaixa = secao.querySelector("[data-gravacao-contagem]");
  // Máquina de estados da gravação de faixa (v0.24): um listener só
  // no botão Gravar/Parar, estado explícito e rótulo trocado no
  // mesmo toque. Antes eram dois listeners no mesmo botão e o
  // estado só virava "gravando" no FIM da preparação assíncrona
  // (permissão, loop, ponte nativa — mais lenta na segunda
  // gravação, com retentativa): o toque parecia não ter pegado,
  // o segundo toque caía já no Parar e a tela de salvar aparecia
  // sem gravar (relato dele na v0.23). Estados: pronto,
  // preparando, gravando, parando, pendente (aguardando salvar).
  let estadoFaixa = "pronto";
  let geracaoFaixa = 0; // invalida preparação em curso ao cancelar/sair
  function pintarBotaoGravarFaixa(estado = estadoFaixa) {
    estadoFaixa = estado;
    if (!botaoIniciarFaixa) return;
    botaoIniciarFaixa.dataset.estado = estado;
    botaoIniciarFaixa.classList.toggle("gravando", estado === "gravando");
    botaoIniciarFaixa.disabled = estado === "preparando" || estado === "parando";
    botaoIniciarFaixa.innerHTML =
      estado === "gravando"
        ? '<span aria-hidden="true">■</span> Parar'
        : estado === "preparando"
          ? '<span aria-hidden="true">…</span> Preparando'
          : estado === "parando"
            ? '<span aria-hidden="true">…</span> Parando no fim do ciclo…'
            : '<span aria-hidden="true">●</span> Gravar';
    botaoIniciarFaixa.setAttribute(
      "aria-label",
      estado === "gravando" ? "Parar gravação" : "Gravar faixa de áudio",
    );
  }
  const botaoCancelar = secao.querySelector("[data-gravacao-cancelar]");
  const formNome = secao.querySelector("[data-gravacao-nome]");
  const campoNome = secao.querySelector("[data-gravacao-nome-campo]");
  const botaoDescartar = secao.querySelector("[data-gravacao-descartar]");

  let gravacao = null; // {stream, fonteMic, processador, pedacos, inicioCaptura, taxa, timer}

  function mostrarStatus(texto) {
    if (status) status.textContent = texto;
  }

  function fecharPainel() {
    painel.hidden = true;
    pintarBotaoGravarFaixa("pronto");
    if (contagemFaixa) contagemFaixa.hidden = true;
    formNome.hidden = true;
    mostrarStatus("");
  }

  // Falha de captura (v0.24): painel continua aberto, botão volta
  // para Gravar e o erro EXATO fica no status e no aviso — nunca
  // pula para a tela de salvar com áudio vazio.
  function falharFaixa(mensagem) {
    pararCaptura();
    gravacao = null;
    pararLoop();
    formNome.hidden = true;
    if (contagemFaixa) contagemFaixa.hidden = true;
    pintarBotaoGravarFaixa("pronto");
    mostrarStatus(mensagem);
    avisar(mensagem, "erro");
  }

  function pararCaptura() {
    if (!gravacao) return;
    clearInterval(gravacao.timer);
    clearTimeout(gravacao.timerParada);
    // Captura nativa (v0.18): cancelar solta o AudioRecord na hora
    // — parar, cancelar e sair da tela passam por aqui.
    if (gravacao.nativo && !gravacao.nativoParado) cancelarGravacaoNativa();
    try {
      gravacao.processador?.disconnect();
      gravacao.fonteMic?.disconnect();
      gravacao.mudo?.disconnect();
    } catch {
      // Já desconectado.
    }
    for (const trilha of gravacao.stream?.getTracks?.() || []) trilha.stop();
    esquecerStream(gravacao.stream);
  }

  botaoAdicionar?.addEventListener("click", () => {
    painel.hidden = false;
    // Gravando/preparando/pendente: só mostra o painel como está —
    // resetar aqui era um caminho para o estado dessincronizar.
    if (estadoFaixa !== "pronto") return;
    formNome.hidden = true;
    pintarBotaoGravarFaixa("pronto");
    mostrarStatus("Toque em Gravar: conto 1 ciclo e começo alinhado.");
  });

  async function iniciarGravacaoFaixa() {
    if (estadoFaixa !== "pronto") return;
    const geracao = ++geracaoFaixa;
    const cancelado = () => geracao !== geracaoFaixa || !secao.isConnected;
    painel.hidden = false;
    formNome.hidden = true;
    // Rótulo muda no mesmo toque: a pessoa vê que pegou e um
    // segundo toque durante a preparação é ignorado.
    pintarBotaoGravarFaixa("preparando");
    mostrarStatus("Preparando a gravação…");
    // Gravação nativa (v0.18): dentro do APK, a faixa é capturada
    // pelo AudioRecord do Android (PCM 48 kHz sem o caminho do
    // WebView). Fora do APK ou se a ponte falhar, cai para o
    // getUserMedia/WebAudio de sempre — gravar continua funcionando.
    let usarNativo = gravacaoNativaDisponivel();
    if (!usarNativo && !navigator.mediaDevices?.getUserMedia) {
      falharFaixa(
        "Este aparelho ou navegador não liberou o microfone para o app. " +
          "Verifique a permissão de microfone do Povaria nas configurações do Android.",
      );
      return;
    }
    const ctx = motor.ctx;
    if (!ctx) {
      falharFaixa("Áudio não disponível neste aparelho (sem AudioContext).");
      return;
    }
    mostrarStatus("Pedindo permissão do microfone…");
    let stream = null;
    if (usarNativo) {
      const permitido = await pedirPermissaoGravacaoNativa();
      if (cancelado()) { pararLoop(); return; }
      if (!permitido) {
        // Negada no caminho nativo: não pede de novo pelo WebView
        // (seria o mesmo diálogo do Android duas vezes).
        falharFaixa(
          "Permissão de microfone negada. Libere o microfone para o Povaria " +
            "nas configurações do Android e tente de novo.",
        );
        return;
      }
    } else {
      try {
        // Microfone padrão das Configurações (v0.16): deviceId exato
        // do escolhido (nativo/conectado/específico) na primeira
        // tentativa; se o aparelho recusar, a cadeia cai para o
        // padrão sem perder a gravação.
        const audioEscolhido = await audioComMicrofoneEscolhido(AUDIO_ALTA_QUALIDADE);
        stream = await pedirMidia([
          { audio: audioEscolhido },
          { audio: AUDIO_ALTA_QUALIDADE },
          { audio: AUDIO_SEM_PROCESSAMENTO },
          { audio: true },
        ]);
      } catch (erro) {
        falharFaixa(
          `Não consegui abrir o microfone (${erro?.name || "erro"}: ${erro?.message || "sem detalhe"}). ` +
            "Verifique a permissão do Povaria nas configurações do Android e tente de novo.",
        );
        return;
      }
      if (cancelado()) {
        // Cancelou/saiu da tela enquanto a permissão era pedida.
        for (const trilha of stream.getTracks()) trilha.stop();
        pararLoop();
        return;
      }
    }

    // Loop tocando para gravar ouvindo; se estava parado, começa junto.
    if (!motor.tocando) {
      const tocou = await motor.tocar();
      pintarBotao();
      if (cancelado()) {
        for (const trilha of stream?.getTracks?.() || []) trilha.stop();
        pararLoop();
        return;
      }
      if (!tocou) {
        for (const trilha of stream?.getTracks?.() || []) trilha.stop();
        falharFaixa(
          `Não consegui tocar o loop para gravar junto (áudio do aparelho: ${ctx.state}). Toque em Gravar para tentar de novo.`,
        );
        return;
      }
    }
    await motor.carregar();
    const ciclo = motor.ciclo;
    if (cancelado()) {
      for (const trilha of stream?.getTracks?.() || []) trilha.stop();
      pararLoop();
      return;
    }
    if (!ciclo) {
      for (const trilha of stream?.getTracks?.() || []) trilha.stop();
      falharFaixa("Loop ainda sem áudio para gravar junto.");
      return;
    }

    // Começa exatamente na fronteira do ciclo. A latência total do
    // aparelho é descontada do ponto de corte: a de saída
    // (outputLatency, ou baseLatency) atrasa o loop que a pessoa
    // ouve, e a de entrada (latency da trilha do microfone, quando
    // o aparelho informa) atrasa o que ela toca — somadas, são o
    // deslocamento entre o tempo ouvido e o tempo gravado.
    const trilhaAudio = stream?.getAudioTracks?.()[0];
    const latenciaEntrada = Number(trilhaAudio?.getSettings?.().latency) || 0;
    const latenciaSaida = ctx.outputLatency || ctx.baseLatency || 0;
    const latencia = Math.min(0.35, latenciaSaida + latenciaEntrada);
    let inicioCiclo = motor.proximoInicioCiclo();
    // Se a fronteira está perto demais para descontar a latência
    // (o corte cairia no passado e o começo do ciclo se perderia),
    // espera o ciclo seguinte inteiro.
    while (inicioCiclo - latencia <= ctx.currentTime + 0.05) {
      inicioCiclo += ciclo / motor.taxa;
    }
    const inicioCaptura = inicioCiclo - latencia;

    const fonteMic = stream ? ctx.createMediaStreamSource(stream) : null;
    // Qualidade: estéreo quando o microfone entrega 2 canais
    // (v0.14) e captura via AudioWorklet (v0.15) — PCM copiado na
    // thread de áudio, sem engasgo da thread principal. Sem
    // worklet neste WebView, ScriptProcessor de 4096 (o bloco de
    // 1024 chamava a thread principal ~47×/s). Nos dois caminhos o
    // carimbo é exato (currentTime do bloco no worklet,
    // playbackTime no ScriptProcessor) e o PCM é cru, sem ganho
    // nem atenuação no caminho — a ligação muda ao destino só
    // mantém o grafo vivo.
    const canaisCaptura =
      Number(trilhaAudio?.getSettings?.().channelCount) === 1 ? 1 : 2;
    const mudo = ctx.createGain();
    mudo.gain.value = 0;
    mudo.connect(ctx.destination);

    gravacao = {
      stream,
      fonteMic,
      processador: null,
      mudo,
      viaWorklet: false,
      nativo: false,
      taxaAmostragem: ctx.sampleRate,
      tempoInicioNativo: 0,
      pedacos: [], // {inicio, canais: [Float32Array por canal]}
      canais: canaisCaptura,
      inicioCaptura,
      inicioCiclo,
      taxa: motor.taxa,
      ciclo,
      timer: null,
    };

    if (usarNativo) {
      // O relógio do loop é o ctx.currentTime: o instante de início
      // da captura nativa é o ponto médio da chamada à ponte (a
      // captura começa durante ela). O pré-rolo antes da fronteira
      // do ciclo é aparado na montagem, como no caminho WebAudio, e
      // o ajuste padrão cobre a latência do aparelho.
      const antes = ctx.currentTime;
      const capturaNativa = await iniciarGravacaoNativa();
      const depois = ctx.currentTime;
      if (cancelado()) {
        cancelarGravacaoNativa();
        pararCaptura();
        gravacao = null;
        pararLoop();
        return;
      }
      if (capturaNativa && !capturaNativa.erro) {
        gravacao.nativo = true;
        gravacao.canais = capturaNativa.canais;
        gravacao.taxaAmostragem = capturaNativa.sampleRate;
        gravacao.tempoInicioNativo = (antes + depois) / 2;
      } else {
        gravacao.erroNativo = capturaNativa?.erro || "desconhecido";
        // Ponte recusou/falhou: reserva WebAudio, sem perder a
        // gravação. Se nem o WebAudio abrir, avisa e para o loop.
        cancelarGravacaoNativa();
        usarNativo = false;
        try {
          const audioEscolhido = await audioComMicrofoneEscolhido(AUDIO_ALTA_QUALIDADE);
          stream = await pedirMidia([
            { audio: audioEscolhido },
            { audio: AUDIO_ALTA_QUALIDADE },
            { audio: AUDIO_SEM_PROCESSAMENTO },
            { audio: true },
          ]);
        } catch (erro) {
          falharFaixa(
            `A captura nativa falhou (${gravacao.erroNativo}) e o microfone do WebView também não abriu ` +
              `(${erro?.name || "erro"}: ${erro?.message || "sem detalhe"}). ` +
              "Verifique a permissão do Povaria nas configurações do Android e tente de novo.",
          );
          return;
        }
        if (cancelado()) {
          for (const trilha of stream.getTracks()) trilha.stop();
          pararCaptura();
          gravacao = null;
          pararLoop();
          return;
        }
        gravacao.stream = stream;
        gravacao.fonteMic = ctx.createMediaStreamSource(stream);
        const trilhaReserva = stream.getAudioTracks?.()[0];
        gravacao.canais =
          Number(trilhaReserva?.getSettings?.().channelCount) === 1 ? 1 : 2;
      }
    }
    if (!gravacao.nativo && (await prepararWorkletCaptura(ctx))) {
      try {
        const no = new AudioWorkletNode(ctx, "povaria-captura", {
          numberOfInputs: 1,
          numberOfOutputs: 1,
          channelCount: gravacao.canais,
          channelCountMode: "explicit",
          channelInterpretation: "discrete",
        });
        const capturaWorklet = gravacao;
        no.port.onmessage = (evento) => {
          const { canais, tempo } = evento.data || {};
          if (!canais?.length || gravacao !== capturaWorklet) return;
          // tempo é o currentTime do início do bloco (128 amostras).
          capturaWorklet.pedacos.push({ inicio: tempo, canais });
        };
        gravacao.fonteMic.connect(no);
        no.connect(mudo);
        gravacao.processador = no;
        gravacao.viaWorklet = true;
      } catch {
        gravacao.processador = null;
        gravacao.viaWorklet = false;
      }
    }
    if (!gravacao.nativo && !gravacao.processador) {
      const processador = ctx.createScriptProcessor(4096, gravacao.canais, gravacao.canais);
      gravacao.fonteMic.connect(processador);
      processador.connect(mudo);
      gravacao.processador = processador;
      const capturaScript = gravacao;
      processador.onaudioprocess = (evento) => {
        if (gravacao !== capturaScript) return;
        // PCM cru em Float32, sem compressão nem processamento.
        const canaisBloco = [];
        for (let canal = 0; canal < capturaScript.canais; canal++) {
          canaisBloco.push(
            new Float32Array(evento.inputBuffer.getChannelData(canal)),
          );
        }
        // playbackTime é o instante exato em que este bloco soaria;
        // sem ele, estima pelo relógio atual menos a duração do bloco.
        const fimBloco = evento.playbackTime || ctx.currentTime;
        capturaScript.pedacos.push({
          inicio: fimBloco - canaisBloco[0].length / ctx.sampleRate,
          canais: canaisBloco,
        });
      };
    }
    if (cancelado()) {
      pararCaptura();
      gravacao = null;
      pararLoop();
      return;
    }

    pintarBotaoGravarFaixa("gravando");
    const captura = gravacao;
    const caminho = captura.nativo ? "captura nativa" : "captura WebAudio";
    const atualizar = () => {
      if (gravacao !== captura || estadoFaixa !== "gravando") return;
      const agora = ctx.currentTime;
      if (agora < inicioCiclo) {
        const falta = Math.max(0, inicioCiclo - agora);
        if (contagemFaixa) {
          contagemFaixa.hidden = false;
          contagemFaixa.textContent = `1 ciclo… ${falta.toFixed(1)}s`;
        }
        mostrarStatus(`Prepare-se: contando 1 ciclo… (${caminho})`);
        return;
      }
      if (contagemFaixa) contagemFaixa.hidden = true;
      // Vigia da captura (v0.24): passou 1,5 s do início do ciclo
      // e nada chegou do microfone — falha com o motivo exato em
      // vez de deixar a pessoa tocar para o vazio e cair na tela
      // de salvar com áudio vazio.
      if (agora > inicioCiclo + 1.5) {
        if (captura.nativo) {
          const diag = diagnosticoGravacaoNativa();
          if (diag && diag.bytes === 0) {
            falharFaixa(
              `A captura nativa não está recebendo áudio do microfone (0 bytes após o início do ciclo` +
                `${diag.ultimoErro ? `; ponte: ${diag.ultimoErro}` : ""}). Toque em Gravar para tentar de novo.`,
            );
            return;
          }
        } else if (!captura.pedacos.length) {
          falharFaixa(
            "A captura WebAudio não está recebendo áudio do microfone (nenhum bloco após o início do ciclo). " +
              "Toque em Gravar para tentar de novo.",
          );
          return;
        }
      }
      const ciclos = Math.floor(((agora - inicioCiclo) * captura.taxa) / ciclo) + 1;
      mostrarStatus(`● Gravando (${caminho}) — ciclo ${ciclos}. Toque junto com o loop; ao parar, encerro no fim do ciclo atual.`);
    };
    atualizar();
    captura.timer = setInterval(atualizar, 200);
  }

  // Parar (v0.25, pedido dele): não encerra na hora — aguarda o
  // fim do ciclo atual e encerra automaticamente, para a faixa
  // fechar o ciclo inteiro sem corte. Na contagem inicial, parar
  // continua cancelando (nada gravado ainda). Toque a mais
  // durante a espera é ignorado pelo estado "parando".
  function pararGravacaoFaixa() {
    if (estadoFaixa !== "gravando" || !gravacao?.pedacos) return;
    const ctx = motor.ctx;
    const captura = gravacao;
    const agora = ctx.currentTime;
    if (agora < captura.inicioCiclo) {
      pintarBotaoGravarFaixa("parando");
      finalizarParadaFaixa(agora);
      return;
    }
    const ciclosDecorridos =
      Math.floor(((agora - captura.inicioCiclo) * captura.taxa) / captura.ciclo) + 1;
    const fimCiclo = captura.inicioCiclo + (ciclosDecorridos * captura.ciclo) / captura.taxa;
    const restante = fimCiclo - agora;
    pintarBotaoGravarFaixa("parando");
    if (restante <= 0.03) {
      finalizarParadaFaixa(fimCiclo);
      return;
    }
    mostrarStatus("Parando no fim do ciclo… pode fechar o toque.");
    captura.timerParada = setTimeout(() => {
      if (gravacao !== captura || estadoFaixa !== "parando") return;
      finalizarParadaFaixa(fimCiclo);
    }, restante * 1000);
  }

  async function finalizarParadaFaixa(fim) {
    const ctx = motor.ctx;
    const captura = gravacao;
    if (!captura?.pedacos) return;
    const { pedacos, inicioCaptura, inicioCiclo, taxa, ciclo, canais } = captura;
    if (fim < inicioCiclo) {
      // Ainda na contagem de 1 ciclo: Parar cancela, sem tela de
      // salvar (mesmo comportamento do vídeo). Um toque a mais
      // durante a contagem não pode virar "gravação pronta".
      pararCaptura();
      gravacao = null;
      pararLoop();
      if (contagemFaixa) contagemFaixa.hidden = true;
      pintarBotaoGravarFaixa("pronto");
      mostrarStatus("Contagem cancelada — nada foi gravado. Toque em Gravar para tentar de novo.");
      return;
    }
    let amostrasNativas = 0;
    if (captura.nativo) {
      // PCM16 intercalado da ponte vira um pedaço Float32 por canal,
      // carimbado no instante em que a captura nativa começou — a
      // montagem/aparo abaixo é exatamente a mesma do WebAudio.
      const pcm = pararGravacaoNativa();
      captura.nativoParado = true; // pararCaptura não cancela de novo
      amostrasNativas = pcm?.length || 0;
      if (pcm?.length) {
        const quadros = Math.floor(pcm.length / canais);
        const canaisFloat = Array.from(
          { length: canais },
          () => new Float32Array(quadros),
        );
        for (let i = 0; i < quadros; i++) {
          for (let canal = 0; canal < canais; canal++) {
            canaisFloat[canal][i] = pcm[i * canais + canal] / 32768;
          }
        }
        pedacos.push({ inicio: captura.tempoInicioNativo, canais: canaisFloat });
      }
    }
    pararCaptura();
    pararLoop();
    if (contagemFaixa) contagemFaixa.hidden = true;
    if (captura.viaWorklet) {
      // Blocos do worklet chegam por mensagem: espera a fila drenar
      // para o fim da gravação não se perder. O corte continua
      // sendo o instante do toque (fim, acima).
      await new Promise((resolve) => setTimeout(resolve, 90));
      try { captura.processador?.port?.close(); } catch { /* já fechada */ }
      if (gravacao !== captura) return; // cancelou/saiu enquanto drenava
    }
    // Captura vazia não vira tela de salvar (v0.24): erro exato,
    // painel aberto e botão de volta ao Gravar para tentar de novo.
    const amostrasCapturadas = captura.nativo
      ? amostrasNativas
      : pedacos.reduce((soma, p) => soma + (p.canais[0]?.length || 0), 0);
    if (!amostrasCapturadas) {
      const diag = captura.nativo ? diagnosticoGravacaoNativa() : null;
      falharFaixa(
        captura.nativo
          ? `A captura nativa não devolveu áudio (0 amostras${diag?.ultimoErro ? `; ponte: ${diag.ultimoErro}` : ""}). Toque em Gravar para tentar de novo.`
          : "A captura WebAudio não devolveu áudio (nenhum bloco do microfone). Toque em Gravar para tentar de novo.",
      );
      return;
    }

    // Junta os pedaços a partir do ponto alinhado do ciclo. Na
    // captura nativa a taxa é a do AudioRecord (48 kHz pedidos).
    const taxaAmostragem = captura.taxaAmostragem || ctx.sampleRate;
    const totalAmostras = Math.max(
      0,
      Math.round((fim - inicioCaptura) * taxaAmostragem),
    );
    const brutoPorCanal = Array.from(
      { length: canais },
      () => new Float32Array(totalAmostras),
    );
    for (const pedaco of pedacos) {
      const deslocamento = Math.round(
        (pedaco.inicio - inicioCaptura) * taxaAmostragem,
      );
      for (let canal = 0; canal < canais; canal++) {
        const amostrasCanal = pedaco.canais[canal] || pedaco.canais[0];
        const bruto = brutoPorCanal[canal];
        // Cópia em bloco (sem laço amostra a amostra): recorta só
        // a parte que cai dentro da janela alinhada do ciclo.
        const de = Math.max(0, -deslocamento);
        const ate = Math.min(
          amostrasCanal.length,
          bruto.length - deslocamento,
        );
        if (ate > de) {
          bruto.set(amostrasCanal.subarray(de, ate), deslocamento + de);
        }
      }
    }
    const bruto = brutoPorCanal[0];

    // Apara para ciclos inteiros ao sample: primeiro corta o bruto
    // na duração real exata dos ciclos (no andamento da gravação),
    // depois reamostra para o número exato de amostras do ciclo no
    // BPM original. Sem deslocamento automático por detecção de
    // ataque: um começo intencional (anacruse, entrada adiantada)
    // não pode ser "corrigido" pela máquina — o ajuste fino manual
    // em ms, no detalhe da faixa, cobre o resíduo do aparelho.
    const duracaoBuffer = (bruto.length / taxaAmostragem) * taxa;
    const ciclos = Math.max(1, Math.round(duracaoBuffer / ciclo));
    const amostrasReaisAlvo = Math.round(((ciclos * ciclo) / taxa) * taxaAmostragem);
    const alvoAmostras = Math.round(ciclos * ciclo * taxaAmostragem);
    const amostrasPorCanal = brutoPorCanal.map((brutoCanal) => {
      const aparado = new Float32Array(amostrasReaisAlvo);
      aparado.set(brutoCanal.subarray(0, Math.min(amostrasReaisAlvo, brutoCanal.length)));
      // No andamento original não há reamostragem nenhuma: cópia
      // exata amostra a amostra (a reamostragem linear só entra
      // quando a pessoa gravou com o BPM alterado).
      return amostrasReaisAlvo === alvoAmostras
        ? aparado
        : reamostrarPara(aparado, alvoAmostras);
    });
    // Chiado (v0.17): limpa o fundo antes de qualquer ganho.
    const amostrasLimpas = limparChiado(amostrasPorCanal);
    // Ganho reforçado (v0.22): o microfone nativo grava limpo mas
    // muito baixo, e a normalização conservadora da v0.17 (máx.
    // ~6 dB) deixava a faixa fraca. Agora, DEPOIS da limpeza de
    // chiado (gate + canal mais limpo), o ganho mira nível de
    // verdade: pico até 0,89 e RMS até ~0,20, no máximo ganho 6
    // (~15,5 dB) e nunca clipando. O Volume de entrada das
    // Configurações (0–300%) entra por cima, também sem clipar.
    let pico = 0;
    let somaQuadrados = 0;
    let amostrasContadas = 0;
    for (const amostrasCanal of amostrasLimpas) {
      for (let i = 0; i < amostrasCanal.length; i++) {
        const valor = amostrasCanal[i];
        const absoluto = Math.abs(valor);
        if (absoluto > pico) pico = absoluto;
        somaQuadrados += valor * valor;
        amostrasContadas += 1;
      }
    }
    const rms = amostrasContadas ? Math.sqrt(somaQuadrados / amostrasContadas) : 0;
    const ganhoNorm = pico > 0.01
      ? Math.max(1, Math.min(6, 0.89 / pico, rms > 0 ? Math.max(1, 0.20 / rms) : 6))
      : 1;
    // Volume de entrada das Configurações (v0.21), sem clipar.
    const entrada = volumeEntradaAudio() / 100;
    const ganho = pico > 0
      ? Math.min(ganhoNorm * entrada, 0.98 / pico)
      : ganhoNorm * entrada;
    const intercalado = new Float32Array(alvoAmostras * canais);
    for (let canal = 0; canal < canais; canal++) {
      const amostrasCanal = amostrasLimpas[canal];
      for (let i = 0; i < alvoAmostras; i++) {
        intercalado[i * canais + canal] = amostrasCanal[i] * ganho;
      }
    }

    if (pico === 0) {
      // Chegou amostra, mas é silêncio absoluto: microfone mudo ou
      // ocupado por outro caminho. Erro exato, sem tela de salvar.
      falharFaixa(
        `A captura veio em silêncio absoluto (pico 0 em ${amostrasCapturadas} amostras, ${captura.nativo ? "captura nativa" : "captura WebAudio"}). ` +
          "Confira o microfone escolhido nas Configurações e toque em Gravar para tentar de novo.",
      );
      return;
    }
    // Ajuste padrão (v0.15; 0 ms de fábrica desde a v0.32): com o
    // check ligado nas Configurações, a faixa já nasce com o valor
    // padrão do campo em
    // vez de 0, aplicado na reprodução; dá para refinar depois com
    // o ajuste fino e salvar no áudio.
    const ajusteInicial = ajusteInicialAudioMs();
    gravacao = {
      pendente: {
        pcm: floatParaPcm16(intercalado),
        canais,
        sampleRate: taxaAmostragem,
        ciclos,
        duracaoCiclo: ciclo,
        ajusteMs: ajusteInicial,
        // Loop da faixa nova (v0.33): desativado de fábrica; só
        // nasce marcado com "Loop ativo para novas faixas" ligado
        // nas Configurações > Áudio.
        loop: loopAtivoNovasFaixas(),
      },
    };
    mostrarStatus(
      `Gravação pronta: ${ciclos} ${ciclos === 1 ? "ciclo" : "ciclos"} no tempo do loop, e o loop parou.` +
        (ajusteInicial
          ? ` Ajuste padrão de ${ajusteInicial} ms aplicado.`
          : "") +
        " Dê um nome para salvar.",
    );
    campoNome.value = `Minha faixa ${faixasSalvas.length + 1}`;
    formNome.hidden = false;
    pintarBotaoGravarFaixa("pendente");
    campoNome.focus?.();
    campoNome.select?.();
  }

  // Um listener só no botão Gravar/Parar (v0.24): o estado decide.
  botaoIniciarFaixa?.addEventListener("click", () => {
    if (estadoFaixa === "pronto") iniciarGravacaoFaixa();
    else if (estadoFaixa === "gravando") pararGravacaoFaixa();
    // preparando/parando/pendente: toque ignorado, sem dessincronizar.
  });

  formNome?.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    if (!gravacao?.pendente) return;
    const nome = campoNome.value.trim() || `Minha faixa ${faixasSalvas.length + 1}`;
    const faixa = {
      id: `faixa-${Date.now()}`,
      nome,
      criadaEm: new Date().toISOString(),
      nivel: 0.9,
      ...gravacao.pendente,
    };
    faixasSalvas = [...faixasSalvas, faixa];
    await guardarFaixas(ritmoSlug, loopSlug, faixasSalvas);
    gravacao = null;
    pararLoop();
    fecharPainel();
    avisar(`Faixa “${nome}” salva no mixer.`, "sucesso");
    await carregarFaixasSalvas();
  });

  botaoDescartar?.addEventListener("click", () => {
    geracaoFaixa += 1;
    gravacao = null;
    pararLoop();
    fecharPainel();
    avisar("Gravação descartada.", "info");
  });

  botaoCancelar?.addEventListener("click", () => {
    // Invalida também uma preparação ainda em curso: ela não pode
    // ligar a captura depois do cancelamento.
    geracaoFaixa += 1;
    pararCaptura();
    gravacao = null;
    pararLoop();
    fecharPainel();
    avisar("Gravação cancelada.", "info");
  });

  // -------------------------------------------------------------------------
  // Gravação de vídeo tocando junto com o loop (v0.10)
  // -------------------------------------------------------------------------
  const botaoVideo = secao.querySelector("[data-gravar-video]");
  const modalVideo = secao.querySelector("[data-video-modal]");
  const botaoVideoFechar = secao.querySelector("[data-video-fechar]");
  const painelVideo = secao.querySelector("[data-video-painel]");
  const previaVideo = secao.querySelector("[data-video-previa]");
  const statusVideo = secao.querySelector("[data-video-status]");
  const botaoVideoParar = secao.querySelector("[data-video-parar]");
  const botaoVideoCancelar = secao.querySelector("[data-video-cancelar]");
  const tempoVideo = secao.querySelector("[data-video-tempo]");
  const contagemVideo = secao.querySelector("[data-video-contagem]");
  // Máquina de estados do vídeo (v0.24), mesmo desenho da faixa:
  // pronto, preparando, gravando, parando, pendente. Um listener
  // só no botão Gravar/Parar e rótulo trocado no mesmo toque —
  // preparação lenta (câmera/microfone) não pode fazer o segundo
  // toque cair no Parar e pular para salvar sem gravar.
  let estadoVideo = "pronto";
  let geracaoVideo = 0;
  function pintarBotaoGravarVideo(estado = estadoVideo) {
    estadoVideo = estado;
    if (!botaoVideoParar) return;
    botaoVideoParar.dataset.estado = estado;
    botaoVideoParar.classList.toggle("gravando", estado === "gravando");
    botaoVideoParar.disabled = estado === "preparando" || estado === "parando";
    botaoVideoParar.innerHTML =
      estado === "gravando"
        ? '<span aria-hidden="true">■</span> Parar'
        : estado === "preparando"
          ? '<span aria-hidden="true">…</span> Preparando'
          : estado === "parando"
            ? '<span aria-hidden="true">…</span> Parando no fim do ciclo…'
            : '<span aria-hidden="true">●</span> Gravar';
    if (botaoVideoFechar) {
      // Fechar a janela só no estado pronto (prévia): gravando,
      // quem manda é o Parar (fim do ciclo) ou o Cancelar.
      botaoVideoFechar.disabled = estado !== "pronto";
    }
    botaoVideoParar.setAttribute(
      "aria-label",
      estado === "gravando" ? "Parar vídeo" : "Gravar vídeo",
    );
  }
  const formVideoNome = secao.querySelector("[data-video-nome-form]");
  const campoVideoNome = secao.querySelector("[data-video-nome-campo]");
  const botaoVideoDescartar = secao.querySelector("[data-video-descartar]");

  // Lista simples dos vídeos deste ritmo, com menu ⋮ (mesma da aba
  // Meus Arquivos), dentro do painel Ações.
  const caixaVideosRitmo = secao.querySelector("[data-videos-ritmo]");
  const listaVideosRitmo = secao.querySelector("[data-videos-ritmo-lista]");
  async function carregarVideosDoRitmo() {
    if (!caixaVideosRitmo || !listaVideosRitmo) return;
    const doRitmo = (await lerVideos()).filter((v) => v.ritmo === ritmoSlug);
    caixaVideosRitmo.hidden = !doRitmo.length;
    listaVideosRitmo.innerHTML = doRitmo.length ? renderListaVideos(doRitmo) : "";
    for (const img of listaVideosRitmo.querySelectorAll("img[data-midia]")) {
      const embutida = globalThis.__POVARIA_MIDIAS__?.[img.dataset.midia];
      if (embutida) img.src = embutida;
    }
    await ligarListaVideos(listaVideosRitmo, () => carregarVideosDoRitmo());
  }
  carregarVideosDoRitmo();

  // Painel Ações (v0.22): oculto por padrão, abre ao clicar.
  const botaoPainelAcoes = secao.querySelector("[data-painel-acoes-botao]");
  const painelAcoes = secao.querySelector("[data-painel-acoes]");
  botaoPainelAcoes?.addEventListener("click", () => {
    const abrir = painelAcoes.hidden;
    painelAcoes.hidden = !abrir;
    botaoPainelAcoes.setAttribute("aria-expanded", String(abrir));
    const seta = botaoPainelAcoes.querySelector("[data-painel-acoes-seta]");
    if (seta) seta.textContent = abrir ? "▾" : "▸";
  });

  // Áudios exportados com o loop atual, dentro do painel Ações.
  const caixaAudiosLoop = secao.querySelector("[data-audios-loop]");
  const listaAudiosLoop = secao.querySelector("[data-audios-loop-lista]");
  async function carregarAudiosDoLoop() {
    if (!caixaAudiosLoop || !listaAudiosLoop) return;
    const doLoop = (await lerAudios()).filter((a) => a.loop === loopSlug);
    caixaAudiosLoop.hidden = !doLoop.length;
    listaAudiosLoop.innerHTML = doLoop.length ? renderListaAudios(doLoop) : "";
    await ligarListaAudios(listaAudiosLoop, () => carregarAudiosDoLoop());
  }
  carregarAudiosDoLoop();

  let gravacaoVideo = null;
  // {stream, recorder, recorderLoop, pedacos, pedacosLoop,
  //  inicioGravacao, limite, timer, mimeType, pendente, fontePreview,
  //  recorderRemix, remixando}
  // Trilhas separadas (v0.14): o recorder principal grava vídeo +
  // microfone; o recorderLoop grava só a saída do mixer. É isso que
  // permite a etapa "Ajuste o áudio de vídeo" deslocar o loop em
  // relação ao vídeo ANTES da mixagem final, ao salvar.

  const caixaAjusteVideo = secao.querySelector("[data-video-ajuste]");
  const previaAjusteVideo = secao.querySelector("[data-video-ajuste-previa]");
  const valorAjusteVideo = secao.querySelector("[data-video-ajuste-valor]");

  // Salvamento em background (v0.25, pedido dele): ao tocar
  // Salvar, a janela fecha e a mixagem roda sem bloquear o app,
  // com aviso de progresso e cancelar — dá para navegar para
  // outra tela enquanto salva. Cancelar descarta o parcial; se
  // a pessoa ainda estiver nesta tela, volta à etapa de ajuste.
  function mostrarStatusVideo(texto) {
    if (statusVideo) statusVideo.textContent = texto;
  }

  function pararFontePreview() {
    try { gravacaoVideo?.fontePreview?.stop(); } catch { /* já parada */ }
    if (gravacaoVideo) gravacaoVideo.fontePreview = null;
  }

  function fecharPainelVideo() {
    pararFontePreview();
    if (previaAjusteVideo) {
      previaAjusteVideo.pause?.();
      previaAjusteVideo.removeAttribute("src");
    }
    if (gravacaoVideo?.pendente?.urlPreview) {
      URL.revokeObjectURL(gravacaoVideo.pendente.urlPreview);
    }
    if (caixaAjusteVideo) caixaAjusteVideo.hidden = true;
    painelVideo.hidden = true;
    if (modalVideo) modalVideo.hidden = true;
    pintarBotaoGravarVideo("pronto");
    if (tempoVideo) tempoVideo.hidden = true;
    if (contagemVideo) contagemVideo.hidden = true;
    previaVideo.hidden = true;
    previaVideo.srcObject = null;
    mostrarStatusVideo("");
  }

  function pararStreamVideo() {
    if (!gravacaoVideo) return;
    clearInterval(gravacaoVideo.timer);
    clearTimeout(gravacaoVideo.timerParada);
    try { gravacaoVideo.pararEspelho?.(); } catch { /* já parado */ }
    gravacaoVideo.pararEspelho = null;
    for (const trilha of gravacaoVideo.stream?.getTracks() || []) trilha.stop();
    esquecerStream(gravacaoVideo.stream);
  }

  // Espelhado (v0.27, pedido dele): com a opção ligada e câmera
  // frontal, a imagem é desenhada invertida num canvas e é essa
  // trilha que grava — a prévia usa a mesma inversão por CSS.
  // Sem canvas/captureStream, grava a trilha original.
  function espelharFrontal() {
    return espelharVideo() && cameraVideo() !== "traseira";
  }
  function trilhaVideoParaGravar(stream) {
    const trilhas = stream.getVideoTracks
      ? stream.getVideoTracks()
      : stream.getTracks().filter((t) => t.kind === "video");
    const original = trilhas[0] || null;
    if (!espelharFrontal() || !original) return { trilha: original, parar: null };
    try {
      const resolucao = RESOLUCOES_VIDEO[resolucaoVideo()];
      const canvas = document.createElement("canvas");
      canvas.width = previaVideo.videoWidth || resolucao.largura;
      canvas.height = previaVideo.videoHeight || resolucao.altura;
      const ctx2d = canvas.getContext("2d");
      if (!ctx2d || !canvas.captureStream) {
        return { trilha: original, parar: null };
      }
      let desenhando = true;
      const desenhar = () => {
        if (!desenhando) return;
        try {
          ctx2d.save();
          ctx2d.translate(canvas.width, 0);
          ctx2d.scale(-1, 1);
          ctx2d.drawImage(previaVideo, 0, 0, canvas.width, canvas.height);
          ctx2d.restore();
        } catch { /* quadro ainda sem imagem */ }
        requestAnimationFrame(desenhar);
      };
      desenhar();
      const trilha = canvas.captureStream(30).getVideoTracks()[0];
      if (!trilha) { desenhando = false; return { trilha: original, parar: null }; }
      return {
        trilha,
        parar: () => {
          desenhando = false;
          try { trilha.stop(); } catch { /* já parada */ }
        },
      };
    } catch {
      return { trilha: original, parar: null };
    }
  }

  function pararRecordersVideo() {
    for (const recorder of [gravacaoVideo?.recorder, gravacaoVideo?.recorderLoop]) {
      if (recorder?.state === "recording") {
        try { recorder.stop(); } catch { /* já parado */ }
      }
    }
  }

  function capturarMiniatura() {
    try {
      if (!previaVideo.videoWidth || !previaVideo.videoHeight) return null;
      const escala = Math.min(1, 320 / previaVideo.videoWidth);
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(previaVideo.videoWidth * escala);
      canvas.height = Math.round(previaVideo.videoHeight * escala);
      const ctx2d = canvas.getContext("2d");
      if (!ctx2d) return null;
      if (espelharFrontal()) {
        ctx2d.translate(canvas.width, 0);
        ctx2d.scale(-1, 1);
      }
      ctx2d.drawImage(previaVideo, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL("image/jpeg", 0.7);
    } catch {
      return null;
    }
  }

  // Formato de compartilhamento (v0.27, pedido dele): o vídeo
  // novo grava no formato escolhido nas Configurações (MP4 ou
  // WebM); se o aparelho não gravar nele, cai para o outro e a
  // tela avisa (reserva: true) — nunca finge o formato.
  function mimeSuportado() {
    if (typeof MediaRecorder === "undefined") {
      return { mime: null, formatoReal: null, reserva: false };
    }
    const escolhido = formatoCompartilhamentoVideo();
    const porFormato = {
      mp4: ["video/mp4;codecs=avc1,mp4a.40.2", "video/mp4"],
      webm: ["video/webm;codecs=vp8,opus", "video/webm;codecs=vp9,opus", "video/webm"],
    };
    const ordem = escolhido === "mp4" ? ["mp4", "webm"] : ["webm", "mp4"];
    for (const formato of ordem) {
      for (const mime of porFormato[formato]) {
        if (!MediaRecorder.isTypeSupported || MediaRecorder.isTypeSupported(mime)) {
          return { mime, formatoReal: formato, reserva: formato !== escolhido };
        }
      }
    }
    return { mime: "", formatoReal: null, reserva: true };
  }

  function mimeAudioSuportado() {
    if (typeof MediaRecorder === "undefined") return "";
    for (const mime of ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"]) {
      if (!MediaRecorder.isTypeSupported || MediaRecorder.isTypeSupported(mime)) {
        return mime;
      }
    }
    return "";
  }

  // A remixagem final usa captureStream do elemento de vídeo; sem
  // ele (navegador antigo), grava já mixado como na v0.13 e a etapa
  // de ajuste fica só como preview, sem deslocamento aplicável.
  function remixSuportado() {
    return Boolean(
      typeof HTMLVideoElement !== "undefined" &&
        HTMLVideoElement.prototype.captureStream,
    );
  }

  function pintarAjusteVideo() {
    pintarCicloMs();
    const pendente = gravacaoVideo?.pendente;
    if (valorAjusteVideo) {
      valorAjusteVideo.textContent = `${pendente?.ajusteMs || 0} ms`;
    }
    const passo = passoAjusteFinoVideoMs();
    const menos = secao.querySelector("[data-video-ajuste-menos]");
    const mais = secao.querySelector("[data-video-ajuste-mais]");
    if (menos) menos.textContent = `−${passo} ms`;
    if (mais) mais.textContent = `+${passo} ms`;
    const semAjuste = !pendente?.bufferLoop;
    for (const botao of secao.querySelectorAll(
      "[data-video-ajuste-menos], [data-video-ajuste-mais], [data-video-ajuste-zerar]",
    )) {
      botao.disabled = semAjuste;
    }
  }

  // Preview da etapa: o vídeo (com o microfone) toca no elemento e
  // o loop gravado toca por WebAudio, deslocado pelo ajuste —
  // positivo atrasa o loop, negativo adianta.
  function tocarLoopDoPreview() {
    const pendente = gravacaoVideo?.pendente;
    const ctx = motor.ctx;
    pararFontePreview();
    if (!pendente?.bufferLoop || !ctx || previaAjusteVideo.paused) return;
    const fonte = ctx.createBufferSource();
    fonte.buffer = pendente.bufferLoop;
    fonte.connect(ctx.destination);
    const ajuste = (pendente.ajusteMs || 0) / 1000;
    const posicaoLoop = (previaAjusteVideo.currentTime || 0) - ajuste;
    if (posicaoLoop < 0) {
      fonte.start(ctx.currentTime - posicaoLoop, 0);
    } else if (posicaoLoop < pendente.bufferLoop.duration) {
      fonte.start(ctx.currentTime, posicaoLoop);
    } else {
      return;
    }
    gravacaoVideo.fontePreview = fonte;
  }
  previaAjusteVideo?.addEventListener("play", tocarLoopDoPreview);
  previaAjusteVideo?.addEventListener("pause", pararFontePreview);
  previaAjusteVideo?.addEventListener("seeked", tocarLoopDoPreview);
  previaAjusteVideo?.addEventListener("ended", pararFontePreview);

  function aplicarAjusteVideo(novoMs) {
    const pendente = gravacaoVideo?.pendente;
    if (!pendente) return;
    pendente.ajusteMs = Math.max(-10000, Math.min(10000, novoMs));
    pintarAjusteVideo();
    tocarLoopDoPreview();
  }
  secao.querySelector("[data-video-ajuste-menos]")?.addEventListener("click", () =>
    aplicarAjusteVideo((gravacaoVideo?.pendente?.ajusteMs || 0) - passoAjusteFinoVideoMs()),
  );
  secao.querySelector("[data-video-ajuste-mais]")?.addEventListener("click", () =>
    aplicarAjusteVideo((gravacaoVideo?.pendente?.ajusteMs || 0) + passoAjusteFinoVideoMs()),
  );
  secao.querySelector("[data-video-ajuste-zerar]")?.addEventListener("click", () =>
    aplicarAjusteVideo(0),
  );

  // Mixagem final ao salvar: reproduz o vídeo gravado capturando a
  // trilha de imagem, mistura o microfone do próprio vídeo com o
  // loop deslocado pelo ajuste e regrava tudo num arquivo só.
  // É em tempo real (dura o tempo do vídeo) — limite do WebView,
  // que não tem editor/muxer de vídeo; o progresso é mostrado.
  async function remixarVideo(pendente, controle) {
    const ctx = motor.ctx;
    const video = document.createElement("video");
    video.playsInline = true;
    video.src = pendente.urlPreview;
    const erroCancelado = () => {
      const erro = new Error("salvamento cancelado");
      erro.name = "SalvamentoCancelado";
      return erro;
    };
    await Promise.race([
      new Promise((resolve) => {
        let pronto = false;
        const concluir = () => { if (!pronto) { pronto = true; resolve(); } };
        video.addEventListener("loadedmetadata", concluir, { once: true });
        setTimeout(concluir, 3000);
      }),
      controle?.promessaCancelamento || new Promise(() => {}),
    ]);
    if (controle?.cancelado) throw erroCancelado();
    const destino = ctx.createMediaStreamDestination();
    const fonteMic = ctx.createMediaElementSource(video);
    fonteMic.connect(destino);
    const fonteLoop = ctx.createBufferSource();
    fonteLoop.buffer = pendente.bufferLoop;
    fonteLoop.connect(destino);
    const captura = video.captureStream();
    const trilhas = [
      ...captura.getVideoTracks(),
      ...destino.stream.getAudioTracks(),
    ];
    const recorder = new MediaRecorder(new MediaStream(trilhas), {
      ...(pendente.mimeType ? { mimeType: pendente.mimeType } : {}),
      videoBitsPerSecond:
        RESOLUCOES_VIDEO[resolucaoVideo()].bitsPorSegundo,
      audioBitsPerSecond: 192_000,
    });
    gravacaoVideo.recorderRemix = recorder;
    const pedacos = [];
    recorder.ondataavailable = (evento) => {
      if (evento.data && evento.data.size) pedacos.push(evento.data);
    };
    const blobFinal = new Promise((resolve, reject) => {
      recorder.onstop = () =>
        resolve(new Blob(pedacos, { type: pendente.mimeType }));
      recorder.onerror = () => reject(new Error("remixagem falhou"));
    });
    const progresso = setInterval(() => {
      const fracao = pendente.duracaoSegundos
        ? (video.currentTime || 0) / pendente.duracaoSegundos
        : 0;
      controle?.aoProgresso?.(
        fracao,
        `Salvando o vídeo… ${formatarDuracao(video.currentTime || 0)} de ${formatarDuracao(pendente.duracaoSegundos)}`,
      );
    }, 300);
    try {
      recorder.start(250);
      const ajuste = (pendente.ajusteMs || 0) / 1000;
      if (ajuste >= 0) fonteLoop.start(ctx.currentTime + ajuste, 0);
      else fonteLoop.start(ctx.currentTime, -ajuste);
      await video.play();
      await Promise.race([
        new Promise((resolve) => {
          let feito = false;
          const concluir = () => { if (!feito) { feito = true; resolve(); } };
          video.addEventListener("ended", concluir, { once: true });
          setTimeout(concluir, (pendente.duracaoSegundos + 10) * 1000);
        }),
        controle?.promessaCancelamento || new Promise(() => {}),
      ]);
      try { fonteLoop.stop(); } catch { /* já terminou */ }
      video.pause?.();
      if (recorder.state !== "inactive") recorder.stop();
      const blob = await blobFinal;
      // Cancelou: o arquivo parcial é descartado, nada é salvo.
      if (controle?.cancelado) throw erroCancelado();
      return blob;
    } finally {
      clearInterval(progresso);
      if (gravacaoVideo) gravacaoVideo.recorderRemix = null;
      video.pause?.();
      video.removeAttribute("src");
    }
  }

  async function finalizarGravacaoVideo() {
    const ctx = motor.ctx;
    const duracao = gravacaoVideo.inicioGravacao
      ? (gravacaoVideo.fimAlvo || ctx.currentTime) - gravacaoVideo.inicioGravacao
      : 0;
    const blobVideo = new Blob(gravacaoVideo.pedacos, {
      type: gravacaoVideo.mimeType,
    });
    const blobLoop = gravacaoVideo.recorderLoop
      ? new Blob(gravacaoVideo.pedacosLoop, { type: gravacaoVideo.mimeLoop })
      : null;
    const miniatura = capturarMiniatura();
    pararStreamVideo();
    pararLoop();
    if (tempoVideo) tempoVideo.hidden = true;
    if (contagemVideo) contagemVideo.hidden = true;
    previaVideo.hidden = true;
    previaVideo.srcObject = null;
    if (!blobVideo.size) {
      // Vídeo vazio não vira etapa de ajuste/salvar (v0.24): erro
      // exato, painel aberto para gravar de novo.
      gravacaoVideo = null;
      pintarBotaoGravarVideo("pronto");
      const mensagem =
        "A gravação de vídeo não devolveu dados (0 bytes do MediaRecorder). " +
        "Toque em Gravar vídeo para tentar de novo.";
      mostrarStatusVideo(mensagem);
      avisar(mensagem, "erro");
      return;
    }
    pintarBotaoGravarVideo("pendente");

    let bufferLoop = null;
    if (blobLoop?.size) {
      try {
        bufferLoop = await ctx.decodeAudioData(await blobLoop.arrayBuffer());
      } catch {
        bufferLoop = null;
      }
    }
    gravacaoVideo.pendente = {
      blobVideo,
      blobLoop,
      bufferLoop,
      // Sem remix (navegador sem captureStream) o arquivo já saiu
      // mixado da gravação; com remix, o blob final nasce no salvar.
      blobFinal: gravacaoVideo.recorderLoop ? null : blobVideo,
      mimeType: gravacaoVideo.mimeType,
      duracaoSegundos: Math.round(duracao),
      miniatura,
      // Ajuste padrão de vídeo (v0.15; 0 ms de fábrica desde a
      // v0.32): com o check ligado, a etapa já abre com o valor do
      // campo das Configurações; ele refina com ±passo antes de salvar.
      ajusteMs: ajusteInicialVideoMs(),
      urlPreview: URL.createObjectURL(blobVideo),
    };
    previaAjusteVideo.src = gravacaoVideo.pendente.urlPreview;
    caixaAjusteVideo.hidden = false;
    pintarAjusteVideo();
    mostrarStatusVideo(
      bufferLoop
        ? `Vídeo gravado (${formatarDuracao(duracao)}) e o loop parou. Ajuste o áudio de vídeo e salve.`
        : `Vídeo gravado (${formatarDuracao(duracao)}) e o loop parou. Dê um nome para salvar em Meus Arquivos.`,
    );
    const existentes = await lerVideos();
    campoVideoNome.value = `Vídeo ${secao.dataset.ritmoNome || ""}${secao.dataset.variacaoNome ? ` — ${secao.dataset.variacaoNome}` : ""} ${existentes.length + 1}`.trim();
  }

  botaoVideo?.addEventListener("click", async () => {
    if (modalVideo) modalVideo.hidden = false;
    painelVideo.hidden = false;
    // Gravando/preparando/pendente: só mostra o painel como está.
    if (estadoVideo !== "pronto") return;
    const geracao = ++geracaoVideo;
    const cancelado = () => geracao !== geracaoVideo || !secao.isConnected;
    pintarBotaoGravarVideo("preparando");
    if (caixaAjusteVideo) caixaAjusteVideo.hidden = true;
    if (!navigator.mediaDevices?.getUserMedia) {
      pararLoop();
      fecharPainelVideo();
      avisar(
        "Este aparelho ou navegador não liberou câmera e microfone para o app. " +
          "Verifique as permissões do Povaria nas configurações do Android.",
        "erro",
      );
      return;
    }
    if (typeof MediaRecorder === "undefined") {
      pararLoop();
      fecharPainelVideo();
      avisar("Este aparelho não suporta gravação de vídeo no app.", "erro");
      return;
    }
    const ctx = motor.ctx;
    if (!ctx) {
      pararLoop();
      fecharPainelVideo();
      avisar("Áudio não disponível neste aparelho.", "erro");
      return;
    }
    mostrarStatusVideo("Pedindo permissão de câmera e microfone…");
    const resolucao = RESOLUCOES_VIDEO[resolucaoVideo()];
    const videoPedido = {
      facingMode: { ideal: cameraVideo() === "traseira" ? "environment" : "user" },
      width: { ideal: resolucao.largura },
      height: { ideal: resolucao.altura },
      frameRate: { ideal: 30 },
    };
    let stream;
    try {
      // Mesmo microfone padrão das Configurações da faixa (v0.16).
      const audioEscolhido = await audioComMicrofoneEscolhido(AUDIO_ALTA_QUALIDADE);
      stream = await pedirMidia([
        { video: videoPedido, audio: audioEscolhido },
        { video: videoPedido, audio: AUDIO_ALTA_QUALIDADE },
        { video: videoPedido, audio: AUDIO_SEM_PROCESSAMENTO },
        { video: true, audio: true },
      ]);
    } catch (erro) {
      pararLoop();
      fecharPainelVideo();
      avisar(
        `Não consegui abrir câmera e microfone (${erro?.name || "erro"}: ${erro?.message || "sem detalhe"}). ` +
          "Libere as duas permissões para o Povaria nas configurações do Android e tente de novo.",
        "erro",
      );
      return;
    }

    if (cancelado()) {
      for (const trilha of stream.getTracks()) trilha.stop();
      pararLoop();
      return;
    }
    previaVideo.srcObject = stream;
    previaVideo.classList.toggle("espelhada", espelharFrontal());
    previaVideo.hidden = false;
    previaVideo.play?.()?.catch?.(() => {});
    // Só prévia: nada grava até tocar em Gravar (v0.21).
    gravacaoVideo = { stream, preparado: true, recorder: null, recorderLoop: null,
      pedacos: [], pedacosLoop: [], inicioGravacao: null, timer: null, pendente: null };
    pintarBotaoGravarVideo("pronto");
    mostrarStatusVideo("Confira o enquadramento e toque em Gravar: conto 1 ciclo e começo.");
  });

  async function iniciarGravacaoVideo() {
    if (estadoVideo !== "pronto") return;
    const stream = gravacaoVideo?.stream;
    if (!stream || gravacaoVideo.pendente) return;
    const ctx = motor.ctx;
    if (!ctx) return;
    const geracao = ++geracaoVideo;
    const cancelado = () => geracao !== geracaoVideo || !secao.isConnected;
    pintarBotaoGravarVideo("preparando");
    mostrarStatusVideo("Preparando a gravação do vídeo…");
    if (!motor.tocando) {
      const tocou = await motor.tocar();
      pintarBotao();
      if (cancelado()) { pararLoop(); return; }
      if (!tocou) {
        pintarBotaoGravarVideo("pronto");
        avisar("Não consegui tocar o loop para gravar junto.", "erro");
        return;
      }
    }
    await motor.carregar();
    if (cancelado()) { pararLoop(); return; }
    if (!motor.ciclo || !secao.isConnected) {
      pintarBotaoGravarVideo("pronto");
      if (secao.isConnected) avisar("Loop ainda sem áudio para gravar junto.", "erro");
      return;
    }

    // Saída do mixer (canais ativos, volumes e mudo) numa trilha
    // própria, SEM atraso: o deslocamento é decidido depois, na
    // etapa de ajuste, e aplicado na mixagem final.
    const destino = motor.ligarDestinoGravacao(0);
    if (!destino) {
      for (const trilha of stream.getTracks()) trilha.stop();
      pararLoop();
      fecharPainelVideo();
      avisar("Este aparelho não suporta gravar o áudio do mixer no vídeo.", "erro");
      return;
    }

    const formatoVideo = mimeSuportado();
    const mimeType = formatoVideo.mime;
    if (formatoVideo.reserva && formatoVideo.formatoReal) {
      avisar(
        `Este aparelho não grava em ${formatoCompartilhamentoVideo().toUpperCase()}; ` +
        `o vídeo sai em ${formatoVideo.formatoReal.toUpperCase()}.`,
        "info",
      );
    }
    const opcoesVideo = {
      ...(mimeType ? { mimeType } : {}),
      videoBitsPerSecond:
        RESOLUCOES_VIDEO[resolucaoVideo()].bitsPorSegundo,
      audioBitsPerSecond: 192_000,
    };
    const espelho = trilhaVideoParaGravar(stream);
    let recorder;
    let recorderLoop = null;
    let mimeLoop = "";
    try {
      if (remixSuportado()) {
        // Vídeo + microfone com volume de entrada (v0.21): o mic
        // passa por um ganho (limitado, sem clipar por construção
        // do teto de 150%) antes de entrar no recorder.
        let streamGravacao = stream;
        try {
          const destinoMic = ctx.createMediaStreamDestination();
          const ganhoMic = ctx.createGain();
          ganhoMic.gain.value = Math.min(3, volumeEntradaVideo() / 100);
          ctx.createMediaStreamSource(stream).connect(ganhoMic);
          ganhoMic.connect(destinoMic);
          const trilhasV = espelho.trilha ? [espelho.trilha] : [];
          const trilhasA = destinoMic.stream.getAudioTracks
            ? destinoMic.stream.getAudioTracks() : destinoMic.stream.getTracks();
          streamGravacao = new MediaStream([...trilhasV, ...trilhasA]);
        } catch { streamGravacao = stream; }
        recorder = new MediaRecorder(streamGravacao, opcoesVideo);
        mimeLoop = mimeAudioSuportado();
        recorderLoop = new MediaRecorder(destino.stream, {
          ...(mimeLoop ? { mimeType: mimeLoop } : {}),
          audioBitsPerSecond: 256_000,
        });
      } else {
        // Sem captureStream não há remix: mixa já na gravação
        // (loop + microfone), como até a v0.13.
        const fonteMic = stream ? ctx.createMediaStreamSource(stream) : null;
        fonteMic.connect(destino);
        const trilhasVideo = espelho.trilha ? [espelho.trilha] : [];
        const trilhasAudio = destino.stream.getAudioTracks
          ? destino.stream.getAudioTracks()
          : destino.stream.getTracks();
        recorder = new MediaRecorder(
          new MediaStream([...trilhasVideo, ...trilhasAudio]),
          opcoesVideo,
        );
      }
    } catch {
      espelho.parar?.();
      for (const trilha of stream.getTracks()) trilha.stop();
      pararLoop();
      fecharPainelVideo();
      avisar("Este aparelho não suporta gravação de vídeo no app.", "erro");
      return;
    }

    // Contagem de 1 ciclo (v0.21): grava a partir do próximo
    // início de ciclo.
    const inicioAlvo = motor.proximoInicioCiclo();
    const limite = limiteVideoSegundos();
    gravacaoVideo = {
      stream,
      recorder,
      recorderLoop,
      pararEspelho: espelho.parar,
      pedacos: [],
      pedacosLoop: [],
      inicioAlvo,
      inicioGravacao: null,
      limite,
      mimeType: recorder.mimeType || mimeType || "video/webm",
      mimeLoop: recorderLoop?.mimeType || mimeLoop || "audio/webm",
      timer: null,
      pendente: null,
      fontePreview: null,
      recorderRemix: null,
      remixando: false,
      parados: 0,
    };
    const capturaVideo = gravacaoVideo;
    const aoPararUm = () => {
      if (gravacaoVideo !== capturaVideo) return; // cancelou/trocou
      capturaVideo.parados += 1;
      const total = capturaVideo.recorderLoop ? 2 : 1;
      if (capturaVideo.parados >= total) finalizarGravacaoVideo();
    };
    recorder.ondataavailable = (evento) => {
      if (evento.data && evento.data.size) capturaVideo.pedacos.push(evento.data);
    };
    recorder.onstop = aoPararUm;
    if (recorderLoop) {
      recorderLoop.ondataavailable = (evento) => {
        if (evento.data && evento.data.size) {
          capturaVideo.pedacosLoop.push(evento.data);
        }
      };
      recorderLoop.onstop = aoPararUm;
    }

    pintarBotaoGravarVideo("gravando");
    const atualizar = () => {
      if (!gravacaoVideo || estadoVideo !== "gravando") return;
      const agora = ctx.currentTime;
      if (!gravacaoVideo.inicioGravacao) {
        const ciclosRestantes = Math.max(
          0,
          Math.ceil(((inicioAlvo - agora) * motor.taxa) / motor.ciclo),
        );
        if (agora >= inicioAlvo) {
          gravacaoVideo.inicioGravacao = agora;
          try {
            // Os dois recorders começam no mesmo instante: é o que
            // mantém vídeo+microfone e loop alinhados entre si.
            recorder.start(250);
            recorderLoop?.start(250);
          } catch {
            pararStreamVideo();
            pararLoop();
            gravacaoVideo = null;
            fecharPainelVideo();
            avisar("Não consegui iniciar a gravação do vídeo.", "erro");
            return;
          }
        } else {
          if (contagemVideo) {
            contagemVideo.hidden = false;
            contagemVideo.textContent = `1 ciclo… ${Math.max(0, inicioAlvo - agora).toFixed(1)}s`;
          }
          mostrarStatusVideo("Prepare-se: contando 1 ciclo…");
          return;
        }
      }
      if (contagemVideo) contagemVideo.hidden = true;
      const decorrido = agora - gravacaoVideo.inicioGravacao;
      if (tempoVideo) {
        tempoVideo.hidden = false;
        tempoVideo.textContent = limite > 0
          ? `${formatarDuracao(decorrido)} / ${formatarDuracao(limite)}`
          : formatarDuracao(decorrido);
      }
      if (limite > 0 && decorrido >= limite) {
        mostrarStatusVideo("Tempo limite atingido, encerrando o vídeo…");
        gravacaoVideo.fimAlvo = gravacaoVideo.inicioGravacao + limite;
        pintarBotaoGravarVideo("parando");
        pararRecordersVideo();
        clearInterval(gravacaoVideo.timer);
        return;
      }
      mostrarStatusVideo(
        limite > 0
          ? `● Gravando vídeo — ${formatarDuracao(decorrido)} de ${formatarDuracao(limite)} (restam ${formatarDuracao(limite - decorrido)}).`
          : `● Gravando vídeo — ${formatarDuracao(decorrido)}.`,
      );
    };
    atualizar();
    gravacaoVideo.timer = setInterval(atualizar, 200);
  }

  // Parar (v0.25, pedido dele): aguarda o fim do ciclo atual e
  // encerra automaticamente — o vídeo fecha o ciclo inteiro.
  // Na contagem inicial, parar cancela. O tempo limite, se vier
  // antes do fim do ciclo, encerra no limite.
  function pararGravacaoVideo() {
    if (estadoVideo !== "gravando" || !gravacaoVideo) return;
    pintarBotaoGravarVideo("parando");
    if (!gravacaoVideo.inicioGravacao) {
      // Ainda na contagem: cancela sem gravar e para o loop — sem
      // etapa de ajuste/salvar.
      geracaoVideo += 1;
      pararStreamVideo();
      gravacaoVideo = null;
      pararLoop();
      fecharPainelVideo();
      avisar("Contagem cancelada — nada foi gravado.", "info");
      return;
    }
    const ctx = motor.ctx;
    const agora = ctx.currentTime;
    const capturaVideo = gravacaoVideo;
    const cicloSegundos = motor.ciclo / motor.taxa;
    const ciclosDecorridos =
      Math.floor((agora - capturaVideo.inicioAlvo) / cicloSegundos) + 1;
    let fimAlvo = capturaVideo.inicioAlvo + ciclosDecorridos * cicloSegundos;
    if (capturaVideo.limite > 0) {
      fimAlvo = Math.min(fimAlvo, capturaVideo.inicioGravacao + capturaVideo.limite);
    }
    capturaVideo.fimAlvo = fimAlvo;
    const restante = fimAlvo - agora;
    const encerrar = () => {
      if (gravacaoVideo !== capturaVideo || estadoVideo !== "parando") return;
      clearInterval(capturaVideo.timer);
      pararRecordersVideo();
    };
    if (restante <= 0.03) {
      encerrar();
      return;
    }
    mostrarStatusVideo("Parando no fim do ciclo… pode fechar o toque.");
    capturaVideo.timerParada = setTimeout(encerrar, restante * 1000);
  }

  // Um listener só no botão Gravar/Parar do vídeo (v0.24).
  botaoVideoParar?.addEventListener("click", () => {
    if (estadoVideo === "pronto") iniciarGravacaoVideo();
    else if (estadoVideo === "gravando") pararGravacaoVideo();
    // preparando/parando/pendente: toque ignorado.
  });

  // Fechar a janela na prévia (estado pronto) cancela e solta a
  // câmera, como o botão Cancelar.
  botaoVideoFechar?.addEventListener("click", () => {
    if (estadoVideo === "pronto") botaoVideoCancelar?.click();
  });
  modalVideo?.addEventListener("click", (evento) => {
    if (evento.target === modalVideo && estadoVideo === "pronto") {
      botaoVideoCancelar?.click();
    }
  });

  // Salvar vídeo em background (v0.25): a janela fecha, a
  // mixagem roda com aviso de progresso e cancelar, e a pessoa
  // pode navegar para outra tela — sair da Tela de Ritmo NÃO
  // cancela o salvamento (encerrarAoSair respeita a tarefa).
  formVideoNome?.addEventListener("submit", (evento) => {
    evento.preventDefault();
    const capturaVideo = gravacaoVideo;
    const pendente = capturaVideo?.pendente;
    if (!pendente || capturaVideo.remixando) return;
    const nome = campoVideoNome.value.trim() || "Meu vídeo";
    pararFontePreview();
    previaAjusteVideo?.pause?.();
    if (caixaAjusteVideo) caixaAjusteVideo.hidden = true;
    previaVideo.hidden = true;
    if (modalVideo) modalVideo.hidden = true;
    painelVideo.hidden = true;
    const controle = { cancelado: false };
    controle.promessaCancelamento = new Promise((resolve) => {
      controle.cancelar = () => {
        controle.cancelado = true;
        resolve();
      };
    });
    capturaVideo.controleSalvamento = controle;
    capturaVideo.remixando = true;
    capturaVideo.salvandoBackground = true;
    const aviso = avisarProgresso("Salvando o vídeo…", {
      aoCancelar: () => controle.cancelar(),
    });
    controle.aoProgresso = (fracao, texto) => aviso.atualizar(fracao, texto);
    aviso.atualizar(0, "Aplicando o ajuste e salvando…");
    (async () => {
      let blob = pendente.blobFinal;
      let avisoSemLoop = false;
      try {
        if (!blob) {
          if (!pendente.bufferLoop) {
            // O loop não decodificou: salva vídeo + microfone e
            // avisa, em vez de perder a gravação inteira.
            blob = pendente.blobVideo;
            avisoSemLoop = true;
          } else {
            blob = await remixarVideo(pendente, controle);
          }
        }
        if (controle.cancelado) {
          const erro = new Error("salvamento cancelado");
          erro.name = "SalvamentoCancelado";
          throw erro;
        }
        aviso.atualizar(0.98, "Guardando em Meus Arquivos…");
        await adicionarVideo({
          id: `video-${Date.now()}`,
          nome,
          ritmo: ritmoSlug,
          ritmoNome: secao.dataset.ritmoNome || ritmoSlug,
          variacao: secao.dataset.variacao || null,
          variacaoNome: secao.dataset.variacaoNome || null,
          capaRitmo: secao.dataset.capaRitmo || null,
          criadoEm: new Date().toISOString(),
          blob,
          mimeType: pendente.mimeType,
          duracaoSegundos: pendente.duracaoSegundos,
          miniatura: pendente.miniatura,
        });
      } catch (erro) {
        capturaVideo.remixando = false;
        capturaVideo.salvandoBackground = false;
        capturaVideo.controleSalvamento = null;
        if (secao.isConnected && gravacaoVideo === capturaVideo) {
          // Ainda nesta tela: volta para a etapa de ajuste, nada
          // foi salvo, dá para tentar de novo ou descartar.
          if (modalVideo) modalVideo.hidden = false;
          painelVideo.hidden = false;
          if (caixaAjusteVideo) caixaAjusteVideo.hidden = false;
          mostrarStatusVideo("");
          aviso.falhar(
            erro?.name === "SalvamentoCancelado"
              ? "Salvamento cancelado — o vídeo não foi salvo. Ajuste e salve de novo, ou descarte."
              : "Não consegui aplicar o ajuste neste aparelho. Tente salvar de novo ou descarte o vídeo.",
            erro?.name === "SalvamentoCancelado" ? "info" : "erro",
          );
        } else {
          // Saiu da tela e cancelou/falhou: o pendente não tem
          // mais onde voltar — avisa com honestidade e limpa.
          if (pendente.urlPreview) URL.revokeObjectURL(pendente.urlPreview);
          if (gravacaoVideo === capturaVideo) gravacaoVideo = null;
          aviso.falhar(
            erro?.name === "SalvamentoCancelado"
              ? "Salvamento cancelado — o vídeo não foi salvo."
              : "Não consegui salvar o vídeo neste aparelho.",
            erro?.name === "SalvamentoCancelado" ? "info" : "erro",
          );
        }
        return;
      }
      capturaVideo.salvandoBackground = false;
      aviso.concluir(
        avisoSemLoop
          ? `Vídeo “${nome}” salvo em Meus Arquivos (sem o áudio do loop, que não decodificou).`
          : `Vídeo “${nome}” salvo em Meus Arquivos.`,
      );
      if (secao.isConnected && gravacaoVideo === capturaVideo) {
        fecharPainelVideo();
        gravacaoVideo = null;
        pararLoop();
        carregarVideosDoRitmo();
      } else {
        if (pendente.urlPreview) URL.revokeObjectURL(pendente.urlPreview);
        if (gravacaoVideo === capturaVideo) gravacaoVideo = null;
      }
    })();
  });

  botaoVideoDescartar?.addEventListener("click", () => {
    geracaoVideo += 1;
    fecharPainelVideo();
    gravacaoVideo = null;
    pararLoop();
    avisar("Vídeo descartado.", "info");
  });

  botaoVideoCancelar?.addEventListener("click", () => {
    geracaoVideo += 1;
    if (gravacaoVideo) {
      if (gravacaoVideo.recorder) gravacaoVideo.recorder.onstop = null;
      if (gravacaoVideo.recorderLoop) gravacaoVideo.recorderLoop.onstop = null;
    }
    pararRecordersVideo();
    pararStreamVideo();
    fecharPainelVideo();
    gravacaoVideo = null;
    pararLoop();
    avisar("Gravação de vídeo cancelada.", "info");
  });

  // Sair da tela (roteador chama pararTodosPlayers): cancela
  // qualquer gravação em curso, solta câmera/microfone e para o
  // loop — nada continua tocando com a tela desmontada.
  encerrarAoSair = () => {
    geracaoFaixa += 1;
    if (gravacao && !gravacao.pendente) pararCaptura();
    gravacao = null;
    fecharPainel();
    // Salvamento de vídeo em background (v0.25) sobrevive à troca
    // de tela: não cancela, não revoga a URL do preview que a
    // mixagem está usando — só para o loop.
    if (gravacaoVideo?.salvandoBackground) {
      pararFontePreview();
      pararLoop();
      motor.liberarSaidas();
      return;
    }
    geracaoVideo += 1;
    if (gravacaoVideo) {
      gravacaoVideo.controleSalvamento?.cancelar();
      if (gravacaoVideo.recorder) gravacaoVideo.recorder.onstop = null;
      if (gravacaoVideo.recorderLoop) gravacaoVideo.recorderLoop.onstop = null;
      if (gravacaoVideo.recorderRemix?.state === "recording") {
        gravacaoVideo.recorderRemix.onstop = null;
        try { gravacaoVideo.recorderRemix.stop(); } catch { /* já parado */ }
      }
    }
    pararRecordersVideo();
    pararStreamVideo();
    fecharPainelVideo();
    gravacaoVideo = null;
    pararLoop();
    motor.liberarSaidas();
  };
}
