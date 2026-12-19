// Detectar latência (v0.31, pedido dele): o Valor padrão de
// ajuste de áudio/vídeo é a latência entre o som tocado e o
// gravado neste aparelho — varia com hardware e qualidade, então
// em vez de calibrar na mão (0 ms de fábrica desde a v0.32), o app
// mede: toca cliques conhecidos pelo alto-falante, grava pelo
// microfone ao mesmo tempo, acha cada clique na gravação por
// correlação com o clique original e tira a mediana do atraso.
//
// Convenção de sinal (a mesma dos campos, conferida no player):
// - Áudio: ajuste NEGATIVO adianta a faixa. A janela de captura
//   da faixa já começa `latenciaReportada` antes do ciclo (a que
//   o aparelho informa: saída + entrada, teto de 350 ms — ver
//   iniciarGravacaoFaixa), então o conteúdo tocado no tempo cai
//   na faixa atrasado por (latência real + latência reportada) e
//   o ajuste que compensa é −(medida + reportada).
// - Vídeo: ajuste POSITIVO atrasa o áudio do loop na mixagem
//   para casar com a performance gravada (que chega atrasada
//   pela saída + entrada). Sem compensação prévia no caminho do
//   vídeo, o ajuste é +medida. A latência do MediaRecorder em
//   si não entra na medição (a captura aqui é PCM direto) —
//   resíduo fino continua no ajuste manual da etapa do vídeo.
//
// Caminho de captura = caminho de cada gravação: áudio usa a
// gravação nativa do APK quando disponível (reserva WebAudio,
// como a faixa); vídeo usa getUserMedia/WebAudio (como o mic do
// vídeo). Nos dois, microfone escolhido nas Configurações e
// sem processamento de voz (eco/ruído/ganho apagariam o clique).
// Com fone conectado o microfone não ouve o clique: se a
// correlação não achar os cliques, nada é gravado no campo e a
// tela pede para tirar o fone e tentar de novo.

import {
  audioComMicrofoneEscolhido,
  cancelarGravacaoNativa,
  gravacaoNativaDisponivel,
  iniciarGravacaoNativa,
  pararGravacaoNativa,
  pedirPermissaoGravacaoNativa,
} from "./microfone.js";

const LATENCIA_CLIQUES = 4;
const LATENCIA_INTERVALO_CLIQUE_S = 0.65;
const LATENCIA_PRIMEIRO_CLIQUE_S = 0.6;
// Janela de busca do clique na gravação: latência maior que
// 1,1 s não é latência de aparelho, é clique não ouvido.
const LATENCIA_JANELA_BUSCA_S = 1.1;
const LATENCIA_DURACAO_CLIQUE_S = 0.06;
// Correlação mínima para aceitar um clique como achado. Com
// fone (silêncio/ambiente), a correlação fica bem abaixo disso.
const LATENCIA_CORRELACAO_MINIMA = 0.3;
const LATENCIA_RMS_MINIMO = 0.0015;

const LATENCIA_AUDIO_SEM_PROCESSAMENTO = {
  echoCancellation: false,
  noiseSuppression: false,
  autoGainControl: false,
  sampleRate: { ideal: 48000 },
  sampleSize: { ideal: 16 },
  channelCount: { ideal: 2 },
};
const LATENCIA_AUDIO_RESERVA = {
  echoCancellation: false,
  noiseSuppression: false,
  autoGainControl: false,
};

function erroLatencia(codigo, mensagem) {
  const erro = new Error(mensagem);
  erro.codigo = codigo;
  return erro;
}

// Clique conhecido: varredura curta (chirp 800→2400 Hz, 60 ms)
// com ataque rápido e decaimento — o alto-falante do celular
// reproduz bem essa faixa e a correlação com o original tem
// pico único e afiado, mesmo com ruído de ambiente.
function gerarCliqueLatencia(sampleRate) {
  const amostras = Math.round(LATENCIA_DURACAO_CLIQUE_S * sampleRate);
  const clique = new Float32Array(amostras);
  let fase = 0;
  for (let i = 0; i < amostras; i++) {
    const t = i / sampleRate;
    const fracao = t / LATENCIA_DURACAO_CLIQUE_S;
    const frequencia = 800 * Math.pow(2400 / 800, fracao);
    fase += (2 * Math.PI * frequencia) / sampleRate;
    const ataque = Math.min(1, t / 0.003);
    const envelope = ataque * (1 - fracao);
    clique[i] = 0.85 * envelope * Math.sin(fase);
  }
  return clique;
}

