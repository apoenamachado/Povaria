// Meus Vídeos: vídeos gravados no aparelho tocando junto com o loop
// (v0.10). Ficam no IndexedDB (blob + metadados), sem envio para
// servidor; desinstalar o app apaga. A gravação em si mora no
// player (botão "Gravar vídeo" na tela do loop); aqui ficam o
// armazenamento, o limite de tempo das Configurações e a lista
// simples de vídeos (v0.11): cada registro mostra nome e dados, e
// as opções aparecem ao tocar no ícone ⋮ à direita do registro —
// na aba Meus Vídeos e na tela do loop. Na v0.13: tocar no vídeo
// abre em pop-up com botão Fechar; o menu ganhou Exportar e
// Compartilhar; e o "Ajuste fino" do vídeo já gravado saiu — o
// ajuste agora é aplicado na mixagem da gravação (ver player).

import { avisar } from "../../shared/avisos.js";
import { db } from "../../shared/db.js";
import { icone } from "../../shared/icones.js";
import { esc } from "../../shared/util.js";

const CHAVE_VIDEOS = "videos:meus";
const CHAVE_LIMITE = "povaria:video-limite-segundos";

// Opções do "Tempo limite para vídeo" (Configurações). 0 = sem limite.
export const OPCOES_LIMITE_VIDEO = [
  { segundos: 30, rotulo: "30s" },
  { segundos: 60, rotulo: "1 min" },
  { segundos: 120, rotulo: "2 min" },
  { segundos: 300, rotulo: "5 min" },
  { segundos: 0, rotulo: "Sem limite" },
];

export function limiteVideoSegundos() {
  try {
    const salvo = localStorage.getItem(CHAVE_LIMITE);
    if (salvo === null) return 60; // padrão de fábrica (v0.25): 1 min
    const valor = Number(salvo);
    return OPCOES_LIMITE_VIDEO.some((o) => o.segundos === valor) ? valor : 60;
  } catch {
    return 60;
  }
}

export function definirLimiteVideo(segundos) {
  try {
    localStorage.setItem(CHAVE_LIMITE, String(segundos));
  } catch {
    // Sem persistência o limite vale só nesta abertura.
  }
}

export async function lerVideos() {
  try {
    const videos = (await db.obter(CHAVE_VIDEOS)) || [];
    return videos.sort((a, b) => String(b.criadoEm).localeCompare(String(a.criadoEm)));
  } catch {
    return [];
  }
}

export async function guardarVideos(videos) {
  await db.guardar(CHAVE_VIDEOS, videos);
}

export async function adicionarVideo(video) {
  const videos = await lerVideos();
  await guardarVideos([video, ...videos]);
  avisarArquivoSalvo();
}

// Salvar/exportar em background (v0.25) pode terminar com a
// pessoa já em Arquivos: o evento faz a tela recarregar e
// mostrar o arquivo novo sem ela precisar sair e voltar.
function avisarArquivoSalvo() {
  try {
    window.dispatchEvent(new CustomEvent("povaria:arquivo-salvo"));
  } catch { /* sem janela, sem evento */ }
}

export function formatarDuracao(segundos) {
  const total = Math.max(0, Math.round(Number(segundos) || 0));
  const min = Math.floor(total / 60);
  const seg = total % 60;
  return `${min}:${String(seg).padStart(2, "0")}`;
}

