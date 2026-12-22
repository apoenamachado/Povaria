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
// andamento de todas as fontes juntas, com a âncora de posição
// recalculada para o alinhamento se manter. Com "Manter tom ao
// alterar BPM" ligado (v0.48, teste da alternativa nativa), quem
// toca é a ponte PovariaReproducao do APK: os stems são mixados
// amostra a amostra numa thread Java a partir de uma posição
// global única e saem num AudioTrack com PlaybackParams
// (speed = taxa do BPM, pitch = 1) — o time-stretch é do próprio
// Android, sobre a mixagem inteira. O WSOLA da v0.47 saiu: ele
// recortava stem por stem no JS e desalinhou os ataques no
// aparelho dele. Desligado, ou sem a ponte (navegador), volta o
// playbackRate puro (BPM e tom juntos, alinhado como sempre).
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
  manterTomAoAlterarBpm,
  definirMetronomoAtivo,
  metronomoAtivo,
  definirVolumeMetronomo,
  volumeMetronomo,
  definirSomMetronomo,
  somMetronomo,
  SONS_METRONOMO,
  qualidadeExportarAudio,
  fadeInExportarAudio,
  fadeOutExportarAudio,
  passoAjusteFinoAudioMs,
  passoAjusteFinoVideoMs,
  BPM_MAXIMO,
  BPM_MINIMO,
  limitarBpm,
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

function linhaCanal({ indice, nome, imagem, slugInstrumento, caminhoAudio, nivel, faixaId, faixaAdicionada = false }) {
  return `
        <li class="canal" data-stem="${indice}"${caminhoAudio ? ` data-caminho-audio="${esc(caminhoAudio)}"` : ""}${faixaId ? ` data-faixa-id="${esc(faixaId)}"` : ""}>
          <button type="button" class="canal-identidade" data-info-instrumento
                  aria-expanded="false" aria-label="Ver ${esc(nome)}">
            <span class="canal-icone${faixaAdicionada ? " canal-icone-altofalante" : ""}"${faixaAdicionada ? ' data-icone-faixa-adicionada="alto-falante"' : ""}>${
              faixaAdicionada
                ? icone("som")
                : imagem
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
            <span data-info-loop></span>
          </div>
        </li>`;
}

// Card de informações do loop (v0.40, pedido dele): ao clicar numa
// faixa, além da informação do instrumento, aparece Autor e Tempo
// do loop. A estrutura é uma lista de campos para crescer — loop
// gravado por mestre/artista tem valor maior e o crédito é central:
// campos futuros (mestre, território, data, licença) entram aqui.
export function autorDoLoop(loop, variacao = null) {
  if (loop?.autor) return loop.autor;
  const creditos = String(loop?.creditos || "").trim();
  if (creditos) return creditos.split(" — ")[0].trim();
  if (variacao?.exemplo) return "Áudio de teste (exemplo)";
  return "Crédito a cadastrar";
}

function cardLoopHtml(loop, variacao, bpm, autor = null) {
  const campos = [
    ["Autor", autor || autorDoLoop(loop, variacao)],
    ["Tempo", null], // preenchido abaixo com span vivo do BPM
  ];
  const linhas = campos.map(([rotulo, valor]) => `
            <div class="card-loop-linha">
              <dt>${esc(rotulo)}:</dt>
              <dd>${rotulo === "Tempo"
                ? `<span data-loop-tempo>${bpm} BPM</span>`
                : esc(valor)}</dd>
            </div>`).join("");
  const creditos = String(loop?.creditos || "").trim();
  return `<div class="card-loop" data-card-loop>
            <strong class="card-loop-titulo">Sobre este loop</strong>
            <dl class="card-loop-campos">${linhas}
            </dl>
            ${creditos ? `<p class="meta card-loop-creditos">${esc(creditos)}</p>` : ""}
          </div>`;
}

