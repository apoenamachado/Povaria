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

// Set de ícones da interface (v0.43): traço riscado da logo
// original (giz/xilogravura), monocromático com acento terracota
// (classe icone-acento), conforme o documento de design visual
// aprovado por ele. Os ícones flat dos instrumentos não mudam.
export function icone(tipo, classe = "icone") {
  const a = 'class="icone-acento"';
  const cheio = 'class="icone-acento-cheio"';
  const desenhos = {
    casa: `<path d="M3.8 11.2 12 3.8l8.2 7.4"/><path d="M6.2 9.6V20h11.6V9.6"/><path ${a} d="M10 20v-4.6h4V20"/>`,
    coracao: `<path d="M12 20.4C7.1 16.4 3.7 13.1 3.7 9.6 3.7 7 5.6 5.1 8 5.1c1.7 0 3.2.9 4 2.1.8-1.2 2.3-2.1 4-2.1 2.4 0 4.3 1.9 4.3 4.5 0 3.5-3.4 6.8-8.3 10.8Z"/><circle ${cheio} cx="12" cy="12.6" r="1.15"/>`,
    favoritos: null,
    loja: `<path d="M4.5 9.2h15l-1.4 10.6H5.9Z"/><path ${a} d="M8.6 9.2a3.4 3.4 0 0 1 6.8 0"/>`,
    perfil: `<circle cx="12" cy="7.6" r="3.7"/><circle ${cheio} cx="12" cy="7.6" r="1.05"/><path d="M4.6 20.2c1.3-3.5 4.1-5.2 7.4-5.2s6.1 1.7 7.4 5.2"/>`,
    arquivos: `<path d="M3.2 7.6A1.6 1.6 0 0 1 4.8 6h3.9l2.1 2.5h8.4a1.6 1.6 0 0 1 1.6 1.6v7.8a1.6 1.6 0 0 1-1.6 1.6H4.8a1.6 1.6 0 0 1-1.6-1.6Z"/><path ${a} d="M3.2 11h17.6"/>`,
    ritmo: `<path d="M5.2 5h13.6l-1.6 14.2H6.8Z"/><path ${a} d="M5.2 5h13.6"/><path d="M7 12.4l5 6.4 5-6.4M7 12.4h10"/>`,
    instrumento: `<path d="M14.6 3.4C10.6 5.4 8.2 9.4 8.4 13.6c.1 2.6 1.6 4.6 3.7 5.2"/><path ${a} d="M12.6 3.6v13.2"/><circle cx="12.4" cy="17.6" r="3"/><path d="m16.4 7.4 4.4 3.6"/>`,
    menu: `<path d="M4 6.8h16"/><path ${a} d="M4 12h16"/><path d="M4 17.2h16"/>`,
    busca: `<circle cx="10.8" cy="10.8" r="6.6"/><path ${a} d="m15.8 15.8 4.8 4.8"/>`,
    sino: `<path d="M6.2 15.8v-4.9a5.8 5.8 0 1 1 11.6 0v4.9l1.4 2.8H4.8Z"/><circle ${cheio} cx="12" cy="20.9" r="1.15"/>`,
    notificacoes: `<path d="M6.2 15.8v-4.9a5.8 5.8 0 1 1 11.6 0v4.9l1.4 2.8H4.8Z"/><circle cx="12" cy="20.9" r=".7"/><circle ${cheio} cx="18.6" cy="5.2" r="2.1"/>`,
    // Play/pausa preenchidos (v0.45): o triângulo só no acento
    // terracota sumia sobre o botão terracota — ele relatou o
    // botão do mixer sem aparecer. Cheio em currentColor.
    tocar: `<path class="icone-cheio" d="M8.2 4.8v14.4L19.4 12Z"/>`,
    pausar: `<rect class="icone-cheio" x="6.6" y="5" width="3.6" height="14" rx="1"/><rect class="icone-cheio" x="13.8" y="5" width="3.6" height="14" rx="1"/>`,
    parar: `<rect ${a} x="6" y="6" width="12" height="12"/>`,
    gravar: `<circle cx="12" cy="12" r="8.6"/><circle ${cheio} cx="12" cy="12" r="3.6"/>`,
    compartilhar: `<circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="5" r="2.6"/><circle cx="18" cy="19" r="2.6"/><path ${a} d="m8.3 10.7 7.4-4.4M8.3 13.3l7.4 4.4"/>`,
    baixar: `<path ${a} d="M12 3.8v10.6M7.2 9.8 12 14.6l4.8-4.8"/><path d="M4.6 15.4v4.8h14.8v-4.8"/>`,
    exportar: null,
    engrenagem: `<circle ${a} cx="12" cy="12" r="3.4"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>`,
    ajuda: `<path d="M9.4 9.2A2.8 2.8 0 1 1 12.2 12l-.2 1.8"/><circle ${cheio} cx="12" cy="17.2" r="1.15"/>`,
    info: `<circle cx="12" cy="12" r="8.8"/><path d="M12 11.2v5.4"/><circle ${cheio} cx="12" cy="7.8" r="1.1"/>`,
    documento: `<path d="M7 3.2h6.8L18 7.4v13.4H7Z"/><path d="M13.8 3.2v4.2H18M9.8 11.4h4.6"/><path ${a} d="M9.8 15h4.6"/><path d="M9.8 18.2h3"/>`,
    voltar: `<path d="M14.6 4.8 7.4 12l7.2 7.2"/><path ${a} d="M7.6 12h12.6"/>`,
    fechar: `<path d="m6 6 12 12"/><path ${a} d="M18 6 6 18"/>`,
    lapis: `<path d="M4.2 19.8l1.1-4.2L16.4 4.5a2.1 2.1 0 0 1 3 3L8.4 18.6l-4.2 1.2Z"/><path ${a} d="m14.6 6.3 2.9 2.9"/><path d="M3.6 21h16.8"/>`,
    renomear: `<path d="M4.6 19.2 15.8 5.4a1.9 1.9 0 0 1 2.7 2.6L8 19.4l-3.8.6Z"/><path ${a} d="M3.8 21h13.4"/>`,
    lixeira: `<path ${a} d="M3.8 6.8h16.4"/><path d="M9.4 6.8V4.4h5.2v2.4M6 6.8l1.1 13.4h9.8L18 6.8M10.2 10.6v6M13.8 10.6v6"/>`,
    som: `<path d="M4 9.6v4.8h3.4L13 18.8V5.2L7.4 9.6Z"/><path ${a} d="M16 9.6c1.1 1.5 1.1 3.3 0 4.8"/><path d="M18.4 7.2c2 2.7 2 6.9 0 9.6"/>`,
    mudo: `<path d="M4 9.6v4.8h3.4L13 18.8V5.2L7.4 9.6Z"/><path ${a} d="m16 9.6 4.8 4.8M20.8 9.6 16 14.4"/>`,
    // Ações do painel (v0.54, pedido dele: ícones mais bonitos):
    // câmera com ponto de gravação terracota e ondas de som;
    // nota musical saindo para a bandeja de exportação.
    "gravar-video": `<rect x="2.6" y="6.2" width="13.8" height="11.6" rx="2.4"/><path d="m16.4 10.4 5-3v9.2l-5-3"/><circle ${cheio} cx="7.4" cy="10.2" r="1.5"/><path ${a} d="M11.6 14.6c.8-1 .8-3.2 0-4.2"/><path d="M13.8 15.8c1.4-1.7 1.4-5.9 0-7.6"/>`,
    "exportar-audio": `<path d="M14.6 3.4v9.2"/><path ${a} d="m10.8 7 3.8-3.6L18.4 7"/><path d="M9.2 12.6v3.2"/><circle cx="6.6" cy="17.4" r="2.7"/><path d="M3.4 21h17.2"/>`,
    video: `<rect x="3" y="6.6" width="13.4" height="11.6" rx="1.8"/><circle ${a} cx="9.7" cy="12.4" r="3.2"/><path d="m16.4 10.6 4.8-2.8v8.4l-4.8-2.8"/>`,
    camera: null,
    microfone: `<rect x="9.2" y="3.2" width="5.6" height="10.4" rx="2.4"/><path d="M5.8 11.4a6.2 6.2 0 0 0 12.4 0"/><path ${a} d="M12 17.6v3M8.6 20.8h6.8"/>`,
    lista: `<path d="M8.6 6h11.8M8.6 12h11.8M8.6 18h11.8"/><circle cx="4.4" cy="6" r="1.05"/><circle ${cheio} cx="4.4" cy="12" r="1.05"/><circle cx="4.4" cy="18" r="1.05"/>`,
    grade: `<rect x="3.6" y="3.6" width="7.4" height="7.4" rx="1.4"/><rect ${a} x="13" y="3.6" width="7.4" height="7.4" rx="1.4"/><rect x="3.6" y="13" width="7.4" height="7.4" rx="1.4"/><rect x="13" y="13" width="7.4" height="7.4" rx="1.4"/>`,
    slide: `<rect x="7" y="5" width="13" height="14" rx="1.8"/><path ${a} d="M4 8.4v7.2"/>`,
    historico: `<circle cx="12" cy="12" r="8.6"/><path ${a} d="M12 7.4V12l3.2 2"/>`,
  };
  desenhos.favoritos = desenhos.coracao;
  desenhos.exportar = desenhos.baixar;
  desenhos.camera = desenhos.video;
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
