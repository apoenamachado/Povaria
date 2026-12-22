// Configuração do cliente Povaria.
//
// URL base da API: por padrão, mesma origem (""), ou seja, o pacote é
// buscado em /api/pacote/... no mesmo servidor que serve este frontend.
// Para apontar para outro servidor (ex.: backend Django em outra porta
// durante o desenvolvimento), defina antes do módulo principal carregar:
//
//   <script>window.POVARIA_API_BASE = "http://localhost:8000";<\/script>
//
// ou grave a preferência no navegador:
//   localStorage.setItem("povaria:apiBase", "http://localhost:8000")
//
// (Se a API estiver em outra origem, o backend precisa liberar CORS.)

function baseConfigurada() {
  if (typeof window !== "undefined" && typeof window.POVARIA_API_BASE === "string") {
    return window.POVARIA_API_BASE;
  }
  try {
    if (typeof localStorage !== "undefined") {
      return localStorage.getItem("povaria:apiBase") || "";
    }
  } catch {
    // localStorage indisponível (modo privado etc.): usa mesma origem.
  }
  return "";
}

export const API_BASE_URL = baseConfigurada().replace(/\/+$/, "");

// Nome do cache de mídias (áudios e imagens baixados). O service worker usa
// o mesmo nome — se mudar aqui, mude em service-worker.js também.
// Este cache NÃO é apagado em atualização do app shell: é ele que evita
// baixar áudio e imagem de novo.
export const CACHE_MIDIA = "povaria-midia-v1";

// Endpoints do pacote consolidado (contrato com o backend). A base
// é relida a cada chamada: Limpar Cache (v0.30) apaga a preferência
// povaria:apiBase e o app volta à mesma origem sem reiniciar.
export function urlPacote(recurso) {
  const base = baseConfigurada().replace(/\/+$/, "");
  return `${base}/api/pacote/${recurso.replace(/^\/+/, "")}`;
}

export const URL_VERSAO = () => urlPacote("versao/");
export const URL_CATALOGO = () => urlPacote("catalogo.json");
export const URL_MANIFESTO = () => urlPacote("manifesto.json");
export const URL_MIDIA = (caminho) => urlPacote(caminho);

// BPM limitado a 40–260 em TODOS os caminhos (v0.52): botões do
// mixer, catálogo/importação, valor salvo no aparelho e taxa do
// motor passam por aqui. Valor fora da faixa é limitado (clamp)
// para a borda mais próxima — declarado nas Configurações, na
// tela de Versões e no data-bpm-limitado da Tela de Ritmo quando
// o valor guardado precisou ser limitado. Valor inválido ou
// ausente cai no padrão informado (também limitado).
export const BPM_MINIMO = 40;
export const BPM_MAXIMO = 260;
export function limitarBpm(valor, padrao = 100) {
  const numero = Math.round(Number(valor));
  const base = Number.isFinite(numero) && numero > 0
    ? numero
    : Math.round(Number(padrao)) || 100;
  return Math.max(BPM_MINIMO, Math.min(BPM_MAXIMO, base));
}

// Ajuste fino de sincronia, separado em dois (v0.14, pedido dele):
// Configurações > "Ajuste fino de áudio" e "Ajuste fino de vídeo",
// cada um com opções de 10, 100 ou 1000 ms, padrão 10 ms.
// - Áudio: passo dos botões adiantar/atrasar da faixa gravada.
// - Vídeo: passo dos botões da etapa "Ajuste o áudio de vídeo",
//   antes de salvar — o deslocamento do áudio do loop em relação
//   ao vídeo, aplicado na mixagem final.
export const OPCOES_AJUSTE_FINO_MS = [10, 100, 1000];
function lerPassoAjusteFino(chave) {
  try {
    const valor = Number(localStorage.getItem(chave));
    return OPCOES_AJUSTE_FINO_MS.includes(valor) ? valor : 10;
  } catch { return 10; }
}
function gravarPassoAjusteFino(chave, valor) {
  const passo = OPCOES_AJUSTE_FINO_MS.includes(Number(valor))
    ? Number(valor)
    : 10;
  try { localStorage.setItem(chave, String(passo)); } catch {}
  return passo;
}
const CHAVE_AJUSTE_FINO_AUDIO = "povaria:ajuste-fino-audio-ms";
const CHAVE_AJUSTE_FINO_VIDEO = "povaria:ajuste-fino-video-ms";
export function passoAjusteFinoAudioMs() {
  return lerPassoAjusteFino(CHAVE_AJUSTE_FINO_AUDIO);
}
export function definirPassoAjusteFinoAudioMs(valor) {
  return gravarPassoAjusteFino(CHAVE_AJUSTE_FINO_AUDIO, valor);
}
export function passoAjusteFinoVideoMs() {
  return lerPassoAjusteFino(CHAVE_AJUSTE_FINO_VIDEO);
}
export function definirPassoAjusteFinoVideoMs(valor) {
  return gravarPassoAjusteFino(CHAVE_AJUSTE_FINO_VIDEO, valor);
}

