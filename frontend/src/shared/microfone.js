// Detecção e escolha de microfone (v0.16): lista os aparelhos de
// entrada (enumerateDevices, kind audioinput), classifica cada um
// como nativo (interno do aparelho) ou conectado (fone, Bluetooth,
// USB) pelo nome, e resolve a escolha das Configurações
// (shared/config.js) para um deviceId concreto aplicado nas
// capturas de faixa e vídeo.
//
// Limite honesto do WebView: sem permissão de microfone já
// concedida, os nomes podem vir vazios e os deviceIds genéricos;
// e mesmo com permissão, o Android pode expor só um "microfone
// padrão" sem distinguir interno de externo. Nesses casos a opção
// continua existindo nas Configurações e a captura cai para o
// padrão do aparelho, sem quebrar — a prova é no aparelho dele.

import { modoMicrofonePadrao } from "./config.js";

// Apelidos que o navegador expõe além dos aparelhos físicos:
// "default" e "communications" apontam para um físico, mas não
// são um microfone escolhível por si.
const APELIDOS = new Set(["default", "communications"]);

// Cuidado: "fone" solto casaria com "microfone" — só vale
// "fone de ouvido" (e os nomes de fone sem fio).
const PADRAO_CONECTADO =
  /bluetooth|headset|headphone|fone de ouvido|earbuds?|airpods?|buds|usb|wired|com fio|extern|hands-?free|hfp|a2dp/i;
const PADRAO_NATIVO =
  /built-?in|interno|internal|microfone do aparelho|microfone do celular|phone mic|galaxy|android/i;

export function classificarMicrofone(rotulo) {
  const nome = String(rotulo || "");
  if (PADRAO_CONECTADO.test(nome)) return "conectado";
  if (PADRAO_NATIVO.test(nome)) return "nativo";
  return "desconhecido";
}

// Lista os microfones físicos detectados. Sem enumerateDevices
// (WebView antigo), devolve lista vazia — a UI explica e a
// captura segue no padrão.
export async function listarMicrofones() {
  const midia = globalThis.navigator?.mediaDevices;
  if (!midia?.enumerateDevices) return [];
  let aparelhos = [];
  try {
    aparelhos = await midia.enumerateDevices();
  } catch {
    return [];
  }
  return aparelhos
    .filter((a) => a.kind === "audioinput" && a.deviceId && !APELIDOS.has(a.deviceId))
    .map((a) => ({
      deviceId: a.deviceId,
      groupId: a.groupId || "",
      rotulo: a.label || "",
      tipo: classificarMicrofone(a.label),
    }));
}

// Resolve a escolha das Configurações para um deviceId concreto
// (ou null = padrão do aparelho). Regras:
// - específico: o escolhido, se ainda estiver presente;
// - nativo: o primeiro interno identificado; se só há um físico,
//   é ele; sem identificação confiável, padrão (não chuta);
// - conectado: o primeiro externo identificado; sem externo
//   identificado, padrão — com fone conectado, o padrão do
//   Android normalmente já é o fone.
export async function resolverDeviceIdMicrofone() {
  const escolha = modoMicrofonePadrao();
  const microfones = await listarMicrofones();
  if (!microfones.length) return { deviceId: null, escolha, microfones };
  if (escolha.tipo === "especifico") {
    const achado = microfones.find((m) => m.deviceId === escolha.deviceId);
    return { deviceId: achado?.deviceId || null, escolha, microfones };
  }
  if (escolha.tipo === "nativo") {
    const nativo = microfones.find((m) => m.tipo === "nativo");
    if (nativo) return { deviceId: nativo.deviceId, escolha, microfones };
    if (microfones.length === 1) {
      return { deviceId: microfones[0].deviceId, escolha, microfones };
    }
    return { deviceId: null, escolha, microfones };
  }
  const conectado = microfones.find((m) => m.tipo === "conectado");
  return { deviceId: conectado?.deviceId || null, escolha, microfones };
}

// Constraints de áudio com o microfone escolhido aplicado
// (deviceId exato). Sem resolução, devolve as constraints como
// estão — e quem pede mídia mantém a cadeia de tentativas sem
// deviceId como reserva, caso o aparelho recuse o exato.
export async function audioComMicrofoneEscolhido(constraints) {
  const { deviceId } = await resolverDeviceIdMicrofone();
  if (!deviceId) return constraints;
  return { ...constraints, deviceId: { exact: deviceId } };
}

// ---------------------------------------------------------------------------
// Gravação nativa (v0.18): ponte AudioRecord do APK
// (PovariaGravacao em tools/gerar-apk.py) — PCM 16 bits a 48 kHz
// direto do Android, sem o caminho de áudio do WebView (que era o
// teto do chiado). A ponte só existe dentro do APK; no navegador
// ou se qualquer etapa falhar, quem grava cai para o caminho
// WebAudio de sempre — gravar nunca fica refém da ponte.
// ---------------------------------------------------------------------------

function ponteGravacao() {
  const ponte = globalThis.PovariaGravacao;
  return ponte && typeof ponte.iniciar === "function" ? ponte : null;
}