async function pedirStreamLatencia() {
  const escolhido = await audioComMicrofoneEscolhido(
    LATENCIA_AUDIO_SEM_PROCESSAMENTO,
  );
  const pedidos = [
    { audio: escolhido },
    { audio: LATENCIA_AUDIO_SEM_PROCESSAMENTO },
    { audio: LATENCIA_AUDIO_RESERVA },
    { audio: true },
  ];
  let ultimoErro = null;
  for (let tentativa = 0; tentativa < 2; tentativa++) {
    for (const pedido of pedidos) {
      try {
        return await navigator.mediaDevices.getUserMedia(pedido);
      } catch (erro) {
        ultimoErro = erro;
        if (erro?.name === "NotAllowedError" || erro?.name === "SecurityError") {
          throw erro;
        }
      }
    }
    // Microfone ainda soltando de uma gravação anterior: espera
    // e tenta a cadeia de novo (mesma reserva da faixa, v0.22).
    if (!["NotReadableError", "AbortError"].includes(ultimoErro?.name)) break;
    await new Promise((resolve) => setTimeout(resolve, 450));
  }
  throw ultimoErro;
}

// Prepara a captura no caminho do campo (áudio: nativa com
// reserva WebAudio; vídeo: WebAudio). Devolve
// { caminho, latenciaReportadaS, parar(), cancelar() }, onde
// parar() entrega { mono, inicioCtx, sampleRate } — mono é o
// PCM Float32 misturado e inicioCtx o instante (ctx.currentTime)
// da primeira amostra, na mesma linha do tempo dos cliques.
async function prepararCapturaLatencia(tipo, ctx) {
  const latenciaSaida = ctx.outputLatency || ctx.baseLatency || 0;
  if (tipo === "audio" && gravacaoNativaDisponivel()) {
    const permitido = await pedirPermissaoGravacaoNativa();
    if (!permitido) {
      throw erroLatencia(
        "permissao",
        "Permissão de microfone negada. Libere o microfone para o Povaria " +
          "nas configurações do Android e tente de novo.",
      );
    }
    // Mesmo carimbo da faixa: ponto médio da chamada à ponte.
    const antes = ctx.currentTime;
    const captura = await iniciarGravacaoNativa();
    const depois = ctx.currentTime;
    if (captura && !captura.erro) {
      const inicioCtx = (antes + depois) / 2;
      const canais = captura.canais;
      const sampleRate = captura.sampleRate;
      return {
        caminho: "captura nativa",
        // Na faixa nativa a entrada não é reportada (sem trilha
        // WebAudio): só a saída entra na compensação prévia.
        latenciaReportadaS: Math.min(0.35, latenciaSaida),
        cancelar() { cancelarGravacaoNativa(); },
        parar() {
          const pcm = pararGravacaoNativa();
          if (!pcm?.length) {
            throw erroLatencia(
              "captura-vazia",
              "A captura nativa não devolveu áudio para medir. Toque em Detectar latência para tentar de novo.",
            );
          }
          const quadros = Math.floor(pcm.length / canais);
          const mono = new Float32Array(quadros);
          for (let i = 0; i < quadros; i++) {
            let soma = 0;
            for (let canal = 0; canal < canais; canal++) {
              soma += pcm[i * canais + canal] / 32768;
            }
            mono[i] = soma / canais;
          }
          return { mono, inicioCtx, sampleRate };
        },
      };
    }
    cancelarGravacaoNativa();
    // Ponte recusou: reserva WebAudio, como na faixa.
  }

  if (!navigator.mediaDevices?.getUserMedia) {
    throw erroLatencia(
      "sem-microfone",
      "Este aparelho ou navegador não liberou o microfone para o app. " +
        "Verifique a permissão de microfone do Povaria nas configurações do Android.",
    );
  }
  let stream;
  try {
    stream = await pedirStreamLatencia();
  } catch (erro) {
    throw erroLatencia(
      "sem-microfone",
      `Não consegui abrir o microfone (${erro?.name || "erro"}: ${erro?.message || "sem detalhe"}). ` +
        "Verifique a permissão do Povaria nas configurações do Android e tente de novo.",
    );
  }
  const trilha = stream.getAudioTracks?.()[0];
  const latenciaEntrada = Number(trilha?.getSettings?.().latency) || 0;
  const canais =
    Number(trilha?.getSettings?.().channelCount) === 1 ? 1 : 2;
  const pedacos = [];
  const fonte = ctx.createMediaStreamSource(stream);
  const processador = ctx.createScriptProcessor(4096, canais, canais);
  const mudo = ctx.createGain();
  mudo.gain.value = 0;
  mudo.connect(ctx.destination);
  fonte.connect(processador);
  processador.connect(mudo);
  processador.onaudioprocess = (evento) => {
    const canaisBloco = [];
    for (let canal = 0; canal < canais; canal++) {
      canaisBloco.push(
        new Float32Array(evento.inputBuffer.getChannelData(canal)),
      );
    }
    const fimBloco = evento.playbackTime || ctx.currentTime;
    pedacos.push({
      inicio: fimBloco - canaisBloco[0].length / ctx.sampleRate,
      canais: canaisBloco,
    });
  };
  const soltar = () => {
    try { processador.disconnect(); } catch { /* já solto */ }
    try { fonte.disconnect(); } catch { /* já solto */ }
    try { mudo.disconnect(); } catch { /* já solto */ }
    for (const t of stream.getTracks?.() || []) {
      try { t.stop(); } catch { /* já parada */ }
    }
  };
  return {
    caminho: "captura WebAudio",
    latenciaReportadaS:
      tipo === "audio"
        ? Math.min(0.35, latenciaSaida + latenciaEntrada)
        : 0,
    cancelar: soltar,
    parar() {
      soltar();
      if (!pedacos.length) {
        throw erroLatencia(
          "captura-vazia",
          "A captura não devolveu áudio para medir. Toque em Detectar latência para tentar de novo.",
        );
      }
      const sampleRate = ctx.sampleRate;
      const inicioCtx = Math.min(...pedacos.map((p) => p.inicio));
      const fimCtx = Math.max(
        ...pedacos.map((p) => p.inicio + p.canais[0].length / sampleRate),
      );
      const mono = new Float32Array(
        Math.max(0, Math.round((fimCtx - inicioCtx) * sampleRate)),
      );
      for (const pedaco of pedacos) {
        const deslocamento = Math.round(
          (pedaco.inicio - inicioCtx) * sampleRate,
        );
        const quadros = pedaco.canais[0].length;
        for (let i = 0; i < quadros; i++) {
          const posicao = deslocamento + i;
          if (posicao < 0 || posicao >= mono.length) continue;
          let soma = 0;
          for (const canal of pedaco.canais) soma += canal[i] || 0;
          mono[posicao] = soma / pedaco.canais.length;
        }
      }
      return { mono, inicioCtx, sampleRate };
    },
  };
}