export function renderPlayer(catalogo, loop, variacao = null) {
  const instrumentos = porSlug(catalogo?.instrumentos);
  const stems = stemsDoLoop(catalogo, loop);
  // BPM 40–260 (v0.52): valor do catálogo/importado/salvo fora da
  // faixa entra limitado, e o limite fica declarado no dataset.
  const bpmBruto = Number(loop.andamento_bpm);
  const bpm = limitarBpm(bpmBruto, 100);
  const bpmLimitado = Boolean(loop.bpm_limitado) ||
    (Number.isFinite(bpmBruto) && bpmBruto > 0 && bpm !== Math.round(bpmBruto));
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
      ).replace("<span data-info-loop></span>", cardLoopHtml(loop, variacao, bpm));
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
        }).replace("<span data-info-loop></span>", cardLoopHtml(loop, variacao, bpm))}</ul>`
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
    <section class="player" data-player data-bpm-original="${bpm}" data-bpm-limitado="${bpmLimitado ? "1" : "0"}" data-bpm-faixa="${BPM_MINIMO}-${BPM_MAXIMO}"
             data-loop="${esc(loop.slug)}" data-ritmo="${esc(ritmoSlug)}"
             data-ritmo-nome="${esc(ritmoNome)}" data-capa-ritmo="${esc(capaRitmo)}"
             data-variacao="${esc(variacao?.slug || slugDe(loop.variacao) || "")}"
             data-variacao-nome="${esc(variacao?.nome || "")}"
             data-loop-autor="${esc(autorDoLoop(loop, variacao))}"
             data-loop-creditos="${esc(loop.creditos || "")}">
     <div class="bloco-loop" data-bloco-loop>
      <div class="player-topo">
        <button type="button" class="botao-tocar" data-tocar aria-label="Tocar">${icone("tocar")}</button>
        <div class="contador-ciclo-caixa metronomo-caixa">
          <button type="button" class="luzes-ciclo metronomo metronomo-botao" data-luzes-ciclo data-metronomo data-metronomo-botao
               aria-label="Metrônomo: parado. Toque para configurar" title="Configurações do metrônomo">
            <span class="luz-ciclo luz-metronomo acento" data-luz-ciclo data-tempo-metronomo="1"></span>
            <span class="luz-ciclo luz-metronomo" data-luz-ciclo data-tempo-metronomo="2"></span>
            <span class="luz-ciclo luz-metronomo" data-luz-ciclo data-tempo-metronomo="3"></span>
            <span class="luz-ciclo luz-metronomo" data-luz-ciclo data-tempo-metronomo="4"></span>
          </button>
          <div class="progresso-ciclo" data-progresso-ciclo role="progressbar"
               aria-label="Andamento do ciclo do loop" aria-valuemin="0"
               aria-valuemax="100" aria-valuenow="0">
            <span class="progresso-ciclo-preenchimento"
                  data-progresso-ciclo-preenchimento></span>
          </div>
        </div>
        <div class="bpm" role="group" aria-label="BPM, de 40 a 260" title="BPM de 40 a 260">
          <button type="button" class="bpm-botao" data-bpm-menos aria-label="Diminuir BPM">−</button>
          <span class="bpm-valor"><strong data-bpm-valor>${bpm}</strong><small>BPM</small></span>
          <button type="button" class="bpm-botao" data-bpm-mais aria-label="Aumentar BPM">+</button>
        </div>
      </div>
      <div class="janela-modal" data-metronomo-modal hidden>
        <div class="janela-modal-caixa" role="dialog" aria-modal="true" aria-label="Configurações do metrônomo">
          <div class="janela-modal-cabeca">
            <strong>Metrônomo</strong>
            <button type="button" class="janela-modal-fechar" data-metronomo-fechar aria-label="Fechar configurações do metrônomo">✕</button>
          </div>
          <p class="meta">Marca o tempo do BPM com click, com o primeiro tempo junto do início de cada ciclo. O primeiro tempo soa mais agudo.</p>
          <label class="ajuste-padrao-aplicar">
            <input type="checkbox" data-metronomo-ativo-player checked>
            Ativo
          </label>
          <label class="config-rotulo">Volume
            <output data-metronomo-volume-valor-player>70%</output>
            <input type="range" data-metronomo-volume-player min="0" max="100" step="5" value="70" aria-label="Volume do metrônomo">
          </label>
          <label class="config-rotulo">Áudio
            <select data-metronomo-som-player aria-label="Som do metrônomo">
              ${SONS_METRONOMO.map((som) => `<option value="${som.id}">${som.nome}</option>`).join("")}
            </select>
          </label>
          <p class="meta">Sons padrão gerados pelo app; o Android não libera a lista de sons do sistema aqui. Também fica em Configurações &gt; Metrônomo.</p>
          <div class="detectar-bpm" data-detectar-bpm>
            <p class="meta">Mede a pulsação do mix dos instrumentos deste loop e mostra BPM, confiança e candidatos rivais. Só ajusta o seletor da tela se você confirmar; o cadastro do loop nunca é sobrescrito.</p>
            <div class="gravacao-acoes">
              <button type="button" class="botao-secundario" data-detectar-bpm-loop>Detectar BPM do loop</button>
            </div>
            <div class="detectar-bpm-resultado" data-detectar-bpm-resultado hidden>
              <p data-detectar-bpm-texto role="status"></p>
              <div class="gravacao-acoes">
                <button type="button" class="botao-gravar-salvar" data-detectar-bpm-aplicar>Usar este BPM</button>
                <button type="button" class="botao-gravar-cancelar" data-detectar-bpm-fechar>Fechar</button>
              </div>
            </div>
          </div>
          <div class="gravacao-acoes">
            <button type="button" class="botao-gravar-salvar" data-metronomo-pronto>Pronto</button>
          </div>
        </div>
      </div>
      ${canaisHtml}
      <div class="gravacao">
        <button type="button" class="botao-adicionar-faixa" data-adicionar-faixa>
          <span aria-hidden="true">＋</span> Adicionar faixa de áudio
        </button>
        <div class="janela-modal" data-latencia-modal hidden>
          <div class="janela-modal-caixa" role="dialog" aria-modal="true"
               aria-labelledby="latencia-modal-titulo-${esc(loop.slug)}">
            <div class="janela-modal-cabeca">
              <strong id="latencia-modal-titulo-${esc(loop.slug)}">Antes de gravar: configure a latência</strong>
              <button type="button" class="janela-modal-fechar" data-latencia-fechar
                      aria-label="Fechar aviso de latência">✕</button>
            </div>
            <p>Todo aparelho tem um atraso natural entre o som que
            toca e o som que o microfone grava — isso é a
            <strong>latência</strong>. Sem configurar, sua faixa pode
            nascer um pouquinho fora do tempo do loop.</p>
            <p>Em <strong>Configurações &gt; Áudio</strong>, o botão
            <strong>Detectar latência</strong> mede esse atraso neste
            aparelho (tire o fone e suba o volume) e já grava o valor
            certo. Leva menos de um minuto e só precisa fazer uma vez
            — de novo só se trocar de microfone.</p>
            <div class="confirmacao-acoes">
              <button type="button" class="botao-secundario" data-latencia-continuar>Continuar mesmo assim</button>
              <a class="botao-principal" href="#/configuracoes" data-latencia-configurar>Configurar latência</a>
            </div>
          </div>
        </div>
        <div class="gravacao-painel" data-gravacao-painel hidden>
          <p class="gravacao-aviso">🎧 Use fone de ouvido para gravar ouvindo o loop sem microfonia.</p>
          <div class="gravacao-bpm-aviso" data-gravacao-bpm-aviso hidden>
            <p data-gravacao-bpm-texto role="status"></p>
            <button type="button" class="botao-secundario" data-gravacao-bpm-natural>Voltar ao BPM natural para gravar</button>
          </div>
          <p class="contagem-ciclo" data-gravacao-contagem role="status" hidden></p>
          <p class="gravacao-status" data-gravacao-status role="status">Toque em Gravar: conto 4 tempos do metrônomo e o loop entra junto com a gravação.</p>
          <div class="gravacao-acoes">
            <button type="button" class="botao-gravar-iniciar botao-gravador" data-gravacao-iniciar data-gravacao-parar data-estado="pronto" aria-label="Gravar faixa de áudio"><span class="gravador-icone" aria-hidden="true"></span> Gravar</button>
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
          ${icone("gravar-video")}<span class="sr-only">Gravar vídeo</span>
        </button>
        <button type="button" class="botao-acao-icone" data-exportar-audio
                aria-label="Exportar Áudio" title="Exportar Áudio">
          ${icone("exportar-audio")}<span class="sr-only">Exportar Áudio</span>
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
            <button type="button" class="botao-gravar-iniciar botao-gravador" data-video-iniciar data-video-parar data-estado="pronto" aria-label="Gravar vídeo"><span class="gravador-icone" aria-hidden="true"></span> Gravar</button>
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
         MP3 (${qualidadeExportarAudio()} kbps), salvo em Downloads e registrado em Arquivos.
         A exportação roda em segundo plano: você pode continuar usando
         o app enquanto ela termina. Qualidade, fade in e fade out
         ficam em Configurações &gt; Áudio &gt; Exportar áudio; com o
         BPM alterado e o tom mantido, o arquivo sai como se ouve
         no play.</p>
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
export function duracaoDoCiclo(duracoes, bpmEntrada) {
  const bpm = limitarBpm(bpmEntrada, 100);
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

// Anti-clip do vídeo (v0.50, relato dele: o áudio do dispositivo
// clipava ao gravar vídeo). A faixa de áudio aprovada não muda:
// isto vale só para o caminho do vídeo. Três proteções em série:
// 1) headroom na entrada do microfone (0,70× o volume configurado,
//    cerca de -3 dB antes de qualquer ganho do usuário);
// 2) compressor/limitador rápido (limiar -9 dB, razão 12:1,
//    ataque de 3 ms) para segurar o ataque do tambor;
// 3) teto suave (soft-clip) com joelho em 0,70 e assíntota em
//    0,89 (cerca de -1 dBFS): mesmo com microfone + loop somados,
//    a amostra que entra no arquivo não passa desse pico.
// Se o aparelho não tiver compressor/WaveShaper, a reserva é um
// ganho fixo de 0,70 — nunca o sinal cru em ganho cheio.
const TETO_ANTI_CLIP_VIDEO = 0.89;
const JOELHO_ANTI_CLIP_VIDEO = 0.70;
const HEADROOM_MIC_VIDEO = 0.70;
function curvaAntiClipVideo() {
  const pontos = 1025;
  const curva = new Float32Array(pontos);
  const margem = TETO_ANTI_CLIP_VIDEO - JOELHO_ANTI_CLIP_VIDEO;
  for (let i = 0; i < pontos; i++) {
    const x = (i / (pontos - 1)) * 2 - 1;
    const absoluto = Math.abs(x);
    curva[i] = absoluto <= JOELHO_ANTI_CLIP_VIDEO
      ? x
      : Math.sign(x) * (JOELHO_ANTI_CLIP_VIDEO +
          margem * Math.tanh((absoluto - JOELHO_ANTI_CLIP_VIDEO) / margem));
  }
  return curva;
}
function criarCadeiaAntiClipVideo(ctx, ganhoEntrada = 1) {
  const entrada = ctx.createGain();
  entrada.gain.value = ganhoEntrada;
  entrada.datasetAntiClip = "entrada";
  let ultimo = entrada;
  let compressor = null;
  let teto = null;
  if (typeof ctx.createDynamicsCompressor === "function") {
    compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -9;
    compressor.knee.value = 6;
    compressor.ratio.value = 12;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.25;
    compressor.datasetAntiClip = "limitador";
    ultimo.connect(compressor);
    ultimo = compressor;
  }
  if (typeof ctx.createWaveShaper === "function") {
    teto = ctx.createWaveShaper();
    teto.curve = curvaAntiClipVideo();
    teto.oversample = "2x";
    teto.datasetAntiClip = "teto-suave";
    ultimo.connect(teto);
    ultimo = teto;
  }
  const saida = ctx.createGain();
  saida.gain.value = compressor || teto ? 1 : HEADROOM_MIC_VIDEO;
  saida.datasetAntiClip = "saida";
  ultimo.connect(saida);
  return {
    entrada,
    saida,
    compressor,
    teto,
    ganhoEntrada,
    tetoPico: TETO_ANTI_CLIP_VIDEO,
    desconectar() {
      for (const no of [entrada, compressor, teto, saida]) {
        try { no?.disconnect(); } catch { /* já solto */ }
      }
    },
  };
}
function conectarAntiClipVideo(ctx, fonte, destino, ganhoEntrada = 1) {
  const cadeia = criarCadeiaAntiClipVideo(ctx, ganhoEntrada);
  fonte.connect(cadeia.entrada);
  cadeia.saida.connect(destino);
  return cadeia;
}

// Marca d'água do vídeo salvo (v0.50, pedido dele): "Criado com"
// + logo original do app no rodapé à direita, desenhada no canvas
// da mixagem final — entra no arquivo salvo/exportado, não só na
// prévia. A logo é a original dele (letreiro branco transparente
// embutido), sem redesenhar.
async function carregarLogoMarcaDagua() {
  const src = globalThis.__POVARIA_MIDIAS__?.["midia/marca/logo-letreiro-branco.png"] ||
    globalThis.__POVARIA_MIDIAS__?.["midia/marca/logo-branco.png"];
  if (!src || typeof Image === "undefined") return null;
  const imagem = new Image();
  const carregou = await Promise.race([
    new Promise((resolve) => {
      imagem.onload = () => resolve(true);
      imagem.onerror = () => resolve(false);
      imagem.src = src;
    }),
    new Promise((resolve) => setTimeout(() => resolve(false), 2500)),
  ]);
  return carregou && (imagem.naturalWidth || imagem.width) ? imagem : null;
}
function desenharMarcaDaguaVideo(ctx2d, largura, altura, logo) {
  const margem = Math.max(10, Math.round(Math.min(largura, altura) * 0.025));
  const alturaLogo = Math.max(18, Math.round(altura * 0.055));
  const proporcaoLogo = logo
    ? (logo.naturalWidth || logo.width || 722) /
      Math.max(1, logo.naturalHeight || logo.height || 243)
    : 3;
  const larguraLogo = Math.round(alturaLogo * proporcaoLogo);
  const fonte = Math.max(12, Math.round(altura * 0.032));
  ctx2d.font = `600 ${fonte}px system-ui, sans-serif`;
  const texto = "Criado com";
  const larguraTexto = Math.ceil(ctx2d.measureText?.(texto)?.width || fonte * 5.2);
  const respiro = Math.max(8, Math.round(fonte * 0.55));
  const larguraCaixa = larguraTexto + respiro + larguraLogo + respiro * 2;
  const alturaCaixa = alturaLogo + respiro;
  const x = Math.max(margem, largura - margem - larguraCaixa);
  const y = Math.max(margem, altura - margem - alturaCaixa);
  ctx2d.save();
  // Marca com 50% de transparência (v0.51, pedido dele): caixa,
  // texto e logo entram a meia opacidade sobre o vídeo.
  ctx2d.globalAlpha = 0.5;
  ctx2d.fillStyle = "rgba(20, 16, 13, 0.58)";
  if (typeof ctx2d.roundRect === "function") {
    ctx2d.beginPath();
    ctx2d.roundRect(x, y, larguraCaixa, alturaCaixa, Math.round(alturaCaixa / 2));
    ctx2d.fill();
  } else {
    ctx2d.fillRect(x, y, larguraCaixa, alturaCaixa);
  }
  ctx2d.fillStyle = "#ffffff";
  ctx2d.textBaseline = "middle";
  ctx2d.fillText(texto, x + respiro, y + alturaCaixa / 2);
  if (logo) {
    ctx2d.drawImage(
      logo,
      x + respiro + larguraTexto + respiro,
      y + (alturaCaixa - alturaLogo) / 2,
      larguraLogo,
      alturaLogo,
    );
  } else {
    ctx2d.font = `800 ${fonte}px system-ui, sans-serif`;
    ctx2d.fillText("POVARIA", x + respiro + larguraTexto + respiro, y + alturaCaixa / 2);
  }
  ctx2d.restore();
  return { x, y, largura: larguraCaixa, altura: alturaCaixa, texto, transparencia: 0.5 };
}


// Exportar áudio sem mudar o tom (v0.51, pedido dele): a
// mixagem INTEIRA (stems + faixas adicionadas já somados e
// alinhados) é esticada de uma vez para o andamento escolhido,
// como se ouve no play pelo caminho nativo. Não é o WSOLA da
// v0.47: aquele recortava stem por stem e desalinhou os
// instrumentos entre si; aqui todos já estão somados numa
// posição única, então o alinhamento relativo não se move —
// só a duração muda, com o tom original. Saída com duração
// exata (entrada / taxa) e busca de correlação na sobreposição
// para não duplicar nem comer ataques.
async function esticarMixagemSemMudarTom(
  esquerdo, direito, taxa, controle, aoProgresso,
) {
  const totalSaida = Math.max(1, Math.round(esquerdo.length / taxa));
  const saidaE = new Float32Array(totalSaida);
  const saidaD = new Float32Array(totalSaida);
  if (Math.abs(taxa - 1) < 1e-6) {
    saidaE.set(esquerdo.subarray(0, totalSaida));
    saidaD.set(direito.subarray(0, totalSaida));
    return [saidaE, saidaD];
  }
  const janela = 1024;
  const salto = 256;
  const busca = 256;
  const sobreposicao = janela - salto;
  const hann = new Float32Array(janela);
  for (let i = 0; i < janela; i++) {
    hann[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (janela - 1));
  }
  const somaJanela = new Float32Array(totalSaida);
  const mono = new Float32Array(esquerdo.length);
  for (let i = 0; i < esquerdo.length; i++) {
    mono[i] = (esquerdo[i] + direito[i]) / 2;
  }
  let posicaoAnaliseAnterior = 0;
  let quadro = 0;
  for (let posSaida = 0; posSaida < totalSaida; posSaida += salto, quadro++) {
    let posAnalise;
    if (posSaida === 0) {
      posAnalise = 0;
    } else {
      const esperada = Math.round(posSaida * taxa);
      const referencia = posicaoAnaliseAnterior + salto;
      let melhor = esperada;
      let melhorNota = -Infinity;
      const inicioBusca = Math.max(0, esperada - busca);
      const fimBusca = Math.min(
        Math.max(0, esquerdo.length - janela), esperada + busca);
      for (let candidata = inicioBusca; candidata <= fimBusca; candidata += 4) {
        let nota = 0;
        let energiaRef = 0;
        let energiaCand = 0;
        for (let i = 0; i < sobreposicao; i += 4) {
          const ref = mono[referencia + i] || 0;
          const cand = mono[candidata + i] || 0;
          nota += ref * cand;
          energiaRef += ref * ref;
          energiaCand += cand * cand;
        }
        const normalizada = nota /
          (Math.sqrt(energiaRef * energiaCand) + 1e-9);
        if (normalizada > melhorNota) {
          melhorNota = normalizada;
          melhor = candidata;
        }
      }
      posAnalise = melhor;
    }
    posicaoAnaliseAnterior = posAnalise;
    for (let i = 0; i < janela; i++) {
      const destino = posSaida + i;
      if (destino >= totalSaida) break;
      const origem = posAnalise + i;
      const peso = hann[i];
      saidaE[destino] += (esquerdo[origem] || 0) * peso;
      saidaD[destino] += (direito[origem] || 0) * peso;
      somaJanela[destino] += peso;
    }
    if (quadro % 120 === 119) {
      if (controle?.cancelado) {
        const erro = new Error("exportação cancelada");
        erro.name = "ExportacaoCancelada";
        throw erro;
      }
      aoProgresso?.(posSaida / totalSaida);
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }
  for (let i = 0; i < totalSaida; i++) {
    const divisor = somaJanela[i] > 0.2 ? somaJanela[i] : 1;
    saidaE[i] /= divisor;
    saidaD[i] /= divisor;
  }
  return [saidaE, saidaD];
}

// ---------------------------------------------------------------------------
// Detecção de BPM pela pulsação (v0.53): porte para JS do método
// de ~/workspace/ferramentas/bpm-do-loop.py (validado fora do app
// nos 9 loops atuais, pelo mix dos stems). Envelope de onsets por
// fluxo espectral (STFT 1024/256 a 22.050 Hz, magnitude em log, só
// subidas, compressão por raiz quadrada) + autocorrelação com
// pente de harmônicos 1x–4x + prior suave de andamento centrado
// em 95 BPM (desempate metade/dobro, não decide sozinho).
//
// Modos: "ciclo" (padrão) pressupõe que o áudio é exatamente 1
// ciclo com compassos inteiros — os candidatos são números
// inteiros de tempos por ciclo, múltiplos de temposPorCompasso,
// e o BPM sai de 60*tempos/duração; a pulsação escolhe quantos
// tempos são. É o modo certo para o mix dos stems da variação.
// "livre" é para trecho qualquer (arquivo importado): BPM
// contínuo só pela pulsação, sem amarrar à duração.
//
// Limites honestos (os mesmos do script): metade/dobro e relações
// 2:3/3:4 são ambiguidade real de pulsação; o resultado mostra os
// candidatos rivais e rebaixa a confiança quando um rival fora do
// pressuposto de ciclo pontua mais. Stem sozinho e esparso erra
// mais que o mix — por isso a detecção da variação usa o mix de
// todos os instrumentos. Nada aqui sobrescreve cadastro: quem
// aplica é a pessoa, confirmando na tela.
// [detector-bpm:inicio]
const DETECTOR_BPM_SR = 22050;
const DETECTOR_BPM_JANELA = 1024;
const DETECTOR_BPM_SALTO = 256;
const DETECTOR_BPM_FPS = DETECTOR_BPM_SR / DETECTOR_BPM_SALTO;
const DETECTOR_BPM_PESOS = [[1, 1.0], [2, 0.6], [3, 0.35], [4, 0.25]];

// FFT radix-2 iterativa (real/imaginário em Float64Array, no
// lugar). inversa=true faz a transformada inversa com escala 1/n.
function fftDetector(re, im, inversa) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let tamanho = 2; tamanho <= n; tamanho <<= 1) {
    const angulo = (inversa ? 2 : -2) * Math.PI / tamanho;
    const wr = Math.cos(angulo);
    const wi = Math.sin(angulo);
    const metade = tamanho >> 1;
    for (let inicio = 0; inicio < n; inicio += tamanho) {
      let curR = 1;
      let curI = 0;
      for (let k = 0; k < metade; k++) {
        const a = inicio + k;
        const b = a + metade;
        const vr = re[b] * curR - im[b] * curI;
        const vi = re[b] * curI + im[b] * curR;
        re[b] = re[a] - vr;
        im[b] = im[a] - vi;
        re[a] += vr;
        im[a] += vi;
        const proxR = curR * wr - curI * wi;
        curI = curR * wi + curI * wr;
        curR = proxR;
      }
    }
  }
  if (inversa) {
    for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
  }
}

function envelopeOnsetsDetector(x) {
  const janela = DETECTOR_BPM_JANELA;
  const salto = DETECTOR_BPM_SALTO;
  const sinal = x.length < janela
    ? (() => { const p = new Float64Array(janela); p.set(x); return p; })()
    : x;
  const quadros = Math.floor((sinal.length - janela) / salto) + 1;
  const bins = janela / 2 + 1;
  const hann = new Float64Array(janela);
  for (let i = 0; i < janela; i++) {
    hann[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (janela - 1));
  }
  const fluxo = new Float64Array(quadros);
  let logAnterior = null;
  const re = new Float64Array(janela);
  const im = new Float64Array(janela);
  for (let q = 0; q < quadros; q++) {
    const inicio = q * salto;
    for (let i = 0; i < janela; i++) {
      re[i] = sinal[inicio + i] * hann[i];
      im[i] = 0;
    }
    fftDetector(re, im, false);
    const logmag = new Float64Array(bins);
    for (let b = 0; b < bins; b++) {
      logmag[b] = Math.log1p(10 * Math.hypot(re[b], im[b]));
    }
    if (logAnterior) {
      let soma = 0;
      for (let b = 0; b < bins; b++) {
        const subida = logmag[b] - logAnterior[b];
        if (subida > 0) soma += subida;
      }
      fluxo[q] = soma;
    }
    logAnterior = logmag;
  }
  const ordenado = [...fluxo].sort((a, b) => a - b);
  const mediana = ordenado[Math.floor(ordenado.length / 2)] || 0;
  let maximo = 0;
  for (let i = 0; i < fluxo.length; i++) {
    fluxo[i] = Math.max(0, fluxo[i] - mediana);
    if (fluxo[i] > maximo) maximo = fluxo[i];
  }
  if (maximo <= 0) {
    throw new Error("áudio sem onsets detectáveis (silêncio ou tom contínuo?)");
  }
  for (let i = 0; i < fluxo.length; i++) {
    fluxo[i] = Math.sqrt(fluxo[i] / maximo);
  }
  return fluxo;
}

function autocorrelacaoDetector(env) {
  const n = env.length;
  let media = 0;
  for (const v of env) media += v;
  media /= n;
  let tamanho = 1;
  while (tamanho < 2 * n) tamanho <<= 1;
  const re = new Float64Array(tamanho);
  const im = new Float64Array(tamanho);
  for (let i = 0; i < n; i++) re[i] = env[i] - media;
  fftDetector(re, im, false);
  for (let i = 0; i < tamanho; i++) {
    re[i] = re[i] * re[i] + im[i] * im[i];
    im[i] = 0;
  }
  fftDetector(re, im, true);
  if (re[0] <= 0) throw new Error("envelope de onsets degenerado");
  const ac = new Float64Array(n);
  for (let i = 0; i < n; i++) ac[i] = re[i] / re[0];
  return ac;
}

function pontuacaoPeriodoDetector(ac, bpm) {
  const atraso = 60 / bpm * DETECTOR_BPM_FPS;
  let soma = 0;
  let pesoTotal = 0;
  for (const [harmonico, peso] of DETECTOR_BPM_PESOS) {
    const pos = atraso * harmonico;
    if (pos >= ac.length - 1) continue;
    const i = Math.floor(pos);
    const frac = pos - i;
    soma += peso * (ac[i] + (ac[i + 1] - ac[i]) * frac);
    pesoTotal += peso;
  }
  return pesoTotal ? soma / pesoTotal : 0;
}

function priorAndamentoDetector(bpm) {
  return Math.exp(-0.5 * (Math.log(bpm / 95) / 0.5) ** 2);
}

function candidatoDetector(ac, bpm, temposPorCiclo) {
  const pontuacao = pontuacaoPeriodoDetector(ac, bpm);
  return {
    bpm,
    temposPorCiclo,
    pontuacao,
    placar: pontuacao * priorAndamentoDetector(bpm),
  };
}

function candidatosCicloDetector(ac, duracao, bpmMin, bpmMax, multiplo) {
  const saida = [];
  const kMin = Math.max(1, Math.ceil(bpmMin * duracao / 60));
  const kMax = Math.floor(bpmMax * duracao / 60);
  for (let k = kMin; k <= kMax; k++) {
    if (multiplo && k % multiplo !== 0) continue;
    saida.push(candidatoDetector(ac, 60 * k / duracao, k));
  }
  return saida.sort((a, b) => b.placar - a.placar);
}

function candidatosLivresDetector(ac, bpmMin, bpmMax) {
  const todos = [];
  for (let bpm = bpmMin; bpm <= bpmMax + 1e-9; bpm += 0.1) {
    todos.push(candidatoDetector(ac, bpm, null));
  }
  todos.sort((a, b) => b.placar - a.placar);
  const distintos = [];
  for (const c of todos) {
    if (distintos.every((d) => Math.abs(Math.log(c.bpm / d.bpm)) > 0.06)) {
      distintos.push(c);
    }
    if (distintos.length >= 8) break;
  }
  return distintos;
}

// Confiança heurística declarada (não é probabilidade): força da
// pulsação + margem sobre o 2º candidato; rival fora do
// pressuposto de ciclo pontuando mais rebaixa e é nomeado.
function avaliarConfiancaDetector(escolhido, rivais, rivalFora) {
  const forca = Math.max(0, Math.min(1, escolhido.pontuacao / 0.55));
  const segundo = rivais.length ? rivais[0].placar : 0;
  const margem = escolhido.placar > 0
    ? Math.max(0, Math.min(1, 1 - segundo / escolhido.placar))
    : 0;
  let confianca = 0.55 * forca + 0.45 * margem;
  const avisos = [];
  if (rivalFora && rivalFora.placar > escolhido.placar) {
    confianca = Math.min(confianca, 0.45);
    avisos.push(
      `Ambiguidade: sem o pressuposto de compassos inteiros, ` +
      `${rivalFora.bpm.toFixed(1)} BPM (${rivalFora.temposPorCiclo} ` +
      `tempos/ciclo) pontua mais — confira se o ciclo é mesmo de ` +
      `compassos inteiros.`);
  }
  const rotulo = confianca >= 0.65 ? "alta" : confianca >= 0.4 ? "média" : "baixa";
  return { confianca, rotulo, avisos };
}

// Detecção a partir de amostras mono (Float32Array/Float64Array).
// opcoes: { modo: "ciclo"|"livre", temposPorCompasso = 4,
//           bpmMin = 40, bpmMax = 260 }
export function detectarBpmDeAmostras(amostras, sampleRate, opcoes = {}) {
  const modo = opcoes.modo === "livre" ? "livre" : "ciclo";
  const temposPorCompasso = Math.max(1, opcoes.temposPorCompasso || 4);
  const bpmMin = opcoes.bpmMin || 40;
  const bpmMax = opcoes.bpmMax || 260;
  // Reamostragem linear para 22.050 Hz: suficiente para onset
  // (o script externo decodifica já nessa taxa pelo ffmpeg).
  let x;
  if (sampleRate === DETECTOR_BPM_SR) {
    x = Float64Array.from(amostras);
  } else {
    const destino = Math.max(1, Math.round(amostras.length * DETECTOR_BPM_SR / sampleRate));
    x = new Float64Array(destino);
    const fator = (amostras.length - 1) / Math.max(1, destino - 1);
    for (let i = 0; i < destino; i++) {
      const pos = i * fator;
      const a = Math.min(amostras.length - 1, Math.floor(pos));
      const b = Math.min(amostras.length - 1, a + 1);
      x[i] = amostras[a] + (amostras[b] - amostras[a]) * (pos - a);
    }
  }
  const duracao = x.length / DETECTOR_BPM_SR;
  if (duracao < 0.5) {
    throw new Error(`áudio curto demais para estimar a pulsação: ${duracao.toFixed(3)} s`);
  }
  let pico = 0;
  for (const v of x) pico = Math.max(pico, Math.abs(v));
  if (pico < 1e-4) throw new Error("áudio praticamente silencioso");
  const ac = autocorrelacaoDetector(envelopeOnsetsDetector(x));
  const metodo = "onsets por fluxo espectral + autocorrelação com " +
    "pente de harmônicos 1x–4x e prior de andamento (centro 95 BPM)";
  if (modo === "livre") {
    const cands = candidatosLivresDetector(ac, bpmMin, bpmMax);
    const escolhido = cands[0];
    const { confianca, rotulo, avisos } =
      avaliarConfiancaDetector(escolhido, cands.slice(1, 2), null);
    return {
      bpm: escolhido.bpm,
      bpmArredondado: Math.round(escolhido.bpm),
      temposPorCiclo: Math.round(duracao * escolhido.bpm / 60 * 100) / 100,
      duracaoSegundos: duracao,
      confianca, confiancaRotulo: rotulo,
      candidatos: cands.slice(0, 5),
      avisos,
      metodo: `trecho qualquer, sem amarrar ao ciclo: ${metodo}`,
    };
  }
  const cands = candidatosCicloDetector(
    ac, duracao, bpmMin, bpmMax, temposPorCompasso);
  if (!cands.length) {
    throw new Error("nenhum candidato na faixa de BPM para este ciclo");
  }
  const escolhido = cands[0];
  const parciais = candidatosCicloDetector(ac, duracao, bpmMin, bpmMax, null);
  const rivalFora = parciais.find(
    (c) => c.temposPorCiclo % temposPorCompasso !== 0) || null;
  const { confianca, rotulo, avisos } =
    avaliarConfiancaDetector(escolhido, cands.slice(1, 2), rivalFora);
  return {
    bpm: escolhido.bpm,
    bpmArredondado: Math.round(escolhido.bpm),
    temposPorCiclo: escolhido.temposPorCiclo,
    compassosPorCiclo: escolhido.temposPorCiclo / temposPorCompasso,
    duracaoSegundos: duracao,
    confianca, confiancaRotulo: rotulo,
    candidatos: cands.slice(0, 5),
    avisos,
    metodo: `arquivo = 1 ciclo (compassos inteiros de ` +
      `${temposPorCompasso} tempos); ${metodo}`,
  };
}

// Detecção a partir de um AudioBuffer (mix dos canais em mono).
export function detectarBpmDoBuffer(buffer, opcoes = {}) {
  const canais = buffer.numberOfChannels || 1;
  const mono = new Float32Array(buffer.length);
  for (let c = 0; c < canais; c++) {
    const dados = buffer.getChannelData(c);
    for (let i = 0; i < buffer.length; i++) mono[i] += dados[i] / canais;
  }
  return detectarBpmDeAmostras(mono, buffer.sampleRate, opcoes);
}
// [detector-bpm:fim]

// Fade in/out do áudio exportado (v0.51): curva suave (cosseno
// levantado) nas durações configuradas, limitada a metade do
// arquivo para os dois fades nunca se cruzarem.
function aplicarFadesExportacao(esquerdo, direito, sampleRate, fadeIn, fadeOut) {
  const total = esquerdo.length;
  const amostrasIn = fadeIn.ativo
    ? Math.min(Math.floor(total / 2), Math.round(fadeIn.segundos * sampleRate))
    : 0;
  const amostrasOut = fadeOut.ativo
    ? Math.min(Math.floor(total / 2), Math.round(fadeOut.segundos * sampleRate))
    : 0;
  for (let i = 0; i < amostrasIn; i++) {
    const ganho = 0.5 - 0.5 * Math.cos((Math.PI * i) / amostrasIn);
    esquerdo[i] *= ganho;
    direito[i] *= ganho;
  }
  for (let i = 0; i < amostrasOut; i++) {
    const ganho = 0.5 - 0.5 * Math.cos((Math.PI * i) / amostrasOut);
    const indice = total - 1 - i;
    esquerdo[indice] *= ganho;
    direito[indice] *= ganho;
  }
  return { amostrasIn, amostrasOut };
}

// ID tags do MP3 exportado (v0.51, pedido dele): ID3v2.4 com
// título, autores, álbum/app, compositor, gênero, BPM, ano,
// codificador e comentário de créditos (app, autor do app e
// autores dos loops, sem inventar autor onde não há cadastro).
function gerarId3Exportacao({ titulo, artista, album, compositor, bpm, comentario }) {
  const codificadorTexto = new TextEncoder();
  const tamanhoSyncsafe = (n) => new Uint8Array([
    (n >> 21) & 0x7f, (n >> 14) & 0x7f, (n >> 7) & 0x7f, n & 0x7f,
  ]);
  const quadroTexto = (id, valor) => {
    if (!valor) return new Uint8Array(0);
    const texto = codificadorTexto.encode(String(valor));
    const corpo = new Uint8Array(1 + texto.length);
    corpo[0] = 3; // UTF-8
    corpo.set(texto, 1);
    const cabeca = new Uint8Array(10);
    cabeca.set(codificadorTexto.encode(id), 0);
    cabeca.set(tamanhoSyncsafe(corpo.length), 4);
    const quadro = new Uint8Array(10 + corpo.length);
    quadro.set(cabeca, 0);
    quadro.set(corpo, 10);
    return quadro;
  };
  const quadroComentario = (valor) => {
    if (!valor) return new Uint8Array(0);
    const texto = codificadorTexto.encode(String(valor));
    const corpo = new Uint8Array(1 + 3 + 1 + texto.length);
    corpo[0] = 3;
    corpo.set(codificadorTexto.encode("por"), 1);
    corpo[4] = 0; // descrição vazia
    corpo.set(texto, 5);
    const cabeca = new Uint8Array(10);
    cabeca.set(codificadorTexto.encode("COMM"), 0);
    cabeca.set(tamanhoSyncsafe(corpo.length), 4);
    const quadro = new Uint8Array(10 + corpo.length);
    quadro.set(cabeca, 0);
    quadro.set(corpo, 10);
    return quadro;
  };
  const quadros = [
    quadroTexto("TIT2", titulo),
    quadroTexto("TPE1", artista),
    quadroTexto("TALB", album),
    quadroTexto("TCOM", compositor),
    quadroTexto("TCON", "Cultura popular brasileira"),
    quadroTexto("TBPM", bpm ? String(limitarBpm(bpm, 100)) : ""),
    quadroTexto("TDRC", String(new Date().getFullYear())),
    quadroTexto("TENC", "POV Ritmos — Povaria"),
    quadroComentario(comentario),
  ].filter((q) => q.length);
  const tamanhoQuadros = quadros.reduce((soma, q) => soma + q.length, 0);
  const id3 = new Uint8Array(10 + tamanhoQuadros);
  id3.set(codificadorTexto.encode("ID3"), 0);
  id3[3] = 4; // ID3v2.4
  id3[4] = 0;
  id3[5] = 0;
  id3.set(tamanhoSyncsafe(tamanhoQuadros), 6);
  let posicao = 10;
  for (const quadro of quadros) {
    id3.set(quadro, posicao);
    posicao += quadro.length;
  }
  return id3;
}

class MotorLoop {
  constructor(bpmOriginal) {
    this.bpmOriginal = limitarBpm(bpmOriginal, 100);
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
    this.antiClipGravacao = null; // limitador comum do áudio do vídeo
    this.atrasoGravacao = null; // DelayNode do ajuste fino do vídeo
    this.atrasoGravacaoMs = 0;
    // Manter tom ao alterar BPM (v0.48, alternativa nativa):
    // lido de novo a cada troca de BPM, para a opção das
    // Configurações valer sem reabrir. nativoTocando diz que quem
    // está soando é a ponte PovariaReproducao; erroTom guarda o
    // motivo quando o caminho nativo recusa (a tela mostra e o
    // loop segue alinhado pelo WebAudio).
    this.manterTom = manterTomAoAlterarBpm();
    this.nativoTocando = false;
    this.forcarWebAudio = false;
    this.erroTom = "";
    this.latenciaNativaMs = null;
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

  // --- Reprodução nativa (v0.48): BPM sem alterar o tom -------
  // A ponte PovariaReproducao (APK) mistura os stems amostra a
  // amostra a partir de uma posição global única e toca num
  // AudioTrack com PlaybackParams(speed = taxa, pitch = 1): o
  // Android estica o tempo da mixagem inteira, sem recortar stem
  // por stem — o alinhamento entre instrumentos é por construção.
  ponteReproducao() {
    const ponte = globalThis.PovariaReproducao;
    try {
      return ponte?.disponivel?.() ? ponte : null;
    } catch {
      return null;
    }
  }

  querNativo() {
    return this.manterTom && !this.forcarWebAudio &&
      Boolean(this.ponteReproducao());
  }

  // Como o tom está sendo tratado agora (diagnóstico interno;
  // o rótulo saiu da interface na v0.53): "nativo" (tom mantido
  // pelo Android), "anterior" (BPM e tom juntos, alinhado) ou
  // "indisponivel" (opção ligada, mas sem ponte neste
  // aparelho/navegador ou a ponte recusou).
  modoTom() {
    if (!this.manterTom) return "anterior";
    if (this.nativoTocando) return "nativo";
    if (this.erroTom) return "indisponivel";
    return this.ponteReproducao() ? "nativo" : "indisponivel";
  }

  idNativo(canal) {
    if (!canal.idNativo) {
      MotorLoop.proximoIdNativo = (MotorLoop.proximoIdNativo || 0) + 1;
      canal.idNativo = MotorLoop.proximoIdNativo;
    }
    return canal.idNativo;
  }

  // PCM16 estéreo do canal, na duração dele (ciclo ou duração
  // própria da faixa), em base64 para a ponte. Cache por buffer:
  // só reenvia quando o áudio do canal troca (ajuste fino).
  pcmNativoBase64(canal) {
    const ctx = this.ctx;
    const buffer = canal.buffer;
    const quadros = Math.max(
      1, Math.round(this.duracaoCanal(canal) * buffer.sampleRate),
    );
    if (canal.cachePcmFonte === buffer &&
        canal.cachePcmQuadros === quadros) {
      return canal.cachePcmBase64;
    }
    const esquerdo = buffer.getChannelData(0);
    const direito = buffer.numberOfChannels > 1
      ? buffer.getChannelData(1) : esquerdo;
    const pcm = new Int16Array(quadros * 2);
    for (let i = 0; i < quadros; i++) {
      const indice = i % buffer.length;
      pcm[i * 2] = Math.round(
        Math.max(-1, Math.min(1, esquerdo[indice])) * 32767);
      pcm[i * 2 + 1] = Math.round(
        Math.max(-1, Math.min(1, direito[indice])) * 32767);
    }
    const bytes = new Uint8Array(pcm.buffer);
    let binario = "";
    const PEDACO = 32768;
    for (let i = 0; i < bytes.length; i += PEDACO) {
      binario += String.fromCharCode(...bytes.subarray(i, i + PEDACO));
    }
    canal.cachePcmFonte = buffer;
    canal.cachePcmQuadros = quadros;
    canal.cachePcmBase64 = btoa(binario);
    return canal.cachePcmBase64;
  }

  // v0.49: canal já enviado à ponte não é reenviado. Na v0.48 cada
  // Play (e cada gravação) limpava a ponte e mandava de novo o PCM
  // em base64 de todos os stems (~1 MB por stem de 4 s cruzando a
  // ponte JS<->Java, com decodificação do outro lado) — era a
  // lentidão e a demora para o loop/gravação começarem, e na
  // contagem da gravação esse tempo comia o ciclo do metrônomo,
  // fazendo o play entrar atrasado e fora de sincronia. Agora só
  // cruza a ponte o canal novo ou trocado; ganho e repetir vão
  // pelas chamadas baratas. A ponte tem um dono por vez (o motor
  // da tela atual): outro motor assumindo limpa e reenvia os dele,
  // para stem de outro ritmo nunca misturar.
  sincronizarCanalNativo(canal) {
    const ponte = this.ponteReproducao();
    if (!ponte) return false;
    if (!canal.buffer) {
      if (canal.nativoFonte) {
        ponte.removerCanal?.(this.idNativo(canal));
        canal.nativoFonte = null;
      }
      return true;
    }
    const quadros = Math.max(
      1, Math.round(this.duracaoCanal(canal) * canal.buffer.sampleRate),
    );
    const ganho = canal.silenciado ? 0 : canal.nivel;
    const repetir = canal.loop !== false;
    if (canal.nativoFonte === canal.buffer &&
        canal.nativoQuadros === quadros &&
        MotorLoop.donoNativo === this) {
      if (canal.nativoGanho !== ganho) {
        ponte.definirGanho?.(this.idNativo(canal), ganho);
        canal.nativoGanho = ganho;
      }
      if (canal.nativoRepetir !== repetir) {
        ponte.definirRepetir?.(this.idNativo(canal), repetir);
        canal.nativoRepetir = repetir;
      }
      return true;
    }
    const resposta = ponte.definirCanal(
      this.idNativo(canal),
      this.pcmNativoBase64(canal),
      ganho,
      repetir,
    );
    const ok = String(resposta).startsWith("ok");
    if (ok) {
      canal.nativoFonte = canal.buffer;
      canal.nativoQuadros = quadros;
      canal.nativoGanho = ganho;
      canal.nativoRepetir = repetir;
    }
    return ok;
  }

  sincronizarCanaisNativos() {
    const ponte = this.ponteReproducao();
    if (!ponte) return false;
    if (MotorLoop.donoNativo !== this) {
      ponte.limparCanais?.();
      for (const canal of this.canais) canal.nativoFonte = null;
      MotorLoop.donoNativo = this;
    }
    return this.canais.every((canal) => this.sincronizarCanalNativo(canal));
  }

  // Pré-aquece a ponte (decodifica e envia os stems uma vez) fora
  // do caminho do Play/gravação: chamado em tempo ocioso ao abrir
  // a Tela de Ritmo e antes da contagem do metrônomo, para o play
  // agendado não gastar o ciclo do metrônomo enviando PCM.
  prepararNativo() {
    if (!this.querNativo() || !this.carregado) return false;
    try {
      return this.sincronizarCanaisNativos();
    } catch {
      return false;
    }
  }

  // Deslocamento de entrada na fonte WebAudio: a posição atual
  // dentro da duração do canal.
  deslocamentoCanal(canal) {
    const duracao = this.duracaoCanal(canal);
    if (!duracao) return 0;
    return this.posicaoNoCiclo() % duracao;
  }

  saidaMestre() {
    const ctx = this.ctx;
    if (!this.mestre) {
      this.mestre = ctx.createGain();
      this.mestre.connect(ctx.destination);
      // Para a gravação, o mixer passa pelo atraso do ajuste fino
      // e pelo limitador anti-clip comum do vídeo (v0.50).
      if (this.atrasoGravacao) this.mestre.connect(this.atrasoGravacao);
      else if (this.antiClipGravacao) this.mestre.connect(this.antiClipGravacao.entrada);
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
    // O mix do vídeo sai do grafo WebAudio: se quem está soando é
    // a ponte nativa, o loop troca para o WebAudio na mesma
    // posição do ciclo (o tom volta a acompanhar o BPM só durante
    // a gravação do vídeo — o áudio do loop precisa entrar no
    // arquivo, e a ponte nativa toca direto no alto-falante).
    if (this.nativoTocando) this.trocarParaWebAudio();
    if (!this.destinoGravacao) {
      this.destinoGravacao = ctx.createMediaStreamDestination();
    }
    if (!this.antiClipGravacao) {
      // Barramento comum do vídeo: loop (e microfone, no caminho
      // sem remix) somam ANTES do limitador, então a soma também
      // respeita o teto de 0,89 em vez de clipar no arquivo.
      this.antiClipGravacao = criarCadeiaAntiClipVideo(ctx, 0.85);
      this.antiClipGravacao.saida.connect(this.destinoGravacao);
      if (this.atrasoGravacao) {
        try { this.atrasoGravacao.disconnect(this.destinoGravacao); } catch { /* sem ligação direta */ }
        this.atrasoGravacao.connect(this.antiClipGravacao.entrada);
      } else if (this.mestre) {
        try { this.mestre.disconnect(this.destinoGravacao); } catch { /* sem ligação direta */ }
        this.mestre.connect(this.antiClipGravacao.entrada);
      }
    }
    if (ctx.createDelay) {
      if (!this.atrasoGravacao) {
        this.atrasoGravacao = ctx.createDelay(1);
        this.atrasoGravacao.connect(this.antiClipGravacao.entrada);
        if (this.mestre) {
          try { this.mestre.disconnect(this.destinoGravacao); } catch { /* sem ligação direta */ }
          try { this.mestre.disconnect(this.antiClipGravacao.entrada); } catch { /* sem ligação direta */ }
          this.mestre.connect(this.atrasoGravacao);
        }
      }
      this.atrasoGravacao.delayTime.value = Math.max(0, atrasoMs) / 1000;
    } else if (this.mestre && !this.mestreLigadoAntiClip) {
      this.mestre.connect(this.antiClipGravacao.entrada);
      this.mestreLigadoAntiClip = true;
    }
    this.atrasoGravacaoMs = atrasoMs;
    return this.destinoGravacao;
  }

  // Sai da ponte nativa para o WebAudio sem perder a posição do
  // ciclo (gravação de vídeo, ou a ponte recusou uma velocidade).
  trocarParaWebAudio() {
    const ponte = this.ponteReproducao();
    const posicao = this.posicaoNoCiclo();
    // v0.52: a posição global (ciclos completos + posição no
    // ciclo) não pode voltar ao trocar de motor — é ela que
    // ancora o metrônomo; sem isto o acento pulava de tempo.
    if (this.tocando) this.ciclosBase = this.ciclosCompletos();
    try { ponte?.parar?.(); } catch { /* ponte já parada */ }
    this.nativoTocando = false;
    this.forcarWebAudio = true;
    if (!this.tocando || !this.ctx) return;
    const agora = this.ctx.currentTime + 0.03;
    this.inicio = agora - posicao / this.taxa;
    for (const canal of this.canais) {
      if (!canal.buffer) continue;
      this.criarFonte(canal).start(agora, this.deslocamentoCanal(canal));
    }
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
    if (this.nativoTocando) {
      // Na ponte, repetir é leitura módulo na posição global:
      // remarcar volta a soar já alinhado, sem reiniciar nada.
      try {
        this.ponteReproducao()?.definirRepetir?.(
          this.idNativo(canal), canal.loop);
      } catch { /* ponte indisponível */ }
      return;
    }
    if (!this.tocando || !canal.buffer || !this.ctx) return;
    if (canal.fonte && !canal.fonteEncerrada) {
      canal.fonte.loop = canal.loop;
    } else if (canal.loop) {
      this.reiniciarCanal(canal);
    }
  }

  async tocar(quandoAgendado = null) {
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
    this.manterTom = manterTomAoAlterarBpm();
    // Relógio único: todas as fontes começam no mesmo instante.
    // Agendado (v0.47): a gravação de faixa marca o play para o
    // mesmo instante em que a captura começa, após a contagem.
    // Sem agendamento, o play nasce 160 ms à frente no caminho
    // nativo (v0.52): a antecipação de 90 ms do AudioTrack cabe
    // antes do instante marcado, então o primeiro tempo do
    // metrônomo e o início audível do loop caem juntos. Agendado
    // (contagem da gravação), o instante marcado não se move.
    const quando = quandoAgendado !== null
      ? Math.max(quandoAgendado, ctx.currentTime + 0.02)
      : ctx.currentTime + (this.querNativo() ? 0.16 : 0.08);
    // Manter tom (v0.48): quem toca é a ponte nativa. Se ela
    // recusar (velocidade fora da faixa, AudioTrack não abriu),
    // cai para o WebAudio alinhado de sempre e a tela mostra o
    // motivo — nunca volta o caminho que desalinhava.
    if (this.querNativo()) {
      const ponte = this.ponteReproducao();
      const sincronizou = this.sincronizarCanaisNativos();
      // Antecipação (v0.49): o AudioTrack com time-stretch tem
      // latência de saída própria (folga de escrita + processamento
      // do Android); mandar o play 90 ms antes do instante marcado
      // faz o som sair perto dele — na v0.48 eram 40 ms e o loop
      // entrava atrasado em relação ao metrônomo/luzes e à captura.
      // É estimativa: a latência real só o aparelho confirma, e o
      // ajuste fino/latência detectada continuam valendo por cima.
      const atrasoMs = Math.max(
        0, Math.round((quando - ctx.currentTime) * 1000) - 90);
      const resposta = sincronizou
        ? String(ponte.iniciar(ctx.sampleRate, this.taxa, atrasoMs))
        : "erro:canais";
      if (resposta.startsWith("ok")) {
        const [, , bufferQuadros] = resposta.split(":");
        void bufferQuadros;
        // Estimativa da latência de saída do caminho nativo (a
        // antecipação acima já compensa a maior parte dela).
        this.latenciaNativaMs = 90;
        this.nativoTocando = true;
        this.erroTom = "";
        this.inicio = quando;
        this.ciclosBase = 0;
        this.ciclosCongelados = 0;
        this.cicloAtualCongelado = 1;
        this.tocando = true;
        return true;
      }
      this.erroTom = resposta.replace(/^erro:/, "");
      this.nativoTocando = false;
    }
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
    if (this.nativoTocando) {
      try { this.ponteReproducao()?.parar?.(); } catch { /* já parada */ }
      this.nativoTocando = false;
    }
    this.forcarWebAudio = false;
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

  // Mute/volume: só o ganho. A fonte nunca para nem reinicia —
  // no caminho nativo, o ganho entra na mixagem da thread Java
  // com rampa por bloco, na mesma posição global do ciclo.
  aplicarCanal(canal) {
    const alvo = canal.silenciado ? 0 : canal.nivel;
    if (canal.ganho && this.ctx) {
      canal.ganho.gain.setTargetAtTime(alvo, this.ctx.currentTime, 0.01);
    }
    if (this.nativoTocando) {
      try {
        this.ponteReproducao()?.definirGanho?.(this.idNativo(canal), alvo);
      } catch { /* ponte indisponível: o ganho WebAudio já valeu */ }
    }
  }

  definirTaxa(taxaPedida) {
    // Taxa limitada ao BPM 40–260 (v0.52), venha de onde vier.
    const taxa = Math.max(
      BPM_MINIMO / this.bpmOriginal,
      Math.min(BPM_MAXIMO / this.bpmOriginal, Number(taxaPedida) || 1),
    );
    this.manterTom = manterTomAoAlterarBpm();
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
    if (!this.tocando) return;
    if (this.nativoTocando && !this.manterTom) {
      // Desligou o manter-tom tocando: volta ao WebAudio alinhado
      // na mesma posição do ciclo.
      this.trocarParaWebAudio();
      this.forcarWebAudio = false;
      return;
    }
    if (this.nativoTocando) {
      // Velocidade nova ao vivo no AudioTrack, sem reiniciar a
      // trilha nem a posição. Se o aparelho recusar a velocidade,
      // o loop troca para o WebAudio alinhado e a tela mostra.
      const resposta = String(
        this.ponteReproducao()?.definirVelocidade?.(taxa) ?? "erro:ponte");
      if (resposta.startsWith("ok")) {
        this.erroTom = "";
        return;
      }
      this.erroTom = resposta.replace(/^erro:/, "");
      this.trocarParaWebAudio();
      return;
    }
    if (this.querNativo()) {
      // Ligou o manter-tom tocando (ou a ponte voltou): troca para
      // o nativo na posição atual — a ponte recomeça o ciclo, e a
      // âncora acompanha para as luzes/contador não pularem.
      const ponte = this.ponteReproducao();
      const posicao = this.posicaoNoCiclo();
      if (this.sincronizarCanaisNativos()) {
        const resposta = String(
          ponte.iniciar(this.ctx.sampleRate, taxa, 40));
        if (resposta.startsWith("ok")) {
          for (const canal of this.canais) {
            try { canal.fonte?.stop(); } catch { /* já parada */ }
            canal.fonte = null;
          }
          this.nativoTocando = true;
          this.erroTom = "";
          // A ponte toca do começo do ciclo; a âncora volta com
          // ela (o salto de posição é o preço de trocar de motor
          // no meio — trocar o BPM já tocando no nativo não salta).
          this.inicio = this.ctx.currentTime + 0.04;
          return;
        }
        this.erroTom = resposta.replace(/^erro:/, "");
      } else {
        this.erroTom = "canais";
      }
      void posicao;
    }
    for (const canal of this.canais) {
      if (canal.fonte) canal.fonte.playbackRate.value = taxa;
    }
  }

  // Canal novo (faixa gravada) entra alinhado: começa já na posição
  // atual do ciclo, sem esperar o próximo.
  adicionarCanal(canal) {
    this.canais.push(canal);
    if (this.nativoTocando) {
      // Entra na mixagem nativa na posição global atual: alinhado
      // por construção, sem esperar o próximo ciclo.
      this.sincronizarCanalNativo(canal);
      return;
    }
    if (this.tocando && canal.buffer && this.ctx) {
      const agora = this.ctx.currentTime;
      this.criarFonte(canal).start(agora, this.deslocamentoCanal(canal));
    }
  }

  // Troca o buffer de um canal (ajuste fino da faixa) sem sair do
  // tempo: a fonte nova entra já na posição atual do ciclo.
  reiniciarCanal(canal) {
    if (this.nativoTocando) {
      // Troca o PCM do canal na ponte; a posição global continua,
      // então o ajuste fino entra sem sair do tempo.
      canal.cachePcmFonte = null;
      canal.nativoFonte = null;
      this.sincronizarCanalNativo(canal);
      return;
    }
    if (!this.tocando || !canal.buffer || !this.ctx) return;
    const agora = this.ctx.currentTime;
    try {
      canal.fonte?.stop();
    } catch {
      // Fonte já parada.
    }
    this.criarFonte(canal).start(agora, this.deslocamentoCanal(canal));
  }

  removerCanal(canal) {
    try {
      canal.fonte?.stop();
    } catch {
      // Fonte já parada.
    }
    canal.fonte = null;
    canal.ganho?.disconnect();
    if (this.nativoTocando || canal.nativoFonte) {
      try {
        this.ponteReproducao()?.removerCanal?.(this.idNativo(canal));
      } catch { /* ponte indisponível */ }
      canal.nativoFonte = null;
    }
    this.canais = this.canais.filter((c) => c !== canal);
  }

  // Saída da tela: desliga o grafo do mixer (mestre, atraso e
  // destino de gravação) e os ganhos dos canais. O próximo player
  // nasce com grafo novo; nada fica ligado ao AudioContext
  // compartilhado segurando resíduo da visita anterior.
  liberarSaidas() {
    this.pausar();
    try {
      this.ponteReproducao()?.parar?.();
      if (MotorLoop.donoNativo === this) {
        this.ponteReproducao()?.limparCanais?.();
        MotorLoop.donoNativo = null;
        for (const canal of this.canais) canal.nativoFonte = null;
      }
    } catch { /* ponte indisponível */ }
    for (const canal of this.canais) {
      try { canal.ganho?.disconnect(); } catch { /* já solto */ }
      canal.ganho = null;
    }
    for (const no of [this.mestre, this.atrasoGravacao]) {
      try { no?.disconnect(); } catch { /* já solto */ }
    }
    this.antiClipGravacao?.desconectar();
    this.antiClipGravacao = null;
    this.mestreLigadoAntiClip = false;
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

// Buffer da faixa alinhado ao ciclo (v0.53): a faixa gravada com
// o BPM alterado fica guardada na forma NATURAL (como foi tocada,
// na duração real da gravação, com taxaGravacao registrada) e é
// convertida UMA única vez para o tempo do ciclo, sem mudar o
// tom, pelo mesmo esticamento da exportação — o resultado fica
// em cache e é reusado na reprodução e na exportação. Antes, a
// conversão era uma reamostragem linear na hora de salvar: isso
// mudava o tom da faixa de forma permanente (gravou rápido, o
// buffer salvo soava grave; ao tocar de novo com o tom mantido,
// o tom errado era preservado — a "distorção" relatada) e ainda
// aliasava sem filtro anti-alias. Faixa antiga, sem
// taxaGravacao, já nasceu alinhada e continua como está (o tom
// dela, se foi gravada com BPM alterado antes da v0.53, já veio
// alterado no arquivo e não tem como desfazer).
const cacheBufferAlinhadoFaixa = new Map();
function esquecerBufferAlinhadoFaixa(faixaId) {
  cacheBufferAlinhadoFaixa.delete(faixaId);
}
async function bufferAlinhadoDaFaixa(ctx, faixa) {
  const natural = pcmParaBuffer(ctx, faixa);
  const taxaGravacao = Number(faixa.taxaGravacao) || 1;
  if (Math.abs(taxaGravacao - 1) < 1e-6 || !natural.length) return natural;
  const chave = faixa.id;
  const emCache = cacheBufferAlinhadoFaixa.get(chave);
  if (emCache && emCache.taxaGravacao === taxaGravacao &&
      emCache.quadrosNaturais === natural.length &&
      emCache.sampleRate === faixa.sampleRate) {
    return emCache.buffer;
  }
  const canais = natural.numberOfChannels;
  const esquerdo = natural.getChannelData(0);
  const direito = canais > 1 ? natural.getChannelData(1) : esquerdo;
  // esticarMixagemSemMudarTom(esq, dir, taxa) devolve duração
  // entrada/taxa; aqui a saída é natural*taxaGravacao (o tempo do
  // ciclo), logo taxa = 1/taxaGravacao.
  const [esticadoE, esticadoD] = await esticarMixagemSemMudarTom(
    esquerdo, direito, 1 / taxaGravacao, null, null);
  const alvoQuadros = Math.max(
    1, Math.round((faixa.ciclos || 1) * (faixa.duracaoCiclo || 0) *
      faixa.sampleRate) || esticadoE.length);
  const alinhado = ctx.createBuffer(canais, alvoQuadros, faixa.sampleRate);
  alinhado.getChannelData(0).set(
    esticadoE.subarray(0, Math.min(alvoQuadros, esticadoE.length)));
  if (canais > 1) {
    alinhado.getChannelData(1).set(
      esticadoD.subarray(0, Math.min(alvoQuadros, esticadoD.length)));
  }
  cacheBufferAlinhadoFaixa.set(chave, {
    taxaGravacao,
    quadrosNaturais: natural.length,
    sampleRate: faixa.sampleRate,
    buffer: alinhado,
  });
  return alinhado;
}

// Buffer da faixa com o ajuste fino aplicado: o conteúdo alinhado
// é rotacionado dentro do próprio ciclo (ajuste positivo atrasa,
// negativo adianta), então o alinhamento vale em qualquer posição
// de início e a cada volta do loop.
async function bufferDaFaixa(ctx, faixa) {
  const base = await bufferAlinhadoDaFaixa(ctx, faixa);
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

// (v0.53) A reamostragem linear que convertia a gravação para o
// tempo do ciclo na hora de salvar foi removida: ela mudava o tom
// da faixa de forma permanente. A faixa agora fica guardada na
// forma natural e é convertida uma única vez, sem mudar o tom,
// em bufferAlinhadoDaFaixa.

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
  const bpmOriginal = limitarBpm(secao.dataset.bpmOriginal, 100);
  const ritmoSlug = secao.dataset.ritmo || "";
  const loopSlug = secao.dataset.loop || "";
  let bpmAtual = bpmOriginal;

  const motor = new MotorLoop(bpmOriginal);
  secao.__motor = motor; // exposto para teste do artefato
  // Pré-aquecimento (v0.49): decodifica os stems e envia o PCM à
  // ponte nativa em tempo ocioso, para o primeiro Play e a
  // gravação não pagarem esse custo no toque. Sem ponte/opção
  // desligada, não faz nada.
  {
    const preaquecer = () => {
      if (!secao.isConnected) return;
      motor.carregar().then(() => {
        if (secao.isConnected) motor.prepararNativo();
      }).catch(() => { /* Play tenta de novo no toque */ });
    };
    if (typeof requestIdleCallback === "function") {
      requestIdleCallback(preaquecer, { timeout: 1500 });
    } else {
      setTimeout(preaquecer, 400);
    }
  }

  const mixer = secao.querySelector("[data-mixer]");
  let faixasSalvas = [];

  // Bloqueio durante a gravação (v0.50, pedido dele): ao iniciar
  // gravação de áudio ou vídeo, Play/Stop, BPM e mudanças de tela
  // ficam bloqueados até terminar ou cancelar. Parar e Cancelar a
  // própria gravação continuam livres. O estado é um conjunto por
  // tipo (áudio/vídeo): só desbloqueia quando nenhum dos dois está
  // preparando/gravando/parando, e qualquer falha/cancelamento/
  // saída passa por pintarBotaoGravar*("pronto"/"pendente") ou por
  // liberarBloqueioGravacao() — a interface nunca fica presa.
  const bloqueiosGravacao = new Set();
  const estadoAnteriorBloqueio = new WeakMap();
  let hashBloqueadoGravacao = null;
  function elementosBloqueadosGravacao() {
    const seletores = [
      "[data-tocar]",
      "[data-bpm-menos]",
      "[data-bpm-mais]",
      "[data-variacao-anterior]",
      "[data-variacao-proxima]",
      "[data-variacao-ponto]",
      "[data-menu-dev-botao]",
      ".botao-detalhes",
    ];
    const dentro = seletores.flatMap((sel) => [...document.querySelectorAll(sel)]);
    const links = [...document.querySelectorAll(
      '.appbar a[href^="#"], .abas a[href^="#"], #conteudo a[href^="#"]',
    )];
    const botoesTopo = [...document.querySelectorAll(".appbar button")];
    return [...new Set([...dentro, ...links, ...botoesTopo])].filter((el) =>
      !el.closest("[data-gravacao-painel], [data-video-painel]"));
  }
  function aplicarBloqueioGravacao() {
    const ativo = bloqueiosGravacao.size > 0;
    secao.dataset.gravacaoBloqueada = ativo ? "1" : "0";
    document.body?.classList.toggle("gravacao-bloqueada", ativo);
    if (ativo && hashBloqueadoGravacao === null) {
      hashBloqueadoGravacao = location.hash;
    }
    if (!ativo) hashBloqueadoGravacao = null;
    globalThis.__POVARIA_BLOQUEIO_GRAVACAO__ = ativo
      ? { ativo: true, hash: hashBloqueadoGravacao, restaurando: false }
      : null;
    for (const el of elementosBloqueadosGravacao()) {
      if (!estadoAnteriorBloqueio.has(el)) {
        estadoAnteriorBloqueio.set(el, {
          disabled: "disabled" in el ? el.disabled : undefined,
          tabIndex: el.getAttribute("tabindex"),
          ariaDisabled: el.getAttribute("aria-disabled"),
        });
      }
      const anterior = estadoAnteriorBloqueio.get(el);
      if (ativo) {
        if ("disabled" in el) el.disabled = true;
        el.setAttribute("aria-disabled", "true");
        el.setAttribute("tabindex", "-1");
        el.classList.add("bloqueado-gravacao");
      } else {
        if ("disabled" in el && anterior.disabled !== undefined) {
          el.disabled = anterior.disabled;
        }
        if (anterior.ariaDisabled === null) el.removeAttribute("aria-disabled");
        else el.setAttribute("aria-disabled", anterior.ariaDisabled);
        if (anterior.tabIndex === null) el.removeAttribute("tabindex");
        else el.setAttribute("tabindex", anterior.tabIndex);
        el.classList.remove("bloqueado-gravacao");
        estadoAnteriorBloqueio.delete(el);
      }
    }
  }
  function definirBloqueioGravacao(tipo, ativo) {
    if (ativo) bloqueiosGravacao.add(tipo);
    else bloqueiosGravacao.delete(tipo);
    aplicarBloqueioGravacao();
  }
  function liberarBloqueioGravacao() {
    bloqueiosGravacao.clear();
    aplicarBloqueioGravacao();
  }
  // Clique em link de tela durante a gravação não navega (o
  // roteador também confere o bloqueio global no hashchange, para
  // o voltar do aparelho não desmontar a tela gravando).
  const impedirNavegacaoGravando = (evento) => {
    if (!bloqueiosGravacao.size) return;
    const link = evento.target?.closest?.('a[href^="#"]');
    if (!link || link.closest("[data-gravacao-painel], [data-video-painel]")) return;
    evento.preventDefault();
    evento.stopPropagation();
  };
  document.addEventListener("click", impedirNavegacaoGravando, true);
  secao.__definirBloqueioGravacao = definirBloqueioGravacao;
  secao.__liberarBloqueioGravacao = liberarBloqueioGravacao;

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
      // Faixa desativada fica em cor mais clara (v0.40): dá para
      // ver de relance quem está fora da mixagem.
      linha.classList.toggle("canal-inativo", canal.silenciado);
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
        faixaAdicionada: true,
        nomeFaixa: faixa.nome,
        nome: faixa.nome,
        caminho: null,
        nivel: faixa.nivel ?? 0.9,
        silenciado: false,
        ajusteMs: Number(faixa.ajusteMs) || 0,
        // Seletor Loop (v0.32): faixa antiga, sem o campo, repete.
        loop: faixa.loop !== false,
        buffer: ctx ? await bufferDaFaixa(ctx, faixa) : null,
        bufferSalvo: null,
        duracaoPropria: faixa.ciclos * (motor.ciclo || faixa.duracaoCiclo || 0) || null,
        ganho: null,
        fonte: null,
      };
      canal.bufferSalvo = canal.buffer;
      if (!canal.duracaoPropria && canal.buffer) {
        canal.duracaoPropria = canal.buffer.duration;
      }
      const molde = document.createElement("template");
      const cardFaixa = `<div class="card-loop" data-card-loop>
            <strong class="card-loop-titulo">Sobre este loop</strong>
            <dl class="card-loop-campos">
            <div class="card-loop-linha"><dt>Autor:</dt>
              <dd>Você — faixa gravada neste aparelho</dd></div>
            <div class="card-loop-linha"><dt>Tempo:</dt>
              <dd><span data-loop-tempo>${bpmAtual} BPM</span></dd></div>
            </dl>
          </div>`;
      molde.innerHTML = linhaCanal({
        indice: motor.canais.length,
        nome: faixa.nome,
        slugInstrumento: null,
        nivel: canal.nivel,
        faixaId: faixa.id,
        faixaAdicionada: true,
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
             <button type="button" data-ajuste-audio hidden${faixa.ajusteAudioUsado ? " disabled" : ""} title="${faixa.ajusteAudioUsado ? "Ajustar Áudio já foi usado nesta faixa" : "Corrigir a sincronia desta faixa (uso único)"}">Ajustar Áudio</button>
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
      ).replace("<span data-info-loop></span>", cardFaixa);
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
          canal.buffer = await bufferDaFaixa(ctxAtual, faixa);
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
        // O alvo é em ms do tempo do ciclo; o PCM guardado é o
        // natural (v0.53), então a rotação nele é alvo/taxaGravacao.
        const taxaGravacaoFaixa = Number(faixa.taxaGravacao) || 1;
        const deslocamento = Math.round(
          (alvoMs / 1000) * faixa.sampleRate / taxaGravacaoFaixa);
        esquecerBufferAlinhadoFaixa(faixa.id);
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
          canal.buffer = await bufferDaFaixa(ctxAtual, faixa);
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

  // BPM: o número muda na hora e a troca de andamento acompanha
  // quase na hora (v0.53). Antes ela esperava 300 ms sem novo
  // toque: subindo/descendo muito o BPM toque a toque, o número
  // já mostrava o andamento novo mas o loop, o click e as 4
  // bolinhas seguiam no andamento anterior até a pessoa parar de
  // tocar — era o "as bolinhas não acompanham a velocidade".
  // Agora a espera é só 50 ms (coalesce toques no mesmo instante,
  // sem segurar a troca), e cada toque humano já troca o
  // andamento do motor, do click e das luzes juntos.
  // O rótulo técnico de estado do tom que ficava abaixo do
  // seletor saiu da interface na v0.53: era diagnóstico de teste
  // (qual caminho de time-stretch estava ativo); o comportamento
  // continua o mesmo, sem o texto.
  let timerBpm = null;
  const pintarAvisoBpmGravacao = () => {
    const caixa = secao.querySelector("[data-gravacao-bpm-aviso]");
    const texto = secao.querySelector("[data-gravacao-bpm-texto]");
    if (!caixa || !texto) return;
    const alterado = bpmAtual !== bpmOriginal;
    caixa.hidden = !alterado;
    if (alterado) {
      texto.textContent =
        `Você está em ${bpmAtual} BPM; o BPM natural deste loop é ` +
        `${bpmOriginal}. Dá para gravar assim: a faixa fica guardada ` +
        `como você tocou e é convertida uma única vez, sem mudar o ` +
        `tom, para alinhar ao ciclo. Para a máxima qualidade (sem ` +
        `conversão nenhuma), grave no BPM natural.`;
      const botaoNatural = secao.querySelector("[data-gravacao-bpm-natural]");
      if (botaoNatural) {
        botaoNatural.textContent =
          `Voltar ao BPM natural (${bpmOriginal}) para gravar`;
      }
    }
  };
  const aplicarBpm = () => {
    const valor = secao.querySelector("[data-bpm-valor]");
    if (valor) valor.textContent = String(bpmAtual);
    for (const tempo of secao.querySelectorAll("[data-loop-tempo]")) {
      tempo.textContent = `${bpmAtual} BPM`;
    }
    pintarCicloMs();
    pintarAvisoBpmGravacao();
    clearTimeout(timerBpm);
    timerBpm = setTimeout(() => {
      timerBpm = null;
      motor.definirTaxa(bpmAtual / bpmOriginal);
      pintarCicloMs();
      // Luzes/click derivam da âncora do motor: repintar já, sem
      // esperar o próximo quadro, para o tempo aceso ser o do
      // andamento novo desde a troca.
      pintarLuzesCiclo();
    }, 50);
  };
  secao.querySelector("[data-bpm-menos]")?.addEventListener("click", () => {
    if (bloqueiosGravacao.size) return;
    bpmAtual = limitarBpm(bpmAtual - 2, bpmOriginal);
    aplicarBpm();
  });
  secao.querySelector("[data-bpm-mais]")?.addEventListener("click", () => {
    if (bloqueiosGravacao.size) return;
    bpmAtual = limitarBpm(bpmAtual + 2, bpmOriginal);
    aplicarBpm();
  });
  secao.querySelector("[data-gravacao-bpm-natural]")
    ?.addEventListener("click", () => {
      if (bloqueiosGravacao.size) return;
      bpmAtual = bpmOriginal;
      aplicarBpm();
    });
  pintarAvisoBpmGravacao();

  // Detectar BPM (v0.53; botão na janelinha do metrônomo desde
  // a v0.54, pedido dele): mix dos instrumentos da variação atual
  // (modo ciclo). O de arquivo mora em Configurações >
  // Desenvolvedor > Scripts. Mostra BPM,
  // confiança e candidatos rivais; só aplica no seletor de BPM da
  // tela se a pessoa confirmar em "Usar este BPM" — nunca
  // sobrescreve o cadastro do loop sozinho.
  secao.__detectarBpmDeAmostras = detectarBpmDeAmostras; // teste do artefato
  secao.__detectarBpmDoBuffer = detectarBpmDoBuffer; // teste do artefato
  let bpmDetectadoPendente = null;
  const mostrarResultadoBpm = (resultado, origem) => {
    const caixa = secao.querySelector("[data-detectar-bpm-resultado]");
    const texto = secao.querySelector("[data-detectar-bpm-texto]");
    if (!caixa || !texto) return;
    bpmDetectadoPendente = limitarBpm(resultado.bpmArredondado, bpmOriginal);
    const rivais = resultado.candidatos.slice(1, 4)
      .map((c) => `${c.bpm.toFixed(1)} BPM`).join(", ");
    texto.textContent =
      `${origem}: ${resultado.bpm.toFixed(1)} BPM ` +
      `(confiança ${resultado.confiancaRotulo}, ` +
      `${Math.round(resultado.confianca * 100)}%). ` +
      (rivais ? `Candidatos rivais: ${rivais}. ` : "") +
      (resultado.avisos.length ? `${resultado.avisos.join(" ")} ` : "") +
      `O cadastro do loop continua ${bpmOriginal} BPM; ` +
      `"Usar este BPM" só ajusta o seletor desta tela.`;
    caixa.hidden = false;
    secao.dataset.bpmDetectado = String(resultado.bpmArredondado);
    secao.dataset.bpmDetectadoConfianca = resultado.confianca.toFixed(3);
  };
  const mostrarErroBpm = (erro) => {
    const caixa = secao.querySelector("[data-detectar-bpm-resultado]");
    const texto = secao.querySelector("[data-detectar-bpm-texto]");
    bpmDetectadoPendente = null;
    if (texto) {
      texto.textContent =
        `Não consegui detectar o BPM: ${erro?.message || erro}. ` +
        `O BPM da tela continua ${bpmAtual}.`;
    }
    if (caixa) caixa.hidden = false;
    const aplicar = secao.querySelector("[data-detectar-bpm-aplicar]");
    if (aplicar) aplicar.disabled = true;
  };
  secao.querySelector("[data-detectar-bpm-loop]")
    ?.addEventListener("click", async () => {
      const aplicar = secao.querySelector("[data-detectar-bpm-aplicar]");
      if (aplicar) aplicar.disabled = false;
      try {
        await motor.carregar();
        const stems = motor.canais.filter(
          (c) => c.buffer && !c.faixaAdicionada);
        if (!stems.length || !motor.ciclo) {
          throw new Error("loop ainda sem áudio carregado");
        }
        // Mix de todos os instrumentos no ciclo exato (stem
        // sozinho e esparso erra mais; mudo/volume do mixer não
        // entram — é a pulsação do loop, não da mixagem atual).
        const sampleRate = stems[0].buffer.sampleRate;
        const quadros = Math.round(motor.ciclo * sampleRate);
        const mix = new Float32Array(quadros);
        for (const canal of stems) {
          const dados = canal.buffer.getChannelData(0);
          const n = Math.min(quadros, dados.length);
          for (let i = 0; i < n; i++) mix[i] += dados[i];
        }
        mostrarResultadoBpm(
          detectarBpmDeAmostras(mix, sampleRate, { modo: "ciclo" }),
          "BPM detectado no mix dos instrumentos deste loop");
      } catch (erro) {
        mostrarErroBpm(erro);
      }
    });
  secao.querySelector("[data-detectar-bpm-aplicar]")
    ?.addEventListener("click", () => {
      if (!bpmDetectadoPendente || bloqueiosGravacao.size) return;
      bpmAtual = bpmDetectadoPendente;
      aplicarBpm();
      avisar(
        `BPM da tela ajustado para ${bpmAtual} (detectado). ` +
        `O cadastro do loop continua ${bpmOriginal} BPM.`,
        "sucesso",
      );
    });
  secao.querySelector("[data-detectar-bpm-fechar]")
    ?.addEventListener("click", () => {
      const caixa = secao.querySelector("[data-detectar-bpm-resultado]");
      if (caixa) caixa.hidden = true;
      bpmDetectadoPendente = null;
    });

  const pintarBotao = () => {
    pintarCicloMs();
    botao.innerHTML = icone(motor.tocando ? "pausar" : "tocar");
    botao.setAttribute("aria-label", motor.tocando ? "Pausar" : "Tocar");
    botao.classList.toggle("tocando", motor.tocando);
    if (motor.tocando) iniciarLuzesCiclo();
    else pararLuzesCiclo();
  };

  // Metrônomo do ciclo (v0.50, pedido dele): o antigo marcador
  // de ciclos virou metrônomo — 4 bolinhas, um tempo do BPM por
  // vez (o primeiro de cada ciclo, acentuado), sincronizado ao
  // relógio único do motor. Abaixo, no lugar do texto
  // "Ciclos: 0", uma barra bem pequena mostra o andamento do
  // ciclo do loop.
  const caixaLuzes = secao.querySelector("[data-luzes-ciclo]");
  const luzesCiclo = [...secao.querySelectorAll("[data-luz-ciclo]")];
  const barraProgressoCiclo = secao.querySelector("[data-progresso-ciclo]");
  const preenchimentoProgressoCiclo = secao.querySelector(
    "[data-progresso-ciclo-preenchimento]",
  );
  // Metrônomo com click (v0.51; sincronia corrigida na v0.52):
  // as 4 bolinhas marcam o tempo do BPM (60/BPM), com o
  // primeiro tempo junto do início de cada ciclo. Tocar nas
  // bolinhas abre as configurações básicas (ativo, volume,
  // som); o item completo fica em Configurações > Metrônomo.
  const cacheBuffersClick = new Map();
  function bufferClickMetronomo(ctx, acento) {
    const som = somMetronomo();
    const chave = `${som}:${acento ? 1 : 0}:${ctx.sampleRate}`;
    if (cacheBuffersClick.has(chave)) return cacheBuffersClick.get(chave);
    const duracao = som === "sino" ? 0.16 : 0.07;
    const amostras = Math.round(ctx.sampleRate * duracao);
    const buffer = ctx.createBuffer(1, amostras, ctx.sampleRate);
    const dados = buffer.getChannelData(0);
    const frequencias = {
      click: acento ? 1560 : 1040,
      madeira: acento ? 920 : 660,
      sino: acento ? 2093 : 1568,
      beep: acento ? 1320 : 990,
      tambor: acento ? 190 : 150,
    };
    const frequencia = frequencias[som] || frequencias.click;
    let semente = 22222;
    for (let i = 0; i < amostras; i++) {
      const t = i / ctx.sampleRate;
      const envelope = Math.exp(-t / (som === "sino" ? 0.05 : 0.012));
      let amostra = Math.sin(2 * Math.PI * frequencia * t);
      if (som === "madeira") {
        amostra = amostra * 0.8 +
          0.35 * Math.sin(2 * Math.PI * frequencia * 2.7 * t);
      } else if (som === "beep") {
        amostra = amostra * 0.85 +
          0.25 * Math.sin(2 * Math.PI * frequencia * 3 * t);
      } else if (som === "tambor") {
        semente = (semente * 1103515245 + 12345) % 2147483648;
        const ruido = semente / 1073741824 - 1;
        amostra = amostra * 0.9 + ruido * 0.25 * Math.exp(-t / 0.006);
      }
      dados[i] = 0.7 * envelope * amostra;
    }
    cacheBuffersClick.set(chave, buffer);
    return buffer;
  }
  function tocarClickMetronomo(ctx, quando, acento) {
    const fonte = ctx.createBufferSource();
    fonte.buffer = bufferClickMetronomo(ctx, acento);
    let destino = ctx.destination;
    if (ctx.createGain) {
      const ganho = ctx.createGain();
      ganho.gain.value = (volumeMetronomo() / 100) * 0.9;
      ganho.connect(ctx.destination);
      destino = ganho;
    }
    fonte.connect(destino);
    fonte.start(quando);
    return fonte;
  }
  let timerMetronomo = null;
  let fontesClickMetronomo = [];
  let assinaturaMetronomo = "";
  // Próximo click como (ciclo, tempo) a partir da âncora
  // motor.inicio, que é sempre um início de ciclo (real ou
  // virtual, após reancorar no BPM/troca de motor).
  let proximoCliqueMetronomo = { ciclo: 0, tempo: 0 };
  const clicksMetronomoMarcados = [];
  function publicarClicksMetronomo() {
    secao.dataset.metronomoClicks = clicksMetronomoMarcados
      .map((t) => t.toFixed(3)).join(",");
  }
  function cancelarClicksFuturosMetronomo() {
    const agora = motor.ctx?.currentTime ?? 0;
    for (const item of fontesClickMetronomo) {
      if (item.quando > agora) {
        try { item.fonte.stop(); } catch { /* já soou */ }
      }
    }
    fontesClickMetronomo = fontesClickMetronomo.filter(
      (item) => item.quando <= agora && item.quando > agora - 0.2,
    );
    // Click cancelado não fica registrado como se tivesse soado.
    for (let i = clicksMetronomoMarcados.length - 1; i >= 0; i--) {
      if (clicksMetronomoMarcados[i] > agora) {
        clicksMetronomoMarcados.splice(i, 1);
      }
    }
    publicarClicksMetronomo();
  }
  // Metrônomo sincronizado (v0.52): o tempo é o do BPM
  // (60/BPM atual), NÃO o ciclo dividido por 4 — ciclo de 8 ou
  // 16 tempos (jongo, Angola) clicava a cada 2/4 tempos e
  // descompassava do andamento. A grade nasce no início de cada
  // ciclo (primeiro tempo junto do início, sempre, acentuado) e
  // anda de tempo em tempo dentro dele, ancorada na posição
  // global do motor (motor.inicio + ciclo/tempo). Troca de BPM,
  // pausa/retomada, troca de variação e troca de motor
  // (nativo/WebAudio) mudam a assinatura: clicks futuros são
  // cancelados e o próximo tempo é recalculado da posição real.
  // No caminho nativo o loop sai pelo AudioTrack (latência já
  // compensada na antecipação do play) e o click pelo WebAudio:
  // o click é agendado outputLatency antes para os dois soarem
  // juntos; no WebAudio os dois têm a mesma latência e o
  // deslocamento é zero.
  function agendarClicksMetronomo() {
    const ctx = motor.ctx;
    if (!ctx || !motor.tocando || !motor.ciclo || !metronomoAtivo()) return;
    const tempoBuffer = 60 / motor.bpmOriginal; // 1 tempo no BPM original
    const duracaoTempo = tempoBuffer / motor.taxa; // = 60/BPM atual
    const deslocamento = motor.nativoTocando
      ? Math.min(0.2, ctx.outputLatency || ctx.baseLatency || 0)
      : 0;
    const assinatura =
      `${motor.inicio}|${motor.taxa}|${motor.ciclo}|${motor.bpmOriginal}|${motor.nativoTocando ? 1 : 0}`;
    if (assinatura !== assinaturaMetronomo) {
      assinaturaMetronomo = assinatura;
      cancelarClicksFuturosMetronomo();
      const decorrido = (ctx.currentTime - motor.inicio) * motor.taxa;
      if (decorrido <= 0) {
        proximoCliqueMetronomo = { ciclo: 0, tempo: 0 };
      } else {
        let ciclo = Math.floor(decorrido / motor.ciclo);
        const dentro = decorrido - ciclo * motor.ciclo;
        let tempo = Math.ceil(dentro / tempoBuffer - 1e-6);
        if (tempo * tempoBuffer >= motor.ciclo - 1e-6) {
          ciclo += 1;
          tempo = 0;
        }
        proximoCliqueMetronomo = { ciclo, tempo };
      }
    }
    while (true) {
      const { ciclo, tempo } = proximoCliqueMetronomo;
      const quando = motor.inicio +
        (ciclo * motor.ciclo + tempo * tempoBuffer) / motor.taxa;
      if (quando >= ctx.currentTime + 0.3) break;
      if (quando >= ctx.currentTime - 0.02) {
        const acento = tempo % 4 === 0;
        const fonte = tocarClickMetronomo(
          ctx, Math.max(quando - deslocamento, ctx.currentTime), acento);
        fontesClickMetronomo.push({ fonte, quando });
        clicksMetronomoMarcados.push(quando);
        if (clicksMetronomoMarcados.length > 64) {
          clicksMetronomoMarcados.splice(
            0, clicksMetronomoMarcados.length - 64);
        }
        publicarClicksMetronomo();
        secao.dataset.metronomoInicio = motor.inicio.toFixed(3);
        secao.dataset.metronomoDuracaoTempo = duracaoTempo.toFixed(6);
        secao.dataset.metronomoDeslocamentoClick = deslocamento.toFixed(3);
        secao.dataset.metronomoTemposPorCiclo =
          String(Math.floor((motor.ciclo - 1e-6) / tempoBuffer) + 1);
      }
      // Avança um tempo; ao passar do fim do ciclo, o próximo é
      // o primeiro tempo do ciclo seguinte (junto do início dele).
      let proximoTempo = tempo + 1;
      let proximoCiclo = ciclo;
      if (proximoTempo * tempoBuffer >= motor.ciclo - 1e-6) {
        proximoTempo = 0;
        proximoCiclo = ciclo + 1;
      }
      proximoCliqueMetronomo = { ciclo: proximoCiclo, tempo: proximoTempo };
    }
    fontesClickMetronomo = fontesClickMetronomo.filter(
      (item) => item.quando > ctx.currentTime - 0.2,
    );
  }
  function iniciarMetronomo() {
    agendarClicksMetronomo();
    if (timerMetronomo === null) {
      timerMetronomo = setInterval(agendarClicksMetronomo, 80);
    }
  }
  function pararMetronomo() {
    if (timerMetronomo !== null) clearInterval(timerMetronomo);
    timerMetronomo = null;
    assinaturaMetronomo = "";
    cancelarClicksFuturosMetronomo();
  }
  // Configurações básicas do metrônomo ao tocar nas bolinhas.
  const modalMetronomo = secao.querySelector("[data-metronomo-modal]");
  function pintarMetronomoPlayer() {
    const ativo = secao.querySelector("[data-metronomo-ativo-player]");
    if (ativo) ativo.checked = metronomoAtivo();
    const volume = secao.querySelector("[data-metronomo-volume-player]");
    if (volume) volume.value = String(volumeMetronomo());
    const saida = secao.querySelector(
      "[data-metronomo-volume-valor-player]");
    if (saida) saida.textContent = `${volumeMetronomo()}%`;
    const som = secao.querySelector("[data-metronomo-som-player]");
    if (som) som.value = somMetronomo();
    caixaLuzes?.classList.toggle("metronomo-desligado", !metronomoAtivo());
  }
  caixaLuzes?.addEventListener("click", () => {
    if (bloqueiosGravacao.size) return;
    pintarMetronomoPlayer();
    if (modalMetronomo) modalMetronomo.hidden = false;
  });
  for (const fechar of secao.querySelectorAll(
    "[data-metronomo-fechar], [data-metronomo-pronto]")) {
    fechar.addEventListener("click", () => {
      if (modalMetronomo) modalMetronomo.hidden = true;
    });
  }
  modalMetronomo?.addEventListener("click", (evento) => {
    if (evento.target === modalMetronomo) modalMetronomo.hidden = true;
  });
  secao.querySelector("[data-metronomo-ativo-player]")
    ?.addEventListener("change", (e) => {
      definirMetronomoAtivo(e.target.checked);
      pintarMetronomoPlayer();
      if (!e.target.checked) cancelarClicksFuturosMetronomo();
      else agendarClicksMetronomo();
    });
  secao.querySelector("[data-metronomo-volume-player]")
    ?.addEventListener("input", (e) => {
      definirVolumeMetronomo(e.target.value);
      pintarMetronomoPlayer();
    });
  secao.querySelector("[data-metronomo-som-player]")
    ?.addEventListener("change", (e) => {
      definirSomMetronomo(e.target.value);
      pintarMetronomoPlayer();
    });
  pintarMetronomoPlayer();
  let quadroLuzes = null;
  let tempoLuzes = -1;
  let totalCiclosPintado = -1;
  let progressoCicloPintado = -1;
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
  // Bolinhas do metrônomo (v0.53): o tempo aceso é SEMPRE derivado
  // da âncora do motor (motor.inicio + taxa), a mesma grade do
  // click — nunca um contador que anda por conta própria. Três
  // causas faziam as bolinhas não acompanharem o BPM ao aumentar/
  // diminuir muito: (1) a troca de andamento esperava 300 ms sem
  // novo toque (agora 50 ms, ver aplicarBpm); (2) a transição CSS
  // de 60 ms borrava o acendimento — a 260 BPM o tempo dura
  // 231 ms e a bolinha levava 1/4 dele para acender de verdade
  // (transição removida no styles.css); (3) a pintura dependia só
  // do requestAnimationFrame, quantizado ao quadro da tela e
  // sujeito a throttle do WebView. Agora um timer agenda a
  // pintura para o instante exato do próximo tempo (derivado da
  // âncora) e um vigia curto re-deriva da âncora se algo atrasar
  // (troca de BPM no meio, quadro perdido) — em toda a faixa
  // 40–260, sincronizado com o início do ciclo e com o click.
  const temposLuzesRegistrados = [];
  let ultimoTempoGlobalLuzes = -1;
  function registrarTemposLuzes(agora) {
    // Instantes (ctx.currentTime) em que cada tempo começou,
    // derivados da âncora — é a evidência mensurável do
    // acendimento, como metronomoClicks é a do click.
    const tempoBuffer = 60 / motor.bpmOriginal;
    const decorrido = (agora - motor.inicio) * motor.taxa;
    if (decorrido < 0) return;
    const tempoGlobal = Math.floor(decorrido / tempoBuffer);
    const primeiro = Math.max(ultimoTempoGlobalLuzes + 1, tempoGlobal - 63);
    for (let t = primeiro; t <= tempoGlobal; t++) {
      temposLuzesRegistrados.push(
        motor.inicio + (t * tempoBuffer) / motor.taxa);
    }
    ultimoTempoGlobalLuzes = tempoGlobal;
    if (temposLuzesRegistrados.length > 64) {
      temposLuzesRegistrados.splice(0, temposLuzesRegistrados.length - 64);
    }
    secao.dataset.luzesTempos = temposLuzesRegistrados
      .map((t) => t.toFixed(3)).join(",");
    secao.dataset.luzesDuracaoTempo = (tempoBuffer / motor.taxa).toFixed(6);
  }
  function pintarLuzesCiclo() {
    const ctx = motor.ctx;
    let tempoAtual = -1;
    let fracaoCiclo = 0;
    if (motor.tocando && motor.ciclo && ctx && ctx.currentTime >= motor.inicio) {
      const posicao = motor.posicaoNoCiclo();
      fracaoCiclo = Math.min(1, Math.max(0, posicao / motor.ciclo));
      // Bolinha pelo tempo do BPM dentro do ciclo (v0.52), igual
      // ao click: tempo 1 no início do ciclo, repetindo de 4 em 4.
      tempoAtual = Math.floor(posicao / (60 / motor.bpmOriginal)) % 4;
      registrarTemposLuzes(ctx.currentTime);
    }
    // Total interno continua alimentando o estado compartilhado;
    // o texto "Ciclos: N" saiu da tela a pedido dele.
    const total = motor.ciclosCompletos();
    if (total !== totalCiclosPintado) {
      totalCiclosPintado = total;
      atualizarEstadoLoop();
    }
    const percentual = Math.round(fracaoCiclo * 100);
    if (percentual !== progressoCicloPintado) {
      progressoCicloPintado = percentual;
      if (preenchimentoProgressoCiclo) {
        preenchimentoProgressoCiclo.style.width = `${percentual}%`;
      }
      barraProgressoCiclo?.setAttribute("aria-valuenow", String(percentual));
      if (barraProgressoCiclo) {
        barraProgressoCiclo.dataset.progresso = String(percentual);
      }
    }
    if (tempoAtual === tempoLuzes) return;
    tempoLuzes = tempoAtual;
    luzesCiclo.forEach((luz, i) => {
      luz.classList.toggle("acesa", i === tempoAtual);
      luz.classList.toggle("tempo-atual", i === tempoAtual);
    });
    caixaLuzes?.setAttribute(
      "aria-label",
      tempoAtual >= 0
        ? `Metrônomo: tempo ${tempoAtual + 1} de 4`
        : "Metrônomo: parado",
    );
    if (caixaLuzes) {
      caixaLuzes.dataset.tempoAtual = tempoAtual >= 0 ? String(tempoAtual + 1) : "0";
    }
  }
  function iniciarLuzesCiclo() {
    iniciarMetronomo();
    iniciarAgendadorLuzes();
    if (quadroLuzes !== null) return;
    const passo = () => {
      quadroLuzes = null;
      try {
        pintarLuzesCiclo();
      } finally {
        // Um erro de pintura não pode matar o laço das luzes.
        if (motor.tocando && secao.isConnected) {
          quadroLuzes = requestAnimationFrame(passo);
        }
      }
    };
    quadroLuzes = requestAnimationFrame(passo);
  }
  // Agendador das luzes (v0.53): acorda no instante exato do
  // próximo tempo (âncora do motor), pinta e reagenda; o vigia
  // de 50 ms re-deriva da âncora quando a troca de BPM muda a
  // grade no meio ou o WebView atrasa um timer. Parar limpa os
  // dois — nenhum timer fica vivo com o loop parado.
  let timerLuzes = null;
  let vigiaLuzes = null;
  function agendarProximaLuz() {
    if (timerLuzes !== null) clearTimeout(timerLuzes);
    timerLuzes = null;
    const ctx = motor.ctx;
    if (!motor.tocando || !motor.ciclo || !ctx) return;
    const tempoBuffer = 60 / motor.bpmOriginal;
    const decorrido = (ctx.currentTime - motor.inicio) * motor.taxa;
    const proximoTempo = Math.floor(decorrido / tempoBuffer) + 1;
    const quando = motor.inicio + (proximoTempo * tempoBuffer) / motor.taxa;
    const esperaMs = Math.max(0, (quando - ctx.currentTime) * 1000);
    timerLuzes = setTimeout(() => {
      timerLuzes = null;
      pintarLuzesCiclo();
      agendarProximaLuz();
    }, esperaMs);
  }
  function iniciarAgendadorLuzes() {
    agendarProximaLuz();
    if (vigiaLuzes === null) {
      vigiaLuzes = setInterval(() => {
        if (!motor.tocando || !secao.isConnected) return;
        pintarLuzesCiclo();
        if (timerLuzes === null) agendarProximaLuz();
      }, 50);
    }
  }
  function pararLuzesCiclo() {
    pararMetronomo();
    if (quadroLuzes !== null) cancelAnimationFrame(quadroLuzes);
    quadroLuzes = null;
    if (timerLuzes !== null) clearTimeout(timerLuzes);
    timerLuzes = null;
    if (vigiaLuzes !== null) clearInterval(vigiaLuzes);
    vigiaLuzes = null;
    // -2 (não -1): pintarLuzesCiclo compara com o tempo atual
    // (-1 parado) e retornaria sem apagar a bolinha acesa.
    tempoLuzes = -2;
    ultimoTempoGlobalLuzes = -1;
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
    if (bloqueiosGravacao.size) return;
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
    // Exportar como se ouve no play (v0.51): com "Manter tom"
    // ligado, a mixagem é renderizada no andamento original e
    // esticada inteira para o BPM escolhido, sem mudar o tom e
    // sem desalinhar stems/faixas entre si. Desligado, renderiza
    // já no andamento novo, com o tom acompanhando — igual ao
    // play nesse modo.
    const manterTomExportacao = manterTomAoAlterarBpm();
    const taxaRender = manterTomExportacao ? 1 : motor.taxa;
    const duracao = (ciclos * motor.ciclo) / motor.taxa;
    const totalRender = Math.round(ciclos * motor.ciclo / taxaRender * sampleRate);
    let esquerdo = new Float32Array(totalRender);
    let direito = new Float32Array(totalRender);
    const canaisAtivos = motor.canais.filter(
      (canal) => canal.buffer && !canal.silenciado && canal.nivel && motor.duracaoCanal(canal),
    );
    const BLOCO = 24000; // 0,5 s por vez: a tela continua respondendo
    for (let inicio = 0; inicio < totalRender; inicio += BLOCO) {
      if (controle?.cancelado) throw erroCancelado();
      const fimBloco = Math.min(totalRender, inicio + BLOCO);
      for (const canal of canaisAtivos) {
        const buffer = canal.buffer;
        const duracaoCanal = motor.duracaoCanal(canal);
        const canaisBuffer = buffer.numberOfChannels || 1;
        const dados = [];
        for (let c = 0; c < canaisBuffer; c++) dados.push(buffer.getChannelData(c));
        const taxaBuffer = buffer.sampleRate;
        for (let i = inicio; i < fimBloco; i++) {
          const tempoReal = i / sampleRate;
          const tempoDecorrido = tempoReal * taxaRender;
          // Faixa com Loop desmarcado (v0.32) soa só na primeira
          // passagem também no MP3 exportado.
          if (canal.loop === false &&
              tempoDecorrido >= duracaoCanal) continue;
          const tempoBuffer = tempoDecorrido % duracaoCanal;
          const pos = tempoBuffer * taxaBuffer;
          const a = Math.floor(pos) % buffer.length;
          const b = (a + 1) % buffer.length;
          const fracao = pos - Math.floor(pos);
          const amostra = (dadosCanal) =>
            dadosCanal[a] + (dadosCanal[b] - dadosCanal[a]) * fracao;
          esquerdo[i] += amostra(dados[0]) * canal.nivel;
          direito[i] += amostra(dados[canaisBuffer > 1 ? 1 : 0]) * canal.nivel;
        }
      }
      aoProgresso?.(0.35 * (fimBloco / totalRender), "Mixando o loop…");
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    if (manterTomExportacao && Math.abs(motor.taxa - 1) > 1e-6) {
      [esquerdo, direito] = await esticarMixagemSemMudarTom(
        esquerdo, direito, motor.taxa, controle,
        (fracao) => aoProgresso?.(
          0.35 + 0.15 * fracao, "Ajustando o andamento sem mudar o tom…"),
      );
    }
    const total = esquerdo.length;
    const fadeIn = fadeInExportarAudio();
    const fadeOut = fadeOutExportarAudio();
    aplicarFadesExportacao(esquerdo, direito, sampleRate, fadeIn, fadeOut);
    secao.dataset.exportacaoTom = manterTomExportacao ? "mantido" : "acompanha-bpm";
    secao.dataset.exportacaoFade = [
      fadeIn.ativo ? `in:${fadeIn.segundos}` : "in:off",
      fadeOut.ativo ? `out:${fadeOut.segundos}` : "out:off",
    ].join(",");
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
      aoProgresso?.(0.5 + 0.1 * (fimBloco / total), "Preparando o MP3…");
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    const qualidade = qualidadeExportarAudio();
    secao.dataset.exportacaoQualidade = String(qualidade);
    const codificador = new globalThis.lamejs.Mp3Encoder(2, sampleRate, qualidade);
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
    // ID tags (v0.51): app, autor do app e autores dos loops.
    const ritmoNome = secao.dataset.ritmoNome || ritmoSlug;
    const variacaoNome = secao.dataset.variacaoNome || loopSlug;
    const autorLoop = secao.dataset.loopAutor || "";
    const creditosLoop = secao.dataset.loopCreditos || "";
    const autoresFaixas = canaisAtivos
      .filter((canal) => canal.faixaAdicionada || canal.nomeFaixa)
      .map((canal) => canal.nomeFaixa || canal.nome)
      .filter(Boolean);
    const artista = [
      autorLoop && autorLoop !== "Crédito a cadastrar" ? autorLoop : null,
      autoresFaixas.length ? "faixas adicionadas pelo usuário" : null,
      "POV Ritmos",
    ].filter(Boolean).join("; ");
    const comentario = [
      "Criado com POV Ritmos (Povaria — Memória da Cultura Popular Brasileira).",
      "Autor do app: Apoena Machado.",
      autorLoop ? `Autor do loop: ${autorLoop}.` : null,
      creditosLoop ? `Créditos do loop: ${creditosLoop}.` : null,
      autoresFaixas.length
        ? `Faixas adicionadas pelo usuário: ${autoresFaixas.join(", ")}.`
        : null,
      `Ritmo: ${ritmoNome}; variação: ${variacaoNome}; ${bpmAtual} BPM.`,
    ].filter(Boolean).join(" ");
    const id3 = gerarId3Exportacao({
      titulo: `${ritmoNome} — ${variacaoNome} (${bpmAtual} BPM)`,
      artista,
      album: "POV Ritmos — Povaria",
      compositor: autorLoop && autorLoop !== "Crédito a cadastrar"
        ? autorLoop : "Povaria",
      bpm: bpmAtual,
      comentario,
    });
    secao.dataset.exportacaoId3 = "1";
    const blob = new Blob([id3, ...pedacos], { type: "audio/mpeg" });
    const nome = nomeArquivoSeguro(
      `povaria ${secao.dataset.ritmoNome || ritmoSlug} ${secao.dataset.variacaoNome || loopSlug} ${bpmAtual}bpm`,
      "mp3",
    );
    return { blob, nome, ciclos, duracao, qualidade };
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
      const { blob, nome, ciclos, duracao, qualidade } = await gerarMp3DoLoop(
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
      // Registra em Arquivos (v0.22): nome, ritmo e variação,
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
        `Áudio salvo: ${caminho} (${ciclos} ${ciclos === 1 ? "ciclo" : "ciclos"}, ${qualidade} kbps). Também ficou em Arquivos.`,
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
    definirBloqueioGravacao(
      "audio",
      estado === "preparando" || estado === "gravando" || estado === "parando",
    );
    if (!botaoIniciarFaixa) return;
    botaoIniciarFaixa.dataset.estado = estado;
    botaoIniciarFaixa.classList.toggle("gravando", estado === "gravando");
    botaoIniciarFaixa.disabled = estado === "preparando" || estado === "parando";
    botaoIniciarFaixa.innerHTML =
      estado === "gravando"
        ? '<span class="gravador-icone gravador-parar" aria-hidden="true"></span> Parar'
        : estado === "preparando"
          ? '<span aria-hidden="true">…</span> Preparando'
          : estado === "parando"
            ? '<span aria-hidden="true">…</span> Parando em 2 tempos…'
            : '<span class="gravador-icone" aria-hidden="true"></span> Gravar';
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
    for (const fonte of gravacao.metronomoFontes || []) {
      try { fonte.stop(); } catch { /* clique já soou */ }
    }
    gravacao.metronomoFontes = [];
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

  // Primeira gravação (v0.40): antes de abrir o painel, uma tela
  // avisa para configurar a latência, com caminho para
  // Configurações > Áudio e para continuar mesmo assim. Uma vez
  // só — a marca fica no aparelho.
  const CHAVE_LATENCIA_AVISO = "povaria:latencia-aviso-visto";
  const modalLatencia = secao.querySelector("[data-latencia-modal]");
  const marcarLatenciaVisto = () => {
    try { localStorage.setItem(CHAVE_LATENCIA_AVISO, "visto"); } catch { /* sem persistência, avisa de novo */ }
  };
  const latenciaAvisoPendente = () => {
    try { return localStorage.getItem(CHAVE_LATENCIA_AVISO) !== "visto"; }
    catch { return false; }
  };
  const abrirPainelFaixa = () => {
    painel.hidden = false;
    if (estadoFaixa !== "pronto") return;
    formNome.hidden = true;
    pintarBotaoGravarFaixa("pronto");
    mostrarStatus("Toque em Gravar: conto 4 tempos do metrônomo e o loop entra junto com a gravação.");
  };
  modalLatencia?.querySelector("[data-latencia-continuar]")
    ?.addEventListener("click", () => {
      marcarLatenciaVisto();
      modalLatencia.hidden = true;
      abrirPainelFaixa();
    });
  modalLatencia?.querySelector("[data-latencia-configurar]")
    ?.addEventListener("click", () => {
      marcarLatenciaVisto();
      modalLatencia.hidden = true;
    });
  modalLatencia?.querySelector("[data-latencia-fechar]")
    ?.addEventListener("click", () => {
      marcarLatenciaVisto();
      modalLatencia.hidden = true;
    });

  botaoAdicionar?.addEventListener("click", () => {
    if (modalLatencia && latenciaAvisoPendente()) {
      modalLatencia.hidden = false;
      return;
    }
    painel.hidden = false;
    // Gravando/preparando/pendente: só mostra o painel como está —
    // resetar aqui era um caminho para o estado dessincronizar.
    if (estadoFaixa !== "pronto") return;
    formNome.hidden = true;
    pintarBotaoGravarFaixa("pronto");
    mostrarStatus("Toque em Gravar: conto 4 tempos do metrônomo e o loop entra junto com a gravação.");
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
    // Sem play antes da contagem (v0.47, pedido dele): se o loop
    // estava tocando, para agora; ele volta exatamente no instante
    // em que a gravação começa, depois de 4 tempos de metrônomo
    // (v0.52 — antes era 1 ciclo inteiro de contagem).
    if (motor.tocando) pararLoop();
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

    // Só carrega os stems (sem tocar): o play fica agendado para o
    // fim da contagem de 4 tempos com metrônomo (v0.52). E já deixa
    // os canais prontos na ponte nativa (v0.49): enviar PCM durante
    // a contagem comia o ciclo e o loop entrava atrasado.
    await motor.carregar();
    motor.prepararNativo();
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
    // Valores provisórios: o início de verdade é marcado depois
    // da preparação da captura, no fim da contagem de 4 tempos.
    let inicioCiclo = ctx.currentTime + 4 * (60 / bpmAtual);
    let inicioCaptura = inicioCiclo - latencia;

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
      bpmGravacao: bpmAtual,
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

    // Contagem de 4 tempos do metrônomo (v0.52, pedido dele —
    // não conta ciclos): 4 cliques no tempo do BPM atual
    // (60/BPM), e no tempo seguinte o loop e a gravação começam
    // juntos, no início do ciclo. A captura já está rodando
    // (pré-rolo aparado na montagem); sem fone, o microfone pode
    // ouvir os cliques da contagem e o loop — por isso o aviso
    // de fone no painel.
    const duracaoTempo = 60 / limitarBpm(bpmAtual, bpmOriginal);
    const duracaoContagem = 4 * duracaoTempo;
    const inicioContagem = ctx.currentTime + 0.12;
    inicioCiclo = inicioContagem + duracaoContagem;
    inicioCaptura = inicioCiclo - latencia;
    gravacao.inicioCiclo = inicioCiclo;
    gravacao.inicioCaptura = inicioCaptura;
    gravacao.inicioContagem = inicioContagem;
    gravacao.duracaoTempo = duracaoTempo;
    gravacao.metronomoFontes = [];
    {
      const cliques = [];
      for (let tempo = 0; tempo < 4; tempo++) {
        const quando = inicioContagem + tempo * duracaoTempo;
        const fonteClique = tocarClickMetronomo(ctx, quando, tempo === 0);
        gravacao.metronomoFontes.push(fonteClique);
        cliques.push(quando);
      }
      secao.dataset.metronomoCliques = cliques.map((t) => t.toFixed(3)).join(",");
      secao.dataset.gravacaoInicioCiclo = inicioCiclo.toFixed(3);
      secao.dataset.gravacaoContagemTempos = "4";
      secao.dataset.gravacaoDuracaoTempo = duracaoTempo.toFixed(6);
    }
    const tocou = await motor.tocar(inicioCiclo);
    pintarBotao();
    if (cancelado()) {
      pararCaptura();
      gravacao = null;
      pararLoop();
      return;
    }
    if (!tocou) {
      falharFaixa(
        `Não consegui tocar o loop para gravar junto (áudio do aparelho: ${ctx.state}). Toque em Gravar para tentar de novo.`,
      );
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
        const tempoRestante = Math.min(4, Math.max(1, Math.ceil(
          falta / (captura.duracaoTempo || falta || 1),
        )));
        if (contagemFaixa) {
          contagemFaixa.hidden = false;
          contagemFaixa.textContent = `${tempoRestante}…`;
        }
        mostrarStatus(
          `Prepare-se: metrônomo contando 4 tempos — o loop entra junto com a gravação. (${caminho})`,
        );
        // Luzes do marcador acompanham os cliques da contagem.
        const tempoContagem = Math.min(3, Math.max(0, Math.floor(
          (agora - (captura.inicioContagem || agora)) /
            (captura.duracaoTempo || 1),
        )));
        luzesCiclo.forEach((luz, i) => luz.classList.toggle("acesa", i === tempoContagem));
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
      mostrarStatus(`● Gravando (${caminho}) — ciclo ${ciclos}. Toque junto com o loop; ao parar, conto 2 tempos e encerro.`);
    };
    atualizar();
    captura.timer = setInterval(atualizar, 200);
  }

  // Parar (v0.52, pedido dele): conta 2 tempos do metrônomo
  // (2 × 60/BPM da gravação) a partir do toque e encerra — não
  // espera mais o fim do ciclo. Como a faixa fica: recortada e
  // alinhada em ciclos inteiros arredondando PARA CIMA — tudo o
  // que foi tocado até o fim dos 2 tempos fica preservado e o
  // resto do último ciclo entra em silêncio, para a faixa fechar
  // no ciclo e repetir alinhada. Na contagem inicial, parar
  // continua cancelando (nada gravado ainda) e o Cancelar segue
  // livre em qualquer estado. Toque a mais durante os 2 tempos
  // é ignorado pelo estado "parando" (bloqueio mantido).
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
    const duracaoTempo = captura.duracaoTempo || 60 / limitarBpm(bpmAtual, bpmOriginal);
    const fimParada = agora + 2 * duracaoTempo;
    captura.fimParada = fimParada;
    secao.dataset.gravacaoParadaTempos = "2";
    secao.dataset.gravacaoFimParada = fimParada.toFixed(3);
    pintarBotaoGravarFaixa("parando");
    mostrarStatus("Parando em 2 tempos… pode fechar o toque.");
    captura.timerParada = setTimeout(() => {
      if (gravacao !== captura || estadoFaixa !== "parando") return;
      finalizarParadaFaixa(fimParada);
    }, Math.max(0, (fimParada - agora) * 1000));
  }

  async function finalizarParadaFaixa(fim) {
    const ctx = motor.ctx;
    const captura = gravacao;
    if (!captura?.pedacos) return;
    const { pedacos, inicioCaptura, inicioCiclo, taxa, ciclo, canais } = captura;
    if (fim < inicioCiclo) {
      // Ainda na contagem de 4 tempos: Parar cancela, sem tela de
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

    // Apara para ciclos inteiros ao sample, na duração REAL da
    // gravação (ciclos*ciclo/taxa): a faixa fica guardada na forma
    // natural, como foi tocada, com a taxa da gravação registrada
    // (v0.53). A conversão para o tempo do ciclo acontece uma
    // única vez na reprodução/exportação, sem mudar o tom
    // (bufferAlinhadoDaFaixa). Antes, aqui entrava uma
    // reamostragem linear para a duração do ciclo no BPM
    // original: gravando rápido, o buffer salvo ficava mais longo
    // e mais grave para sempre; tocando depois com o tom mantido,
    // esse tom errado era preservado — era a distorção ao gravar
    // com o BPM alterado (e, gravando devagar, a reamostragem sem
    // filtro anti-alias ainda aliasava). Sem deslocamento
    // automático por detecção de ataque: um começo intencional
    // (anacruse, entrada adiantada) não pode ser "corrigido" pela
    // máquina — o ajuste fino manual em ms, no detalhe da faixa,
    // cobre o resíduo do aparelho. Ciclos inteiros arredondando
    // para cima (v0.52): o fim é 2 tempos após o Parar, nem sempre
    // na fronteira do ciclo; a cauda tocada fica e o resto do
    // ciclo é silêncio (o aparado já nasce zerado).
    const duracaoGravada = Math.max(0, (fim - inicioCiclo) * taxa);
    const ciclos = Math.max(1, Math.ceil(duracaoGravada / ciclo - 1e-6));
    const alvoAmostras = Math.round(((ciclos * ciclo) / taxa) * taxaAmostragem);
    const amostrasPorCanal = brutoPorCanal.map((brutoCanal) => {
      const aparado = new Float32Array(alvoAmostras);
      aparado.set(brutoCanal.subarray(0, Math.min(alvoAmostras, brutoCanal.length)));
      return aparado;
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
        // Forma natural (v0.53): o PCM acima tem a duração real da
        // gravação; taxaGravacao/bpmGravacao dizem em que
        // andamento ela foi tocada, para a conversão única sem
        // mudar o tom na reprodução/exportação. No BPM natural,
        // taxa 1 e nenhuma conversão acontece nunca.
        taxaGravacao: taxa,
        bpmGravacao: captura.bpmGravacao || Math.round(bpmOriginal * taxa),
        ajusteMs: ajusteInicial,
        // Loop da faixa nova (v0.33): desativado de fábrica; só
        // nasce marcado com "Loop ativo para novas faixas" ligado
        // nas Configurações > Áudio.
        loop: loopAtivoNovasFaixas(),
      },
    };
    mostrarStatus(
      `Gravação pronta: ${ciclos} ${ciclos === 1 ? "ciclo" : "ciclos"} no tempo do loop, e o loop parou.` +
        (Math.abs(taxa - 1) > 1e-6
          ? ` Gravada em ${captura.bpmGravacao || Math.round(bpmOriginal * taxa)} BPM ` +
            `(natural ${bpmOriginal}): guardada como você tocou e convertida ` +
            `uma única vez, sem mudar o tom, ao tocar/exportar.`
          : "") +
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
    definirBloqueioGravacao(
      "video",
      estado === "preparando" || estado === "gravando" || estado === "parando",
    );
    if (!botaoVideoParar) return;
    botaoVideoParar.dataset.estado = estado;
    botaoVideoParar.classList.toggle("gravando", estado === "gravando");
    botaoVideoParar.disabled = estado === "preparando" || estado === "parando";
    botaoVideoParar.innerHTML =
      estado === "gravando"
        ? '<span class="gravador-icone gravador-parar" aria-hidden="true"></span> Parar'
        : estado === "preparando"
          ? '<span aria-hidden="true">…</span> Preparando'
          : estado === "parando"
            ? '<span aria-hidden="true">…</span> Parando no fim do ciclo…'
            : '<span class="gravador-icone" aria-hidden="true"></span> Gravar';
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
  // Arquivos), dentro do painel Ações.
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
    gravacaoVideo.antiClipMic?.desconectar();
    gravacaoVideo.antiClipMic = null;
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

    // Imagem final em canvas (v0.50): cada quadro do vídeo é
    // desenhado e a marca d'água "Criado com" + logo entra no
    // rodapé à direita do arquivo salvo. Sem canvas/captureStream,
    // cai para a trilha original e marca que não aplicou.
    const resolucao = RESOLUCOES_VIDEO[resolucaoVideo()];
    const largura = video.videoWidth || resolucao.largura;
    const altura = video.videoHeight || resolucao.altura;
    const logo = await carregarLogoMarcaDagua();
    if (controle?.cancelado) throw erroCancelado();
    let canvas = null;
    let ctx2d = null;
    let trilhaImagem = null;
    let desenhandoMarca = false;
    let quadroMarca = null;
    try {
      canvas = document.createElement("canvas");
      canvas.width = largura;
      canvas.height = altura;
      ctx2d = canvas.getContext("2d");
      if (ctx2d && canvas.captureStream) {
        trilhaImagem = canvas.captureStream(30).getVideoTracks()[0] || null;
      }
    } catch {
      canvas = null;
      ctx2d = null;
      trilhaImagem = null;
    }
    const marcaAplicada = Boolean(canvas && ctx2d && trilhaImagem);
    const desenharQuadro = () => {
      if (!desenhandoMarca || !ctx2d) return;
      try {
        ctx2d.drawImage(video, 0, 0, largura, altura);
        desenharMarcaDaguaVideo(ctx2d, largura, altura, logo);
      } catch { /* quadro ainda sem imagem */ }
      quadroMarca = requestAnimationFrame(desenharQuadro);
    };
    if (marcaAplicada) {
      // Primeiro quadro já com a marca, antes de o recorder abrir.
      try {
        ctx2d.drawImage(video, 0, 0, largura, altura);
        desenharMarcaDaguaVideo(ctx2d, largura, altura, logo);
      } catch { /* o loop de quadros cobre */ }
      desenhandoMarca = true;
      quadroMarca = requestAnimationFrame(desenharQuadro);
    }
    pendente.marcaDaguaAplicada = marcaAplicada;
    secao.dataset.marcaDaguaVideo = marcaAplicada ? "criado-com-logo" : "indisponivel";
    secao.dataset.marcaDaguaTransparencia = marcaAplicada ? "0.5" : "";

    // Áudio final com anti-clip comum (v0.50): microfone do vídeo
    // e loop entram com headroom no mesmo limitador/teto de 0,89,
    // então a soma não clipa no arquivo salvo.
    const destino = ctx.createMediaStreamDestination();
    const antiClipFinal = criarCadeiaAntiClipVideo(ctx, 1);
    antiClipFinal.saida.connect(destino);
    const fonteMic = ctx.createMediaElementSource(video);
    const ganhoMicFinal = ctx.createGain();
    ganhoMicFinal.gain.value = 0.85;
    fonteMic.connect(ganhoMicFinal);
    ganhoMicFinal.connect(antiClipFinal.entrada);
    let fonteLoop = null;
    if (pendente.bufferLoop) {
      fonteLoop = ctx.createBufferSource();
      fonteLoop.buffer = pendente.bufferLoop;
      const ganhoLoopFinal = ctx.createGain();
      ganhoLoopFinal.gain.value = 0.85;
      fonteLoop.connect(ganhoLoopFinal);
      ganhoLoopFinal.connect(antiClipFinal.entrada);
    }
    const trilhas = [
      ...(trilhaImagem ? [trilhaImagem] : video.captureStream().getVideoTracks()),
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
      if (fonteLoop) {
        const ajuste = (pendente.ajusteMs || 0) / 1000;
        if (ajuste >= 0) fonteLoop.start(ctx.currentTime + ajuste, 0);
        else fonteLoop.start(ctx.currentTime, -ajuste);
      }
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
      try { fonteLoop?.stop(); } catch { /* já terminou */ }
      video.pause?.();
      if (recorder.state !== "inactive") recorder.stop();
      const blob = await blobFinal;
      // Cancelou: o arquivo parcial é descartado, nada é salvo.
      if (controle?.cancelado) throw erroCancelado();
      return blob;
    } finally {
      desenhandoMarca = false;
      if (quadroMarca !== null) cancelAnimationFrame(quadroMarca);
      try { trilhaImagem?.stop(); } catch { /* já parada */ }
      antiClipFinal.desconectar();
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
      // O blob final nasce no salvar, sempre pela mixagem final:
      // é nela que entram a marca d'água e o anti-clip (v0.50),
      // mesmo quando não há loop separado para mixar.
      blobFinal: null,
      loopSeparado: Boolean(gravacaoVideo.recorderLoop),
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
        : `Vídeo gravado (${formatarDuracao(duracao)}) e o loop parou. Dê um nome para salvar em Arquivos.`,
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
    let antiClipMic = null;
    try {
      if (remixSuportado()) {
        // Vídeo + microfone com anti-clip (v0.50, relato dele:
        // clipava). O volume de entrada continua valendo, mas com
        // headroom de 0,70× e limitador/teto de 0,89 depois dele —
        // o ataque do tambor não estoura a amostra do arquivo.
        let streamGravacao = stream;
        try {
          const destinoMic = ctx.createMediaStreamDestination();
          antiClipMic = conectarAntiClipVideo(
            ctx,
            ctx.createMediaStreamSource(stream),
            destinoMic,
            HEADROOM_MIC_VIDEO * Math.min(3, volumeEntradaVideo() / 100),
          );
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
        // (loop + microfone), com o microfone entrando no mesmo
        // barramento anti-clip do loop (a soma respeita o teto).
        const fonteMic = stream ? ctx.createMediaStreamSource(stream) : null;
        antiClipMic = conectarAntiClipVideo(
          ctx,
          fonteMic,
          motor.antiClipGravacao?.entrada || destino,
          HEADROOM_MIC_VIDEO * Math.min(3, volumeEntradaVideo() / 100),
        );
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
      antiClipMic,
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
      let blob = null;
      let avisoSemLoop = false;
      try {
        // Mixagem final sempre (v0.50): marca d'água "Criado com"
        // + logo no arquivo e anti-clip na soma microfone + loop.
        try {
          blob = await remixarVideo(pendente, controle);
        } catch (erroRemix) {
          if (erroRemix?.name === "SalvamentoCancelado" || pendente.bufferLoop) {
            throw erroRemix;
          }
          // Sem loop separado para perder, a reserva honesta é o
          // arquivo da gravação (sem a marca) em vez de perder tudo.
          blob = pendente.blobVideo;
          pendente.marcaDaguaAplicada = false;
        }
        avisoSemLoop = Boolean(pendente.loopSeparado && !pendente.bufferLoop);
        if (controle.cancelado) {
          const erro = new Error("salvamento cancelado");
          erro.name = "SalvamentoCancelado";
          throw erro;
        }
        aviso.atualizar(0.98, "Guardando em Arquivos…");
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
          ? `Vídeo “${nome}” salvo em Arquivos (sem o áudio do loop, que não decodificou).`
          : `Vídeo “${nome}” salvo em Arquivos.`,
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
    liberarBloqueioGravacao();
    document.removeEventListener("click", impedirNavegacaoGravando, true);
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
