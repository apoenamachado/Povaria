// Ícones desenhados (SVG) dos instrumentos e capas gráficas dos ritmos.
// Sem imagens externas: tudo vetorial, leve e offline.

const TRACO =
  'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"';

const DESENHOS = {
  tambor: `<ellipse cx="12" cy="5.5" rx="7" ry="2.6"/><path d="M5 5.5v11c0 1.4 3.1 2.6 7 2.6s7-1.2 7-2.6v-11"/><path d="M5 10.5c2.2 1.2 4.6 1.8 7 1.8s4.8-.6 7-1.8"/>`,
  pandeiro: `<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.6"/><circle cx="12" cy="4.6" r="1.1"/><circle cx="18.4" cy="8.2" r="1.1"/><circle cx="18.4" cy="15.8" r="1.1"/><circle cx="12" cy="19.4" r="1.1"/><circle cx="5.6" cy="15.8" r="1.1"/><circle cx="5.6" cy="8.2" r="1.1"/>`,
  berimbau: `<path d="M7 21C5 14 6 6 11 2.5"/><path d="M11 2.5 8.2 21"/><circle cx="6.4" cy="16.5" r="3.1"/><path d="M13.5 8.5 19 5"/>`,
  agogo: `<path d="M9 3v4"/><path d="M5.5 14.5 7.5 7h3l2 7.5c-2.3 1.1-4.7 1.1-7 0Z"/><path d="M15 6.5v3"/><path d="M12.3 17.5 13.8 11h2.6l1.5 6.5c-1.9.9-3.7.9-5.6 0Z"/><path d="M4 21h16"/>`,
  chocalho: `<path d="M9 21.5v-6"/><path d="M9 15.5c-3 0-5-2.2-5-5.2C4 6.6 6.2 3.5 9 3.5s5 3.1 5 6.8c0 3-2 5.2-5 5.2Z"/><circle cx="7" cy="8" r=".9"/><circle cx="11" cy="8" r=".9"/><circle cx="9" cy="11.5" r=".9"/>`,
  corda: `<path d="M14.5 3.5 20 9l-2.2 2.2-5.5-5.5Z"/><path d="M12.3 5.7C9 7 5.4 9.6 4 12.6c-1.3 2.8.2 6.2 3 7.3 3.1 1.2 7-.8 8.8-4.1.8-1.5.9-3.2.4-4.7"/><circle cx="9.3" cy="14.7" r="2.1"/>`,
  prato: `<circle cx="10" cy="13" r="7"/><circle cx="10" cy="13" r="3.4"/><path d="M15.5 7.5 21 2.5"/><path d="M18.8 5.2l1.7 1.7"/>`,
  reco: `<path d="M4 17.5 17.5 4"/><path d="M7 14l2.4 2.4M10 11l2.4 2.4M13 8l2.4 2.4"/><path d="M3 21l4.5-1L6 15.5Z"/>`,
  nota: `<path d="M9 18.5V6l10-2v11.5"/><circle cx="6.5" cy="18.5" r="2.6"/><circle cx="16.5" cy="15.5" r="2.6"/>`,
};

function tipoDoInstrumento(slug, nome) {
  const s = `${slug || ""} ${nome || ""}`.toLowerCase();
  if (/berimbau/.test(s)) return "berimbau";
  if (/pandeiro|tamborim/.test(s)) return "pandeiro";
  if (/agogo|agogô|campana/.test(s)) return "agogo";
  if (/chocalho|ganz|xequer|abê|abe/.test(s)) return "chocalho";
  if (/viola|violao|violão|cavaquinho|guitarra|machete/.test(s)) return "corda";
  if (/prato|faca/.test(s)) return "prato";
  if (/reco/.test(s)) return "reco";
  if (/caxambu|candongueiro|tambu|atabaque|conga|zabumba|tambor|rum|alfaia|ingoma|ngoma/.test(s))
    return "tambor";
  return "nota";
}

export function iconeInstrumento(slug, nome, classe = "icone-instrumento") {
  const desenho = DESENHOS[tipoDoInstrumento(slug, nome)];
  return `<svg class="${classe}" viewBox="0 0 24 24" ${TRACO} aria-hidden="true" focusable="false">${desenho}</svg>`;
}