export function gravacaoNativaDisponivel() {
  try {
    return Boolean(ponteGravacao()?.disponivel?.());
  } catch {
    return false;
  }
}

// Permissão RECORD_AUDIO pelo caminho nativo: resolve true/false.
// O Android responde pelo evento "povaria-gravacao" que a ponte
// dispara na página; sem resposta em 20 s, trata como negada e o
// chamador decide (fallback ou aviso) — nunca trava a tela.
export function pedirPermissaoGravacaoNativa() {
  const ponte = ponteGravacao();
  if (!ponte) return Promise.resolve(false);
  try {
    if (ponte.temPermissao?.()) return Promise.resolve(true);
  } catch {
    return Promise.resolve(false);
  }
  return new Promise((resolve) => {
    let resolvido = false;
    const concluir = (valor) => {
      if (resolvido) return;
      resolvido = true;
      clearTimeout(temporizador);
      globalThis.removeEventListener?.("povaria-gravacao", ouvir);
      resolve(valor);
    };
    const ouvir = (evento) => {
      const tipo = evento?.detail?.tipo;
      if (tipo === "permissao-ok") concluir(true);
      else if (tipo === "permissao-negada") concluir(false);
    };
    const temporizador = setTimeout(() => concluir(false), 20000);
    globalThis.addEventListener?.("povaria-gravacao", ouvir);
    try {
      ponte.pedirPermissao();
    } catch {
      concluir(false);
    }
  });
}

// Inicia a captura nativa. Devolve {sampleRate, canais} ou
// {erro: motivo} (ponte ausente/recusou — chamador cai para o
// WebAudio e, se nem ele abrir, mostra o motivo exato na tela em
// vez de pular para salvar áudio vazio; bug v0.23). O modo vem
// das Configurações (conectado/nativo/específico); para o
// específico vai também o rótulo, para a ponte tentar casar com o
// nome do aparelho de entrada no Android.
export async function iniciarGravacaoNativa() {
  const ponte = ponteGravacao();
  if (!ponte) return { erro: "sem-ponte" };
  const escolha = modoMicrofonePadrao();
  let rotulo = "";
  if (escolha.tipo === "especifico") {
    const { microfones } = await resolverDeviceIdMicrofone();
    rotulo = microfones.find((m) => m.deviceId === escolha.deviceId)?.rotulo || "";
  }
  try {
    let resposta = String(ponte.iniciar(48000, 2, escolha.tipo, rotulo) || "");
    if (!resposta.startsWith("ok:")) {
      // Segunda gravação da sessão (bug v0.22): o AudioRecord da
      // gravação anterior pode ainda estar soltando o microfone.
      // Cancela (força a liberação), espera e tenta de novo antes
      // de cair para o WebAudio — sem precisar trocar o microfone
      // nas Configurações nem reiniciar o app.
      try { ponte.cancelar?.(); } catch { /* já encerrada */ }
      await new Promise((resolve) => setTimeout(resolve, 400));
      resposta = String(ponte.iniciar(48000, 2, escolha.tipo, rotulo) || "");
    }
    const [estado, taxa, canais] = resposta.split(":");
    if (estado !== "ok") return { erro: canais || taxa || resposta || "desconhecido" };
    return {
      sampleRate: Number(taxa) || 48000,
      canais: Number(canais) === 1 ? 1 : 2,
    };
  } catch (erro) {
    return { erro: `excecao:${erro?.message || erro}` };
  }
}

// Diagnóstico da captura nativa em curso (v0.24): quantos bytes a
// thread de leitura já recebeu, se está gravando e o último erro
// da ponte. Ponte antiga sem esses métodos devolve null — quem
// chama só usa o diagnóstico quando ele existe.
export function diagnosticoGravacaoNativa() {
  const ponte = ponteGravacao();
  if (!ponte || typeof ponte.bytesCapturados !== "function") return null;
  try {
    return {
      bytes: Number(ponte.bytesCapturados()) || 0,
      gravando: Boolean(ponte.gravando?.()),
      ultimoErro: String(ponte.ultimoErro?.() || ""),
    };
  } catch {
    return null;
  }
}

// Para a captura e devolve o PCM16 intercalado (Int16Array) ou
// null se a ponte falhar — o chamador trata como erro de gravação
// sem travar (o loop para e o painel fecha).
export function pararGravacaoNativa() {
  const ponte = ponteGravacao();
  if (!ponte) return null;
  try {
    const base64 = String(ponte.parar() || "");
    if (!base64) return null;
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    // PCM16 little-endian (formato do AudioRecord no Android).
    const pcm = new Int16Array(Math.floor(bytes.length / 2));
    const vista = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    for (let i = 0; i < pcm.length; i++) pcm[i] = vista.getInt16(i * 2, true);
    return pcm;
  } catch {
    return null;
  }
}

export function cancelarGravacaoNativa() {
  try {
    ponteGravacao()?.cancelar?.();
  } catch {
    // Ponte já encerrada: nada a soltar.
  }
}