function decimarLatencia(amostras, fator) {
  const tamanho = Math.floor(amostras.length / fator);
  const saida = new Float32Array(tamanho);
  for (let i = 0; i < tamanho; i++) {
    let soma = 0;
    for (let j = 0; j < fator; j++) soma += amostras[i * fator + j];
    saida[i] = soma / fator;
  }
  return saida;
}

// Acha cada clique na gravação por correlação normalizada com o
// clique original (decimado por 8: resolução de ~0,17 ms e custo
// baixo). Devolve as latências achadas, em ms.
function medirCliquesLatencia(mono, inicioCtx, sampleRate, instantesCliques) {
  const fator = 8;
  const taxaDecimada = sampleRate / fator;
  const sinal = decimarLatencia(mono, fator);
  const modelo = decimarLatencia(gerarCliqueLatencia(sampleRate), fator);
  let energiaModelo = 0;
  for (const valor of modelo) energiaModelo += valor * valor;
  if (!energiaModelo || sinal.length <= modelo.length) return [];
  // Somas prefixadas de quadrados: energia de qualquer trecho em O(1).
  const prefixo = new Float64Array(sinal.length + 1);
  for (let i = 0; i < sinal.length; i++) {
    prefixo[i + 1] = prefixo[i] + sinal[i] * sinal[i];
  }
  const buscaMaxima = Math.round(LATENCIA_JANELA_BUSCA_S * taxaDecimada);
  const achadas = [];
  for (const instante of instantesCliques) {
    const esperado = Math.round((instante - inicioCtx) * taxaDecimada);
    let melhorLag = -1;
    let melhorCorrelacao = 0;
    let melhorRms = 0;
    for (let lag = 0; lag <= buscaMaxima; lag++) {
      const inicio = esperado + lag;
      if (inicio < 0 || inicio + modelo.length > sinal.length) continue;
      let produto = 0;
      for (let i = 0; i < modelo.length; i++) {
        produto += sinal[inicio + i] * modelo[i];
      }
      const energiaTrecho =
        prefixo[inicio + modelo.length] - prefixo[inicio];
      if (energiaTrecho <= 0) continue;
      const correlacao =
        produto / Math.sqrt(energiaTrecho * energiaModelo);
      if (correlacao > melhorCorrelacao) {
        melhorCorrelacao = correlacao;
        melhorLag = lag;
        melhorRms = Math.sqrt(energiaTrecho / modelo.length);
      }
    }
    // Pico colado no fim da janela é clique fora do alcance (ou
    // ruído): não aceita como medição.
    if (
      melhorLag >= 0 &&
      melhorLag < buscaMaxima &&
      melhorCorrelacao >= LATENCIA_CORRELACAO_MINIMA &&
      melhorRms >= LATENCIA_RMS_MINIMO
    ) {
      achadas.push((melhorLag / taxaDecimada) * 1000);
    }
  }
  return achadas;
}