// Valor padrão de ajuste (v0.15; padrão de fábrica zerado na
// v0.32, pedido dele): campo livre em ms + check "Aplicar ajuste
// padrão", junto de cada ajuste fino.
// - Áudio: de fábrica 0 ms; com o check ligado, a faixa recém-
//   gravada já nasce com o valor do campo, aplicado na
//   reprodução; a pessoa refina com ±passo e pode salvar no áudio.
// - Vídeo: de fábrica 0 ms; com o check ligado, a etapa "Ajuste o
//   áudio de vídeo" abre já com esse deslocamento, refinável com
//   ±passo antes de salvar.
// O padrão novo vale só para instalação nova/sem preferência
// salva: valor já gravado no aparelho (ex.: −390/260 calibrados
// ou medidos pelo Detectar latência) nunca é sobrescrito.
// O check nasce LIGADO: foi para usar o padrão que ele pediu.
export const PADRAO_AJUSTE_AUDIO_MS = 0;
export const PADRAO_AJUSTE_VIDEO_MS = 0;
function lerValorPadraoAjuste(chave, padrao) {
  try {
    const bruto = localStorage.getItem(chave);
    if (bruto === null || bruto === "") return padrao;
    const valor = Math.round(Number(bruto));
    return Number.isFinite(valor)
      ? Math.max(-10000, Math.min(10000, valor))
      : padrao;
  } catch { return padrao; }
}
function gravarValorPadraoAjuste(chave, valor, padrao) {
  const numero = Math.round(Number(valor));
  const gravado = Number.isFinite(numero)
    ? Math.max(-10000, Math.min(10000, numero))
    : padrao;
  try { localStorage.setItem(chave, String(gravado)); } catch {}
  return gravado;
}
function lerAplicarPadraoAjuste(chave) {
  try { return localStorage.getItem(chave) !== "0"; } catch { return true; }
}
function gravarAplicarPadraoAjuste(chave, aplicar) {
  try { localStorage.setItem(chave, aplicar ? "1" : "0"); } catch {}
  return Boolean(aplicar);
}
const CHAVE_PADRAO_AJUSTE_AUDIO = "povaria:ajuste-padrao-audio-ms";
const CHAVE_APLICAR_PADRAO_AUDIO = "povaria:ajuste-padrao-audio-aplicar";
const CHAVE_PADRAO_AJUSTE_VIDEO = "povaria:ajuste-padrao-video-ms";
const CHAVE_APLICAR_PADRAO_VIDEO = "povaria:ajuste-padrao-video-aplicar";
export function valorPadraoAjusteAudioMs() {
  return lerValorPadraoAjuste(CHAVE_PADRAO_AJUSTE_AUDIO, PADRAO_AJUSTE_AUDIO_MS);
}
export function definirValorPadraoAjusteAudioMs(valor) {
  return gravarValorPadraoAjuste(CHAVE_PADRAO_AJUSTE_AUDIO, valor, PADRAO_AJUSTE_AUDIO_MS);
}
export function aplicarPadraoAjusteAudio() {
  return lerAplicarPadraoAjuste(CHAVE_APLICAR_PADRAO_AUDIO);
}
export function definirAplicarPadraoAjusteAudio(aplicar) {
  return gravarAplicarPadraoAjuste(CHAVE_APLICAR_PADRAO_AUDIO, aplicar);
}
export function ajusteInicialAudioMs() {
  return aplicarPadraoAjusteAudio() ? valorPadraoAjusteAudioMs() : 0;
}
export function valorPadraoAjusteVideoMs() {
  return lerValorPadraoAjuste(CHAVE_PADRAO_AJUSTE_VIDEO, PADRAO_AJUSTE_VIDEO_MS);
}
export function definirValorPadraoAjusteVideoMs(valor) {
  return gravarValorPadraoAjuste(CHAVE_PADRAO_AJUSTE_VIDEO, valor, PADRAO_AJUSTE_VIDEO_MS);
}
export function aplicarPadraoAjusteVideo() {
  return lerAplicarPadraoAjuste(CHAVE_APLICAR_PADRAO_VIDEO);
}
export function definirAplicarPadraoAjusteVideo(aplicar) {
  return gravarAplicarPadraoAjuste(CHAVE_APLICAR_PADRAO_VIDEO, aplicar);
}
export function ajusteInicialVideoMs() {
  return aplicarPadraoAjusteVideo() ? valorPadraoAjusteVideoMs() : 0;
}