export function icone(tipo, classe = "icone") {
  const desenhos = {
    casa: `<path d="M4 11.5 12 4l8 7.5"/><path d="M6.5 9.5V20h11V9.5"/><path d="M10 20v-5h4v5"/>`,
    ritmo: DESENHOS.tambor,
    instrumento: DESENHOS.pandeiro,
    menu: `<circle cx="12" cy="5" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="12" cy="19" r="1.6"/>`,
    perfil: `<circle cx="12" cy="8" r="3.6"/><path d="M4.5 20c1.4-3.4 4.2-5 7.5-5s6.1 1.6 7.5 5"/>`,
    engrenagem: `<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1"/>`,
    info: `<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5"/><circle cx="12" cy="7.8" r=".6"/>`,
    tocar: `<path d="M8 5v14l11-7Z"/>`,
    pausar: `<path d="M7.5 5v14M16.5 5v14"/>`,
    som: `<path d="M4 9.5v5h3.5L13 19V5L7.5 9.5Z"/><path d="M16 9.5c1.2 1.6 1.2 3.4 0 5M18.5 7c2 2.8 2 7.2 0 10"/>`,
    mudo: `<path d="M4 9.5v5h3.5L13 19V5L7.5 9.5Z"/><path d="m16 9.5 5 5M21 9.5l-5 5"/>`,
    voltar: `<path d="M14.5 5 8 12l6.5 7"/>`,
    lista: `<path d="M8.5 6h12M8.5 12h12M8.5 18h12"/><circle cx="4" cy="6" r="1.1"/><circle cx="4" cy="12" r="1.1"/><circle cx="4" cy="18" r="1.1"/>`,
    grade: `<rect x="3.5" y="3.5" width="7.5" height="7.5" rx="1.6"/><rect x="13" y="3.5" width="7.5" height="7.5" rx="1.6"/><rect x="3.5" y="13" width="7.5" height="7.5" rx="1.6"/><rect x="13" y="13" width="7.5" height="7.5" rx="1.6"/>`,
    slide: `<rect x="7" y="5" width="13" height="14" rx="2"/><path d="M4 8v8"/>`,
    sino: `<path d="M6 16v-5a6 6 0 1 1 12 0v5l1.5 3h-15Z"/><path d="M10 21a2.2 2.2 0 0 0 4 0"/>`,
    video: `<rect x="2.5" y="6" width="13" height="12" rx="2.5"/><path d="m15.5 10.5 6-3.5v10l-6-3.5"/>`,
    baixar: `<path d="M12 4v11"/><path d="m6.5 10.5 5.5 5.5 5.5-5.5"/><path d="M4.5 20h15"/>`,
    lapis: `<path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19l-4 1Z"/><path d="m14.5 6.5 3 3"/>`,
    compartilhar: `<circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="5" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="m8.2 10.8 7.6-4.6M8.2 13.2l7.6 4.6"/>`,
    lixeira: `<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>`,
    ajuda: `<circle cx="12" cy="12" r="9"/><path d="M9.5 9.3A2.6 2.6 0 1 1 12 12v1.6"/><circle cx="12" cy="17" r=".6"/>`,
    documento: `<path d="M7 3h7l4 4v14H7Z"/><path d="M14 3v4h4M10 12h5M10 16h5"/>`,
    historico: `<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>`,
  };
  return `<svg class="${classe}" viewBox="0 0 24 24" ${TRACO} aria-hidden="true" focusable="false">${desenhos[tipo] || desenhos.info}</svg>`;
}

// Paleta flat dos desenhos de referência: cores chapadas saturadas e
// quentes (magenta, laranja, amarelo-ouro, roxo, azul-céu, rosa),
// com marrom de contorno. Sem gradiente.
const PALETAS = [
  "#e6007e", // magenta vivo
  "#ff6a00", // laranja vivo
  "#ffb800", // amarelo-ouro
  "#8e24aa", // roxo
  "#039be5", // azul-céu forte
  "#d81b60", // rosa forte
];

export function paletaDoRitmo(slug) {
  let soma = 0;
  for (const c of String(slug || "")) soma += c.charCodeAt(0);
  return PALETAS[soma % PALETAS.length];
}

// Capa gráfica do ritmo quando não há foto no pacote: cor chapada da
// paleta flat, círculos de roda e o ícone do tambor em destaque.
export function capaGrafica(ritmo, classe = "capa-grafica") {
  const cor = paletaDoRitmo(ritmo?.slug);
  return `<span class="${classe}" style="background:${cor}" aria-hidden="true">
    <svg viewBox="0 0 120 80" preserveAspectRatio="xMidYMid slice" focusable="false">
      <circle cx="98" cy="8" r="34" fill="rgba(255,255,255,.18)"/>
      <circle cx="98" cy="8" r="22" fill="none" stroke="rgba(255,255,255,.45)" stroke-width="1.6"/>
      <circle cx="14" cy="74" r="26" fill="rgba(58,28,13,.18)"/>
      <g transform="translate(14,14) scale(2.2)" fill="none" stroke="#fff7ec" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${DESENHOS.tambor}</g>
    </svg>
  </span>`;
}