function medianaLatencia(valores) {
  const ordenados = [...valores].sort((a, b) => a - b);
  const meio = Math.floor(ordenados.length / 2);
  return ordenados.length % 2
    ? ordenados[meio]
    : (ordenados[meio - 1] + ordenados[meio]) / 2;
}

// Mede a latência do campo ("audio" ou "video") e devolve
// { latenciaMs, ajusteMs, caminho, cliquesAchados, dispersaoMs }.
// ajusteMs já vem com o sinal do campo (áudio negativo, vídeo
// positivo). controle.cancelado = true interrompe; aoAndamento
// recebe (fracao, texto) para a barra de progresso.
export async function detectarLatencia(tipo, ctx, { controle, aoAndamento } = {}) {
  if (!ctx) {
    throw erroLatencia(
      "sem-audio",
      "Áudio não disponível neste aparelho (sem AudioContext).",
    );
  }
  if (ctx.state !== "running") {
    try { await ctx.resume(); } catch { /* segue e o clique decide */ }
  }
  aoAndamento?.(0.02, "Preparando a medição de latência…");
  const captura = await prepararCapturaLatencia(tipo, ctx);
  const fontes = [];
  try {
    if (controle?.cancelado) {
      throw erroLatencia("cancelado", "Medição de latência cancelada.");
    }
    const clique = gerarCliqueLatencia(ctx.sampleRate);
    const buffer = ctx.createBuffer(1, clique.length, ctx.sampleRate);
    buffer.copyToChannel(clique, 0);
    const primeiro = ctx.currentTime + LATENCIA_PRIMEIRO_CLIQUE_S;
    const instantes = [];
    for (let i = 0; i < LATENCIA_CLIQUES; i++) {
      const instante = primeiro + i * LATENCIA_INTERVALO_CLIQUE_S;
      instantes.push(instante);
      const fonte = ctx.createBufferSource();
      fonte.buffer = buffer;
      fonte.connect(ctx.destination);
      fonte.start(instante);
      fontes.push(fonte);
    }
    const duracaoTotalS =
      LATENCIA_PRIMEIRO_CLIQUE_S +
      (LATENCIA_CLIQUES - 1) * LATENCIA_INTERVALO_CLIQUE_S +
      LATENCIA_JANELA_BUSCA_S +
      0.25;
    const comeco = Date.now();
    await new Promise((resolve, reject) => {
      const temporizador = setInterval(() => {
        if (controle?.cancelado) {
          clearInterval(temporizador);
          reject(erroLatencia("cancelado", "Medição de latência cancelada."));
          return;
        }
        const decorridoS = (Date.now() - comeco) / 1000;
        const cliqueAtual = Math.min(
          LATENCIA_CLIQUES,
          Math.max(
            1,
            Math.floor(
              (decorridoS - LATENCIA_PRIMEIRO_CLIQUE_S) /
                LATENCIA_INTERVALO_CLIQUE_S,
            ) + 1,
          ),
        );
        aoAndamento?.(
          Math.min(0.92, decorridoS / duracaoTotalS),
          decorridoS < LATENCIA_PRIMEIRO_CLIQUE_S
            ? "Medindo latência… ouça os cliques, sem fone de ouvido."
            : `Medindo latência… clique ${cliqueAtual} de ${LATENCIA_CLIQUES}.`,
        );
        if (decorridoS >= duracaoTotalS) {
          clearInterval(temporizador);
          resolve();
        }
      }, 150);
    });
    aoAndamento?.(0.96, "Analisando os cliques gravados…");
    const { mono, inicioCtx, sampleRate } = captura.parar();
    const achadas = medirCliquesLatencia(
      mono, inicioCtx, sampleRate, instantes,
    );
    if (achadas.length < 3) {
      throw erroLatencia(
        "sem-clique",
        "Não ouvi os cliques pelo microfone, então não gravei valor nenhum. " +
          "Tire o fone de ouvido, suba o volume do aparelho e tente de novo num lugar mais silencioso.",
      );
    }
    const latenciaMs = medianaLatencia(achadas);
    const dispersaoMs = Math.max(...achadas) - Math.min(...achadas);
    const ajusteMs =
      tipo === "audio"
        ? -Math.round(latenciaMs + captura.latenciaReportadaS * 1000)
        : Math.round(latenciaMs);
    aoAndamento?.(1, "Latência medida.");
    return {
      latenciaMs: Math.round(latenciaMs),
      ajusteMs,
      caminho: captura.caminho,
      cliquesAchados: achadas.length,
      dispersaoMs: Math.round(dispersaoMs),
    };
  } catch (erro) {
    for (const fonte of fontes) {
      try { fonte.stop(); } catch { /* já parou */ }
    }
    try { captura.cancelar(); } catch { /* já solta */ }
    throw erro;
  }
}