// Microfone padrão (v0.16, pedido dele): em Configurações, a
// escolha vale para gravar faixa e vídeo.
// - "conectado": usa
//   o microfone que estiver conectado (fone, Bluetooth, USB);
//   sem externo, cai para o padrão do aparelho.
// - "nativo" (padrão de fábrica desde a v0.25, pedido dele): usa
//   sempre o microfone interno do aparelho, mesmo
//   com fone conectado.
// - "especifico": um microfone detectado, escolhido pelo nome.
// A resolução para um deviceId concreto mora em
// shared/microfone.js (enumerateDevices); aqui só persiste.
const CHAVE_MICROFONE_MODO = "povaria:microfone-modo";
const CHAVE_MICROFONE_DEVICE = "povaria:microfone-device-id";
export function modoMicrofonePadrao() {
  try {
    const modo = localStorage.getItem(CHAVE_MICROFONE_MODO);
    if (modo === "nativo" || modo === "conectado") return { tipo: modo, deviceId: "" };
    if (modo === "especifico") {
      const deviceId = localStorage.getItem(CHAVE_MICROFONE_DEVICE) || "";
      if (deviceId) return { tipo: "especifico", deviceId };
    }
  } catch { /* sem persistência: padrão nativo */ }
  // Sem preferência salva, o padrão é o microfone do aparelho
  // (v0.25); escolha já feita por ele continua valendo.
  return { tipo: "nativo", deviceId: "" };
}
export function definirMicrofonePadrao(tipo, deviceId = "") {
  const modo = ["nativo", "conectado", "especifico"].includes(tipo)
    ? tipo
    : "conectado";
  try {
    localStorage.setItem(CHAVE_MICROFONE_MODO, modo);
    if (modo === "especifico" && deviceId) {
      localStorage.setItem(CHAVE_MICROFONE_DEVICE, String(deviceId));
    } else {
      localStorage.removeItem(CHAVE_MICROFONE_DEVICE);
    }
  } catch { /* vale só nesta abertura */ }
  return modoMicrofonePadrao();
}

// Volume de entrada (v0.21, reforçado na v0.22): ganho do
// microfone, separado para a faixa de áudio e para o vídeo, em %
// (0–300, padrão 100). O microfone nativo do aparelho grava limpo
// mas baixo, então a faixa de ganho dobrou; aplicado sem clipar:
// acima de 100% o ganho é limitado pelo pico.
function lerVolumeEntrada(chave) {
  try {
    const bruto = localStorage.getItem(chave);
    if (bruto === null || bruto === "") return 100;
    const valor = Math.round(Number(bruto));
    return Number.isFinite(valor) ? Math.max(0, Math.min(300, valor)) : 100;
  } catch { return 100; }
}
function gravarVolumeEntrada(chave, valor) {
  const numero = Math.round(Number(valor));
  const gravado = Number.isFinite(numero)
    ? Math.max(0, Math.min(300, numero)) : 100;
  try { localStorage.setItem(chave, String(gravado)); } catch {}
  return gravado;
}
const CHAVE_VOLUME_AUDIO = "povaria:volume-entrada-audio";
const CHAVE_VOLUME_VIDEO = "povaria:volume-entrada-video";
export function volumeEntradaAudio() { return lerVolumeEntrada(CHAVE_VOLUME_AUDIO); }
export function definirVolumeEntradaAudio(v) { return gravarVolumeEntrada(CHAVE_VOLUME_AUDIO, v); }
export function volumeEntradaVideo() { return lerVolumeEntrada(CHAVE_VOLUME_VIDEO); }
export function definirVolumeEntradaVideo(v) { return gravarVolumeEntrada(CHAVE_VOLUME_VIDEO, v); }