function formatarDataVideo(iso) {
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return "";
  return data.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

// Miniatura: primeiro frame capturado na gravação (miniatura data
// URI); sem frame, a capa ilustrada do ritmo; sem capa, ícone.
function miniaturaHtml(video) {
  const imagem = video.miniatura
    ? `<img class="video-miniatura" src="${esc(video.miniatura)}" alt="" loading="lazy">`
    : video.capaRitmo
      ? `<img class="video-miniatura" data-midia="${esc(video.capaRitmo)}" alt="" loading="lazy"><span data-midia-aviso hidden></span>`
      : `<span class="video-miniatura video-miniatura-icone">${icone("video")}</span>`;
  return `<span class="arquivo-capa">${imagem}
    <span class="arquivo-duracao">${esc(formatarDuracao(video.duracaoSegundos))}</span>
    <span class="arquivo-play" aria-hidden="true">▶</span>
  </span>`;
}

function capaAudioHtml(audio) {
  const imagem = audio.capaRitmo
    ? `<img class="video-miniatura audio-miniatura" data-midia="${esc(audio.capaRitmo)}" alt="" loading="lazy"><span data-midia-aviso hidden></span>`
    : `<span class="video-miniatura video-miniatura-icone audio-miniatura">${icone("som")}</span>`;
  return `<span class="arquivo-capa arquivo-capa-audio">${imagem}
    ${audio.duracaoSegundos ? `<span class="arquivo-duracao">${esc(formatarDuracao(audio.duracaoSegundos))}</span>` : ""}
    <span class="arquivo-play" aria-hidden="true">▶</span>
  </span>`;
}

// Lista simples de vídeos: uma linha por registro (miniatura,
// nome, dados) e o ícone de opções ⋮ à direita, que abre o menu
// Play / Renomear / Apagar. Usada na aba Meus Vídeos e na tela do
// loop (vídeos daquele ritmo).
export function renderListaVideos(videos) {
  const itens = videos
    .map((video) => {
      const meta = [
        video.ritmoNome,
        // Vídeos antigos (antes da v0.17) não têm variação gravada:
        // foram feitos na variação padrão do ritmo.
        video.variacaoNome || (video.ritmoNome ? "variação padrão" : null),
      ].filter(Boolean).join(" · ");
      const meta2 = formatarDataVideo(video.criadoEm);
      return `
      <li class="video-item" data-video-item="${esc(video.id)}">
        <div class="video-linha">
          ${miniaturaHtml(video)}
          <span class="video-texto">
            <strong data-video-nome>${esc(video.nome)}</strong>
            <span class="meta arquivo-meta">${esc(meta)}</span>
            ${meta2 ? `<span class="meta arquivo-meta2">${esc(meta2)}</span>` : ""}
          </span>
          <span class="video-opcoes-caixa">
            <button type="button" class="video-opcoes" data-video-opcoes
                    aria-haspopup="menu" aria-expanded="false"
                    aria-label="Opções do vídeo ${esc(video.nome)}"
                    title="Opções">⋮</button>
            <span class="video-menu" data-video-menu role="menu" hidden>
              <button type="button" role="menuitem" data-video-play>${icone("tocar", "menu-item-icone")}Play</button>
              <button type="button" role="menuitem" data-video-renomear>${icone("lapis", "menu-item-icone")}Renomear</button>
              <button type="button" role="menuitem" data-video-exportar>${icone("baixar", "menu-item-icone")}Exportar</button>
              <button type="button" role="menuitem" data-video-compartilhar>${icone("compartilhar", "menu-item-icone")}Compartilhar</button>
              <button type="button" role="menuitem" data-video-apagar>${icone("lixeira", "menu-item-icone")}Apagar</button>
            </span>
          </span>
        </div>
        <form class="video-renomear" data-video-renomear-form hidden>
          <label>Novo nome
            <input type="text" data-video-nome-campo maxlength="60" autocomplete="off"
                   value="${esc(video.nome)}">
          </label>
          <div class="video-acoes">
            <button type="submit">Salvar nome</button>
            <button type="button" data-video-renomear-cancelar>Cancelar</button>
          </div>
        </form>
        <div class="video-confirmar" data-video-confirmar hidden>
          <p>Apagar “${esc(video.nome)}”? Não dá para desfazer.</p>
          <div class="video-acoes">
            <button type="button" data-video-apagar-confirmar>Apagar mesmo</button>
            <button type="button" data-video-apagar-cancelar>Manter</button>
          </div>
        </div>
      </li>`;
    })
    .join("");
  return `<ul class="lista-videos">${itens}</ul>`;
}

export async function renderMeusVideos() {
  const videos = await lerVideos();
  if (!videos.length) {
    return `
    <article class="meus-videos">
      <h2 class="titulo-tela">Meus Vídeos</h2>
      <p class="aviso estado-vazio">Nenhum vídeo gravado ainda.</p>
      <p>Entre num ritmo, toque o loop e use o botão
      <strong>Gravar vídeo</strong> para gravar você tocando junto.
      Os vídeos ficam salvos neste aparelho.</p>
    </article>`;
  }
  return `
    <article class="meus-videos">
      <h2 class="titulo-tela">Meus Vídeos</h2>
      ${renderListaVideos(videos)}
    </article>`;
}

// ---------------------------------------------------------------------------
// Exportar / compartilhar arquivo (vídeo e MP3 do loop)
// ---------------------------------------------------------------------------

export function nomeArquivoSeguro(nome, extensao) {
  const base = String(nome || "povaria")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase() || "povaria";
  return `${base}.${extensao}`;
}

async function blobParaBase64(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = "";
  const pedaco = 0x8000;
  for (let i = 0; i < bytes.length; i += pedaco) {
    bin += String.fromCharCode(...bytes.subarray(i, i + pedaco));
  }
  return btoa(bin);
}

// Baixa o arquivo: no APK, pela ponte nativa (grava em Downloads);
// no navegador, pelo link de download comum. Devolve como foi.
export async function baixarArquivo(blob, nome) {
  const ponte = globalThis.PovariaNativo;
  if (ponte?.salvarArquivo) {
    ponte.salvarArquivo(nome, await blobParaBase64(blob), blob.type || "application/octet-stream");
    return "nativo";
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = nome;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL?.(url), 4000);
  return "download";
}

// Compartilha o arquivo: Web Share com arquivo quando o aparelho
// suporta; no APK, pela ponte nativa (folha de compartilhamento do
// Android); sem nenhum dos dois, baixa o arquivo e avisa — nunca
// finge que compartilhou. Devolve "share" | "nativo" | "download".
export async function compartilharArquivo(blob, nome, titulo) {
  const arquivo = typeof File !== "undefined"
    ? new File([blob], nome, { type: blob.type || "application/octet-stream" })
    : null;
  if (arquivo && navigator.canShare?.({ files: [arquivo] }) && navigator.share) {
    await navigator.share({ files: [arquivo], title: titulo || nome });
    return "share";
  }
  const ponte = globalThis.PovariaNativo;
  if (ponte?.compartilharArquivo) {
    ponte.compartilharArquivo(nome, await blobParaBase64(blob), blob.type || "application/octet-stream");
    return "nativo";
  }
  await baixarArquivo(blob, nome);
  return "download";
}

function extensaoDoVideo(video) {
  const mime = video.mimeType || video.blob?.type || "";
  if (mime.includes("mp4")) return "mp4";
  if (mime.includes("webm")) return "webm";
  return "webm";
}

// Pop-up do vídeo (v0.13): tocar no item da lista abre o vídeo
// tocando, com botão Fechar. Um pop-up por vez, fora da lista.
function abrirPopupVideo(video, urls) {
  document.querySelector("[data-video-popup]")?.remove();
  const url = URL.createObjectURL(video.blob);
  urls.push(url);
  const popup = document.createElement("div");
  popup.className = "video-popup";
  popup.dataset.videoPopup = "";
  popup.setAttribute("role", "dialog");
  popup.setAttribute("aria-modal", "true");
  popup.setAttribute("aria-label", `Vídeo ${video.nome}`);
  popup.innerHTML = `
    <div class="video-popup-caixa">
      <div class="video-popup-cabeca">
        <strong data-video-popup-nome>${esc(video.nome)}</strong>
        <button type="button" class="video-popup-fechar" data-video-popup-fechar>Fechar</button>
      </div>
      <video class="video-player" controls playsinline autoplay src="${url}"></video>
    </div>`;
  document.body.append(popup);
  const fechar = () => {
    popup.querySelector("video")?.pause?.();
    popup.remove();
  };
  popup.querySelector("[data-video-popup-fechar]")?.addEventListener("click", fechar);
  popup.addEventListener("click", (evento) => {
    if (evento.target === popup) fechar();
  });
  popup.querySelector("video")?.play?.()?.catch?.(() => {});
  popup.querySelector("[data-video-popup-fechar]")?.focus?.();
  return popup;
}

// Liga o menu ⋮ (Play/Renomear/Exportar/Compartilhar/Apagar) e o
// toque no item (pop-up) de uma lista de vídeos já desenhada
// dentro de `conteudo`. `recarregar` redesenha a lista depois de
// apagar/renomear; devolve as object URLs criadas para o roteador
// revogar ao sair da tela.
export async function ligarListaVideos(conteudo, recarregar) {
  const videos = await lerVideos();
  const porId = new Map(videos.map((v) => [v.id, v]));
  const urls = [];
  const fecharMenus = (exceto = null) => {
    for (const menu of conteudo.querySelectorAll("[data-video-menu]")) {
      if (menu !== exceto) menu.hidden = true;
    }
    for (const botao of conteudo.querySelectorAll("[data-video-opcoes]")) {
      const menu = botao.parentElement?.querySelector("[data-video-menu]");
      botao.setAttribute("aria-expanded", String(Boolean(menu && !menu.hidden)));
    }
  };
  for (const item of conteudo.querySelectorAll("[data-video-item]")) {
    const video = porId.get(item.dataset.videoItem);
    if (!video) continue;
    const menu = item.querySelector("[data-video-menu]");
    item.querySelector("[data-video-opcoes]")?.addEventListener("click", (evento) => {
      evento.stopPropagation();
      const abrir = menu.hidden;
      fecharMenus();
      menu.hidden = !abrir;
      item
        .querySelector("[data-video-opcoes]")
        ?.setAttribute("aria-expanded", String(abrir));
    });
    menu?.addEventListener("click", () => fecharMenus());
    // Salvar/erro/deletar: aviso central discreto (v0.16), fora
    // do meio da tela. A confirmação de apagar continua diálogo.
    const mostrarAviso = (texto, tipo = "info") => avisar(texto, tipo);
    // Tocar no vídeo (linha) abre o pop-up; o ⋮ e os painéis não.
    item.querySelector(".video-linha")?.addEventListener("click", (evento) => {
      if (evento.target.closest("[data-video-opcoes], [data-video-menu]")) return;
      abrirPopupVideo(video, urls);
    });
    item.querySelector("[data-video-play]")?.addEventListener("click", () => {
      abrirPopupVideo(video, urls);
    });
    item.querySelector("[data-video-exportar]")?.addEventListener("click", async () => {
      const nome = nomeArquivoSeguro(video.nome, extensaoDoVideo(video));
      try {
        const como = await baixarArquivo(video.blob, nome);
        mostrarAviso(como === "nativo"
          ? `Vídeo exportado para Downloads como ${nome}.`
          : `Vídeo exportado como ${nome}.`, "sucesso");
      } catch {
        mostrarAviso("Não consegui exportar o vídeo neste aparelho.", "erro");
      }
    });
    item.querySelector("[data-video-compartilhar]")?.addEventListener("click", async () => {
      const nome = nomeArquivoSeguro(video.nome, extensaoDoVideo(video));
      try {
        const como = await compartilharArquivo(video.blob, nome, video.nome);
        if (como === "download") {
          mostrarAviso(
            "Compartilhar não está disponível aqui, então exportei o arquivo — é só enviar o arquivo baixado.",
          );
        }
      } catch (erro) {
        if (erro?.name !== "AbortError") {
          mostrarAviso("Não consegui compartilhar o vídeo neste aparelho.", "erro");
        }
      }
    });
    const formRenomear = item.querySelector("[data-video-renomear-form]");
    item.querySelector("[data-video-renomear]")?.addEventListener("click", () => {
      formRenomear.hidden = false;
      formRenomear.querySelector("[data-video-nome-campo]")?.focus?.();
    });
    item
      .querySelector("[data-video-renomear-cancelar]")
      ?.addEventListener("click", () => {
        formRenomear.hidden = true;
      });
    formRenomear?.addEventListener("submit", async (evento) => {
      evento.preventDefault();
      const nome = formRenomear
        .querySelector("[data-video-nome-campo]")
        .value.trim();
      if (!nome) return;
      const todos = await lerVideos();
      await guardarVideos(
        todos.map((v) => (v.id === video.id ? { ...v, nome } : v)),
      );
      mostrarAviso(`Vídeo renomeado para “${nome}”.`, "sucesso");
      recarregar();
    });
    const confirmar = item.querySelector("[data-video-confirmar]");
    item.querySelector("[data-video-apagar]")?.addEventListener("click", () => {
      confirmar.hidden = false;
    });
    item
      .querySelector("[data-video-apagar-cancelar]")
      ?.addEventListener("click", () => {
        confirmar.hidden = true;
      });
    item
      .querySelector("[data-video-apagar-confirmar]")
      ?.addEventListener("click", async () => {
        const todos = await lerVideos();
        await guardarVideos(todos.filter((v) => v.id !== video.id));
        mostrarAviso(`Vídeo “${video.nome}” apagado.`, "sucesso");
        recarregar();
      });
  }
  return urls;
}

export async function ligarMeusVideos(conteudo, recarregar) {
  return ligarListaVideos(conteudo, recarregar);
}

// ---------------------------------------------------------------------------
// Arquivos (v0.22): a aba Meus Vídeos virou Arquivos,
// com duas abas internas — Áudios (MP3 exportados do loop, daqui
// para frente registrados no app) e Vídeos (gravados tocando
// junto) — e busca simples nas duas listas. Exportações feitas
// antes desta versão foram direto para Downloads, sem registro
// no app, e não têm como ser listadas aqui.
// ---------------------------------------------------------------------------

const CHAVE_AUDIOS = "audios:exportados";

export async function lerAudios() {
  try {
    const audios = (await db.obter(CHAVE_AUDIOS)) || [];
    return audios.sort((a, b) => String(b.criadoEm).localeCompare(String(a.criadoEm)));
  } catch {
    return [];
  }
}

export async function guardarAudios(audios) {
  await db.guardar(CHAVE_AUDIOS, audios);
}

export async function adicionarAudio(audio) {
  const audios = await lerAudios();
  await guardarAudios([audio, ...audios]);
  avisarArquivoSalvo();
  return audio;
}

function textoBusca(...partes) {
  return partes.filter(Boolean).join(" ")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

// Lista de áudios exportados: nome, ritmo e variação, e o menu ⋮
// com Ouvir, Renomear, Compartilhar e Excluir (mesmo padrão dos
// vídeos). Usada em Arquivos e no painel Ações da Tela de
// Ritmo (áudios exportados com o loop atual).
export function renderListaAudios(audios) {
  const itens = audios.map((audio) => {
    const meta = [audio.ritmoNome, audio.variacaoNome].filter(Boolean).join(" · ");
    const meta2 = [
      formatarDataVideo(audio.criadoEm),
      audio.duracaoSegundos ? formatarDuracao(audio.duracaoSegundos) : null,
      audio.ciclos ? `${audio.ciclos} ${audio.ciclos === 1 ? "ciclo" : "ciclos"}` : null,
    ].filter(Boolean).join(" · ");
    return `
      <li class="video-item audio-item" data-audio-item="${esc(audio.id)}"
          data-busca="${esc(textoBusca(audio.nome, audio.ritmoNome, audio.variacaoNome))}">
        <div class="video-linha audio-linha">
          <span class="audio-icone" aria-hidden="true">${icone("som")}</span>
          <span class="video-texto">
            <strong data-audio-nome>${esc(audio.nome)}</strong>
            <span class="meta arquivo-meta">${esc(meta)}</span>
            ${meta2 ? `<span class="meta arquivo-meta2">${esc(meta2)}</span>` : ""}
          </span>
          <span class="video-opcoes-caixa">
            <button type="button" class="video-opcoes" data-audio-opcoes
                    aria-haspopup="menu" aria-expanded="false"
                    aria-label="Opções do áudio ${esc(audio.nome)}"
                    title="Opções">⋮</button>
            <span class="video-menu" data-audio-menu role="menu" hidden>
              <button type="button" role="menuitem" data-audio-ouvir>${icone("som", "menu-item-icone")}Ouvir</button>
              <button type="button" role="menuitem" data-audio-renomear>${icone("lapis", "menu-item-icone")}Renomear</button>
              <button type="button" role="menuitem" data-audio-compartilhar>${icone("compartilhar", "menu-item-icone")}Compartilhar</button>
              <button type="button" role="menuitem" data-audio-excluir>${icone("lixeira", "menu-item-icone")}Excluir</button>
            </span>
          </span>
        </div>
        <form class="video-renomear" data-audio-renomear-form hidden>
          <label>Novo nome
            <input type="text" data-audio-nome-campo maxlength="60" autocomplete="off"
                   value="${esc(audio.nome)}">
          </label>
          <div class="video-acoes">
            <button type="submit">Salvar nome</button>
            <button type="button" data-audio-renomear-cancelar>Cancelar</button>
          </div>
        </form>
        <div class="video-confirmar" data-audio-confirmar hidden>
          <p>Excluir “${esc(audio.nome)}” de Arquivos? O arquivo já exportado para Downloads não é apagado.</p>
          <div class="video-acoes">
            <button type="button" data-audio-excluir-confirmar>Excluir mesmo</button>
            <button type="button" data-audio-excluir-cancelar>Manter</button>
          </div>
        </div>
      </li>`;
  }).join("");
  return `<ul class="lista-videos lista-audios">${itens}</ul>`;
}

// Pop-up para ouvir o áudio exportado (também é o "Abrir" do
// aviso de áudio salvo ao exportar).
export function abrirPopupAudio(audio, urls = []) {
  document.querySelector("[data-audio-popup]")?.remove();
  const url = URL.createObjectURL(audio.blob);
  urls.push(url);
  const popup = document.createElement("div");
  popup.className = "video-popup";
  popup.dataset.audioPopup = "";
  popup.setAttribute("role", "dialog");
  popup.setAttribute("aria-modal", "true");
  popup.setAttribute("aria-label", `Áudio ${audio.nome}`);
  popup.innerHTML = `
    <div class="video-popup-caixa">
      <div class="video-popup-cabeca">
        <strong data-audio-popup-nome>${esc(audio.nome)}</strong>
        <button type="button" class="video-popup-fechar" data-audio-popup-fechar>Fechar</button>
      </div>
      <p class="meta">${esc([audio.ritmoNome, audio.variacaoNome].filter(Boolean).join(" · "))}</p>
      <audio class="audio-player" controls autoplay src="${url}"></audio>
    </div>`;
  document.body.append(popup);
  const fechar = () => {
    popup.querySelector("audio")?.pause?.();
    popup.remove();
  };
  popup.querySelector("[data-audio-popup-fechar]")?.addEventListener("click", fechar);
  popup.addEventListener("click", (evento) => {
    if (evento.target === popup) fechar();
  });
  popup.querySelector("audio")?.play?.()?.catch?.(() => {});
  popup.querySelector("[data-audio-popup-fechar]")?.focus?.();
  return popup;
}

export async function ligarListaAudios(conteudo, recarregar) {
  const audios = await lerAudios();
  const porId = new Map(audios.map((a) => [a.id, a]));
  const urls = [];
  const fecharMenus = (exceto = null) => {
    for (const menu of conteudo.querySelectorAll("[data-audio-menu]")) {
      if (menu !== exceto) menu.hidden = true;
    }
    for (const botao of conteudo.querySelectorAll("[data-audio-opcoes]")) {
      const menu = botao.parentElement?.querySelector("[data-audio-menu]");
      botao.setAttribute("aria-expanded", String(Boolean(menu && !menu.hidden)));
    }
  };
  for (const item of conteudo.querySelectorAll("[data-audio-item]")) {
    const audio = porId.get(item.dataset.audioItem);
    if (!audio) continue;
    const menu = item.querySelector("[data-audio-menu]");
    item.querySelector("[data-audio-opcoes]")?.addEventListener("click", (evento) => {
      evento.stopPropagation();
      const abrir = menu.hidden;
      fecharMenus();
      menu.hidden = !abrir;
      item.querySelector("[data-audio-opcoes]")
        ?.setAttribute("aria-expanded", String(abrir));
    });
    menu?.addEventListener("click", () => fecharMenus());
    item.querySelector(".video-linha")?.addEventListener("click", (evento) => {
      if (evento.target.closest("[data-audio-opcoes], [data-audio-menu]")) return;
      abrirPopupAudio(audio, urls);
    });
    item.querySelector("[data-audio-ouvir]")?.addEventListener("click", () => {
      abrirPopupAudio(audio, urls);
    });
    item.querySelector("[data-audio-compartilhar]")?.addEventListener("click", async () => {
      const nome = audio.arquivoNome || nomeArquivoSeguro(audio.nome, "mp3");
      try {
        const como = await compartilharArquivo(audio.blob, nome, audio.nome);
        if (como === "download") {
          avisar("Compartilhar não está disponível aqui, então exportei o arquivo — é só enviar o arquivo baixado.");
        }
      } catch (erro) {
        if (erro?.name !== "AbortError") {
          avisar("Não consegui compartilhar o áudio neste aparelho.", "erro");
        }
      }
    });
    const formRenomear = item.querySelector("[data-audio-renomear-form]");
    item.querySelector("[data-audio-renomear]")?.addEventListener("click", () => {
      formRenomear.hidden = false;
      formRenomear.querySelector("[data-audio-nome-campo]")?.focus?.();
    });
    item.querySelector("[data-audio-renomear-cancelar]")
      ?.addEventListener("click", () => { formRenomear.hidden = true; });
    formRenomear?.addEventListener("submit", async (evento) => {
      evento.preventDefault();
      const nome = formRenomear.querySelector("[data-audio-nome-campo]").value.trim();
      if (!nome) return;
      const todos = await lerAudios();
      await guardarAudios(todos.map((a) => (a.id === audio.id ? { ...a, nome } : a)));
      avisar(`Áudio renomeado para “${nome}”.`, "sucesso");
      recarregar();
    });
    const confirmar = item.querySelector("[data-audio-confirmar]");
    item.querySelector("[data-audio-excluir]")?.addEventListener("click", () => {
      confirmar.hidden = false;
    });
    item.querySelector("[data-audio-excluir-cancelar]")
      ?.addEventListener("click", () => { confirmar.hidden = true; });
    item.querySelector("[data-audio-excluir-confirmar]")
      ?.addEventListener("click", async () => {
        const todos = await lerAudios();
        await guardarAudios(todos.filter((a) => a.id !== audio.id));
        avisar(`Áudio “${audio.nome}” excluído de Arquivos.`, "sucesso");
        recarregar();
      });
  }
  return urls;
}

export async function renderMeusArquivos() {
  const [audios, videos] = await Promise.all([lerAudios(), lerVideos()]);
  const painelAudios = audios.length
    ? renderListaAudios(audios)
    : `<p class="aviso estado-vazio" data-arquivos-vazio-audios>Nenhum áudio exportado ainda.</p>
       <p>Na Tela de Ritmo, abra o painel <strong>Ações</strong> e use
       <strong>Exportar Áudio</strong>: o MP3 do loop mixado fica
       registrado aqui e também vai para Downloads.</p>`;
  const painelVideos = videos.length
    ? renderListaVideos(videos)
    : `<p class="aviso estado-vazio" data-arquivos-vazio-videos>Nenhum vídeo gravado ainda.</p>
       <p>Entre num ritmo, abra o painel <strong>Ações</strong> e use
       <strong>Gravar vídeo</strong> para gravar você tocando junto.
       Os vídeos ficam salvos neste aparelho.</p>`;
  return `
    <article class="meus-videos meus-arquivos">
      <h2 class="titulo-tela">Arquivos</h2>
      <div class="arquivos-busca" data-busca-caixa hidden>
        <input type="search" data-arquivos-busca
               placeholder="Buscar por nome, ritmo ou variação"
               aria-label="Buscar em Arquivos">
      </div>
      <div class="arquivos-abas" role="tablist" aria-label="Áudios e vídeos">
        <button type="button" role="tab" data-arquivos-aba="audios"
                aria-selected="true" class="ativo">Áudios (${audios.length})</button>
        <button type="button" role="tab" data-arquivos-aba="videos"
                aria-selected="false">Vídeos (${videos.length})</button>
      </div>
      <section data-arquivos-painel="audios">${painelAudios}
        <p class="aviso estado-vazio" data-arquivos-sem-resultado hidden>Nada encontrado para essa busca.</p>
      </section>
      <section data-arquivos-painel="videos" hidden>${painelVideos}
        <p class="aviso estado-vazio" data-arquivos-sem-resultado hidden>Nada encontrado para essa busca.</p>
      </section>
    </article>`;
}

export async function ligarMeusArquivos(conteudo, recarregar) {
  const urls = [];
  // Renomear/excluir recarrega a tela inteira: guarda aba e busca
  // para voltar do mesmo jeito.
  const recarregarPreservando = async () => {
    const aba = conteudo.querySelector("[data-arquivos-aba].ativo")?.dataset.arquivosAba;
    const busca = conteudo.querySelector("[data-arquivos-busca]")?.value || "";
    await recarregar();
    if (aba) {
      document.querySelector(`[data-arquivos-aba="${aba}"]`)?.click();
    }
    const campo = document.querySelector("[data-arquivos-busca]");
    if (campo && busca) {
      const caixa = campo.closest("[data-busca-caixa]");
      if (caixa) caixa.hidden = false;
      campo.value = busca;
      campo.dispatchEvent(new Event("input", { bubbles: true }));
    }
  };
  for (const botao of conteudo.querySelectorAll("[data-arquivos-aba]")) {
    botao.addEventListener("click", () => {
      for (const outro of conteudo.querySelectorAll("[data-arquivos-aba]")) {
        const ativo = outro === botao;
        outro.classList.toggle("ativo", ativo);
        outro.setAttribute("aria-selected", String(ativo));
      }
      for (const painel of conteudo.querySelectorAll("[data-arquivos-painel]")) {
        painel.hidden = painel.dataset.arquivosPainel !== botao.dataset.arquivosAba;
      }
    });
  }
  conteudo.querySelector("[data-arquivos-busca]")
    ?.addEventListener("input", (evento) => {
      const termo = textoBusca(evento.target.value.trim());
      for (const painel of conteudo.querySelectorAll("[data-arquivos-painel]")) {
        let visiveis = 0;
        for (const item of painel.querySelectorAll("[data-audio-item], [data-video-item]")) {
          const alvo = item.dataset.busca
            || textoBusca(item.querySelector("[data-video-nome]")?.textContent,
                          item.querySelector(".meta")?.textContent);
          const mostrar = !termo || alvo.includes(termo);
          item.hidden = !mostrar;
          if (mostrar) visiveis += 1;
        }
        const semResultado = painel.querySelector("[data-arquivos-sem-resultado]");
        const temItens = painel.querySelector("[data-audio-item], [data-video-item]");
        if (semResultado) semResultado.hidden = !(temItens && termo && !visiveis);
      }
    });
  urls.push(...await ligarListaAudios(conteudo, recarregarPreservando));
  urls.push(...await ligarListaVideos(conteudo, recarregarPreservando));
  return urls;
}
