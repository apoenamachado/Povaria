// Player do loop: stems em <audio> tocando juntos, com volume e mute por
// instrumento. Os arquivos vêm do cache local (aplicarMidias decide a
// fonte); stem não baixado no modo offline mostra aviso em vez de buscar
// rede. Aprender/Comprar NÃO aparecem aqui — só no detalhe do instrumento.

import { esc, lista, porSlug, slugDe } from "../../shared/util.js";

export function stemsDoLoop(catalogo, loop) {
  return lista(catalogo?.stems || catalogo?.instrumentos_do_loop)
    .filter((stem) => slugDe(stem.loop) === loop.slug)
    .sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0));
}

export function renderPlayer(catalogo, loop) {
  const instrumentos = porSlug(catalogo?.instrumentos);
  const stems = stemsDoLoop(catalogo, loop);
  const meta = [
    loop.andamento_bpm ? `${loop.andamento_bpm} BPM` : null,
    loop.compasso,
    loop.variacao,
  ]
    .filter(Boolean)
    .map(esc)
    .join(" · ");

  const linhas = stems
    .map((stem, indice) => {
      const instrumento = instrumentos.get(slugDe(stem.instrumento));
      const nome = instrumento?.nome || slugDe(stem.instrumento) || "Instrumento";
      const audio = stem.audio_stem || stem.audio;
      const volume = Math.min(1, Math.max(0, Number(stem.volume_padrao ?? 1)));
      return `
        <li class="stem" data-stem="${indice}">
          <div class="stem-cabeca">
            ${
              instrumento
                ? `<a href="#/instrumento/${encodeURIComponent(instrumento.slug)}">${esc(nome)}</a>`
                : `<strong>${esc(nome)}</strong>`
            }
            ${stem.funcao ? `<span class="meta">${esc(stem.funcao)}</span>` : ""}
          </div>
          ${
            audio
              ? `<audio data-midia="${esc(audio)}" loop preload="auto"></audio>
                 <p class="aviso" data-midia-aviso hidden>Áudio não baixado neste aparelho. Conecte-se e atualize o pacote para ouvir offline.</p>`
              : `<p class="aviso">Stem sem áudio no pacote.</p>`
          }
          <div class="stem-controles">
            <label>Volume
              <input type="range" min="0" max="1" step="0.01" value="${volume}" data-volume>
            </label>
            <label class="mute">
              <input type="checkbox" data-mute> Mudo
            </label>
          </div>
        </li>`;
    })
    .join("");

  const mix = loop.audio_referencia || loop.audio;
  return `
    <section class="player" data-player>
      <h3>${esc(loop.titulo || "Loop")}</h3>
      ${meta ? `<p class="meta">${meta}</p>` : ""}
      ${
        stems.length
          ? `<button type="button" class="botao-principal" data-tocar>Tocar</button>
             <ul class="stems">${linhas}</ul>`
          : mix
            ? `<span class="mix">
                 <audio data-midia="${esc(mix)}" loop controls preload="metadata"></audio>
                 <span class="aviso" data-midia-aviso hidden>Áudio não baixado neste aparelho.</span>
               </span>`
            : `<p class="aviso">Loop ainda sem áudio no pacote.</p>`
      }
      ${loop.creditos ? `<p class="meta">Créditos: ${esc(loop.creditos)}</p>` : ""}
    </section>`;
}

// Liga play/pause sincronizado e os controles de cada stem. Chamado depois
// de aplicarMidias, para já saber quais áudios estão disponíveis.
export function ligarPlayer(secao) {
  const botao = secao.querySelector("[data-tocar]");
  if (!botao) return;
  const stems = [...secao.querySelectorAll("[data-stem]")].map((linha) => ({
    audio: linha.querySelector("audio"),
    volume: linha.querySelector("[data-volume]"),
    mute: linha.querySelector("[data-mute]"),
  }));

  const aplicarVolume = ({ audio, volume, mute }) => {
    if (!audio) return;
    audio.volume = Number(volume?.value ?? 1);
    audio.muted = Boolean(mute?.checked);
  };
  for (const stem of stems) {
    aplicarVolume(stem);
    stem.volume?.addEventListener("input", () => aplicarVolume(stem));
    stem.mute?.addEventListener("change", () => aplicarVolume(stem));
  }

  let tocando = false;
  botao.addEventListener("click", async () => {
    const disponiveis = stems
      .map((s) => s.audio)
      .filter((a) => a && a.dataset.midiaEstado !== "ausente" && a.getAttribute("src"));
    if (!disponiveis.length) {
      botao.textContent = "Áudio não baixado";
      return;
    }
    if (tocando) {
      for (const audio of disponiveis) audio.pause();
      tocando = false;
      botao.textContent = "Tocar";
      return;
    }
    // Recomeça todos juntos para os stems não dessincronizarem.
    for (const audio of disponiveis) audio.currentTime = 0;
    try {
      await Promise.all(disponiveis.map((audio) => audio.play()));
      tocando = true;
      botao.textContent = "Pausar";
    } catch {
      botao.textContent = "Tocar";
    }
  });
}