// Câmera do vídeo (v0.21): frontal (padrão) ou traseira.
const CHAVE_CAMERA = "povaria:camera-video";
export function cameraVideo() {
  try { return localStorage.getItem(CHAVE_CAMERA) === "traseira" ? "traseira" : "frontal"; }
  catch { return "frontal"; }
}
export function definirCameraVideo(valor) {
  const camera = valor === "traseira" ? "traseira" : "frontal";
  try { localStorage.setItem(CHAVE_CAMERA, camera); } catch {}
  return camera;
}

// Qualidade do vídeo (v0.27, pedido dele): resolução, espelhado
// e formato de compartilhamento, em Configurações > Vídeo.
// - Resolução: 480p/720p/1080p (padrão 720p, como já gravava);
//   vale como "ideal" no pedido à câmera e escala a taxa de bits.
// - Espelhado: espelha a câmera frontal na prévia e na gravação
//   (padrão ligado, como a pessoa se vê no espelho); na traseira
//   não espelha, para não inverter texto da cena.
// - Formato de compartilhamento: MP4 (padrão, abre em qualquer
//   lugar) ou WebM; é o formato em que o vídeo novo é gravado e
//   compartilhado/exportado. Se o aparelho não gravar no formato
//   escolhido, cai para o outro e a tela avisa — nunca finge.
//   Vídeo já salvo mantém o formato dele.
export const RESOLUCOES_VIDEO = {
  "480p": { largura: 854, altura: 480, bitsPorSegundo: 2_500_000 },
  "720p": { largura: 1280, altura: 720, bitsPorSegundo: 8_000_000 },
  "1080p": { largura: 1920, altura: 1080, bitsPorSegundo: 14_000_000 },
};
const CHAVE_RESOLUCAO_VIDEO = "povaria:video-resolucao";
export function resolucaoVideo() {
  try {
    const salva = localStorage.getItem(CHAVE_RESOLUCAO_VIDEO);
    if (RESOLUCOES_VIDEO[salva]) return salva;
  } catch { /* padrão abaixo */ }
  return "720p";
}
export function definirResolucaoVideo(valor) {
  const resolucao = RESOLUCOES_VIDEO[valor] ? valor : "720p";
  try { localStorage.setItem(CHAVE_RESOLUCAO_VIDEO, resolucao); } catch {}
  return resolucao;
}
const CHAVE_ESPELHAR_VIDEO = "povaria:video-espelhado";
export function espelharVideo() {
  try { return localStorage.getItem(CHAVE_ESPELHAR_VIDEO) !== "0"; }
  catch { return true; }
}
export function definirEspelharVideo(espelhar) {
  try {
    localStorage.setItem(CHAVE_ESPELHAR_VIDEO, espelhar ? "1" : "0");
  } catch {}
  return Boolean(espelhar);
}
const CHAVE_FORMATO_VIDEO = "povaria:video-formato-compartilhamento";
export function formatoCompartilhamentoVideo() {
  try {
    return localStorage.getItem(CHAVE_FORMATO_VIDEO) === "webm"
      ? "webm" : "mp4";
  } catch { return "mp4"; }
}
export function definirFormatoCompartilhamentoVideo(valor) {
  const formato = valor === "webm" ? "webm" : "mp4";
  try { localStorage.setItem(CHAVE_FORMATO_VIDEO, formato); } catch {}
  return formato;
}

// Ciclos máximos de loop ao exportar (v0.22, pedido dele):
// Configurações > Áudio, padrão 30. A escolha de ciclos na Tela
// de Ritmo respeita esse teto.
// Loop ativo para novas faixas (v0.33, pedido dele):
// Configurações > Áudio. Desligado de fábrica: a faixa nova nasce
// com o seletor Loop desmarcado (toca uma vez); ligado, nasce
// repetindo. Não muda faixas já existentes.
const CHAVE_LOOP_NOVAS_FAIXAS = "povaria:loop-ativo-novas-faixas";
export function loopAtivoNovasFaixas() {
  try { return localStorage.getItem(CHAVE_LOOP_NOVAS_FAIXAS) === "1"; }
  catch { return false; }
}
export function definirLoopAtivoNovasFaixas(ativo) {
  try {
    localStorage.setItem(CHAVE_LOOP_NOVAS_FAIXAS, ativo ? "1" : "0");
  } catch {}
  return Boolean(ativo);
}

// Exibir Ajuste Fino (v0.35, pedido dele): Configurações > Áudio.
// Desligado de fábrica: o bloco de ajuste fino fica oculto no
// detalhe da faixa adicionada (o botão Ajustar Áudio continua
// visível); ligado, o bloco aparece como antes. Limpar Cache
// apaga a preferência junto com as outras (chave povaria:*).
const CHAVE_EXIBIR_AJUSTE_FINO = "povaria:exibir-ajuste-fino";
export function exibirAjusteFino() {
  try { return localStorage.getItem(CHAVE_EXIBIR_AJUSTE_FINO) === "1"; }
  catch { return false; }
}
export function definirExibirAjusteFino(ativo) {
  try {
    localStorage.setItem(CHAVE_EXIBIR_AJUSTE_FINO, ativo ? "1" : "0");
  } catch {}
  return Boolean(ativo);
}

// Manter tom ao alterar BPM (v0.48, alternativa nativa pedida
// por ele depois que o WSOLA da v0.47 desalinhou o loop):
// Configurações > Áudio. Ligado de fábrica nesta versão de teste,
// para ele ouvir a diferença: quem toca é a ponte nativa do APK
// (AudioTrack com PlaybackParams speed/pitch separados, stems
// mixados numa posição global única) e o tom não sobe nem desce
// com o BPM. Desligado, ou sem a ponte, volta o comportamento
// anterior alinhado (playbackRate: BPM e tom mudam juntos).
const CHAVE_MANTER_TOM_BPM = "povaria:manter-tom-bpm";
export function manterTomAoAlterarBpm() {
  try { return localStorage.getItem(CHAVE_MANTER_TOM_BPM) !== "0"; }
  catch { return true; }
}
export function definirManterTomAoAlterarBpm(ativo) {
  try {
    localStorage.setItem(CHAVE_MANTER_TOM_BPM, ativo ? "1" : "0");
  } catch {}
  return Boolean(ativo);
}

const CHAVE_CICLOS_MAXIMOS_EXPORTAR = "povaria:ciclos-maximos-exportar";
export function ciclosMaximosExportar() {
  try {
    const bruto = localStorage.getItem(CHAVE_CICLOS_MAXIMOS_EXPORTAR);
    if (bruto === null || bruto === "") return 30;
    const valor = Math.round(Number(bruto));
    return Number.isFinite(valor) ? Math.max(1, Math.min(30, valor)) : 30;
  } catch { return 30; }
}
export function definirCiclosMaximosExportar(valor) {
  const numero = Math.round(Number(valor));
  const gravado = Number.isFinite(numero)
    ? Math.max(1, Math.min(30, numero)) : 30;
  try { localStorage.setItem(CHAVE_CICLOS_MAXIMOS_EXPORTAR, String(gravado)); } catch {}
  return gravado;
}

// Metrônomo (v0.51, pedido dele): as 4 bolinhas do mixer viraram
// metrônomo de verdade, com click no tempo do BPM. Ativo de
// fábrica; volume 0–100 (padrão 70). O áudio do click é uma lista
// de sons padrão gerados pelo app — o WebView/Android não expõe
// os sons de sistema para o app escolher, então a lista é de
// clicks gerados (declarado nas Configurações, sem inventar).
export const SONS_METRONOMO = [
  { id: "click", nome: "Click padrão" },
  { id: "madeira", nome: "Madeira" },
  { id: "sino", nome: "Sino" },
  { id: "beep", nome: "Beep" },
  { id: "tambor", nome: "Tambor" },
];
const CHAVE_METRONOMO_ATIVO = "povaria:metronomo-ativo";
const CHAVE_METRONOMO_VOLUME = "povaria:metronomo-volume";
const CHAVE_METRONOMO_SOM = "povaria:metronomo-som";
export function metronomoAtivo() {
  try { return localStorage.getItem(CHAVE_METRONOMO_ATIVO) !== "0"; }
  catch { return true; }
}
export function definirMetronomoAtivo(ativo) {
  try { localStorage.setItem(CHAVE_METRONOMO_ATIVO, ativo ? "1" : "0"); } catch {}
  return Boolean(ativo);
}
export function volumeMetronomo() {
  try {
    const bruto = localStorage.getItem(CHAVE_METRONOMO_VOLUME);
    if (bruto === null || bruto === "") return 70;
    const valor = Math.round(Number(bruto));
    return Number.isFinite(valor) ? Math.max(0, Math.min(100, valor)) : 70;
  } catch { return 70; }
}
export function definirVolumeMetronomo(valor) {
  const numero = Math.round(Number(valor));
  const gravado = Number.isFinite(numero)
    ? Math.max(0, Math.min(100, numero)) : 70;
  try { localStorage.setItem(CHAVE_METRONOMO_VOLUME, String(gravado)); } catch {}
  return gravado;
}
export function somMetronomo() {
  try {
    const salvo = localStorage.getItem(CHAVE_METRONOMO_SOM);
    if (SONS_METRONOMO.some((s) => s.id === salvo)) return salvo;
  } catch { /* padrão abaixo */ }
  return "click";
}
export function definirSomMetronomo(valor) {
  const som = SONS_METRONOMO.some((s) => s.id === valor) ? valor : "click";
  try { localStorage.setItem(CHAVE_METRONOMO_SOM, som); } catch {}
  return som;
}

// Exportar áudio (v0.51, pedido dele): Configurações > Áudio >
// Exportar áudio. Qualidade do MP3 64/128/192 kbps (padrão 128,
// como já exportava); fade in no início e fade out no fim, cada
// um ativo/inativo com duração em segundos (ativos de fábrica,
// 0,5 s cada, para o arquivo não começar nem cortar seco).
export const QUALIDADES_EXPORTAR_AUDIO = [64, 128, 192];
const CHAVE_QUALIDADE_EXPORTAR = "povaria:exportar-audio-qualidade";
export function qualidadeExportarAudio() {
  try {
    const valor = Number(localStorage.getItem(CHAVE_QUALIDADE_EXPORTAR));
    return QUALIDADES_EXPORTAR_AUDIO.includes(valor) ? valor : 128;
  } catch { return 128; }
}
export function definirQualidadeExportarAudio(valor) {
  const qualidade = QUALIDADES_EXPORTAR_AUDIO.includes(Number(valor))
    ? Number(valor) : 128;
  try { localStorage.setItem(CHAVE_QUALIDADE_EXPORTAR, String(qualidade)); } catch {}
  return qualidade;
}
function lerFade(chaveAtivo, chaveValor) {
  let ativo = true;
  let segundos = 0.5;
  try {
    ativo = localStorage.getItem(chaveAtivo) !== "0";
    const bruto = localStorage.getItem(chaveValor);
    if (bruto !== null && bruto !== "") {
      const valor = Number(bruto);
      if (Number.isFinite(valor)) {
        segundos = Math.max(0, Math.min(10, Math.round(valor * 10) / 10));
      }
    }
  } catch { /* padrões acima */ }
  return { ativo, segundos };
}
function gravarFade(chaveAtivo, chaveValor, ativo, segundos) {
  const numero = Number(segundos);
  const gravado = Number.isFinite(numero)
    ? Math.max(0, Math.min(10, Math.round(numero * 10) / 10)) : 0.5;
  try {
    localStorage.setItem(chaveAtivo, ativo ? "1" : "0");
    localStorage.setItem(chaveValor, String(gravado));
  } catch {}
  return { ativo: Boolean(ativo), segundos: gravado };
}
const CHAVE_FADE_IN_ATIVO = "povaria:exportar-fade-in-ativo";
const CHAVE_FADE_IN_VALOR = "povaria:exportar-fade-in-segundos";
const CHAVE_FADE_OUT_ATIVO = "povaria:exportar-fade-out-ativo";
const CHAVE_FADE_OUT_VALOR = "povaria:exportar-fade-out-segundos";
export function fadeInExportarAudio() {
  return lerFade(CHAVE_FADE_IN_ATIVO, CHAVE_FADE_IN_VALOR);
}
export function definirFadeInExportarAudio(ativo, segundos) {
  return gravarFade(CHAVE_FADE_IN_ATIVO, CHAVE_FADE_IN_VALOR, ativo, segundos);
}
export function fadeOutExportarAudio() {
  return lerFade(CHAVE_FADE_OUT_ATIVO, CHAVE_FADE_OUT_VALOR);
}
export function definirFadeOutExportarAudio(ativo, segundos) {
  return gravarFade(CHAVE_FADE_OUT_ATIVO, CHAVE_FADE_OUT_VALOR, ativo, segundos);
}
