// Utilidades pequenas e puras, compartilhadas pelos módulos.

export function esc(valor) {
  return String(valor ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function formatarBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  const unidades = ["KB", "MB", "GB"];
  let valor = n / 1024;
  let i = 0;
  while (valor >= 1024 && i < unidades.length - 1) {
    valor /= 1024;
    i += 1;
  }
  return `${valor.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} ${unidades[i]}`;
}

export function formatarData(iso) {
  if (!iso) return "data desconhecida";
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return String(iso);
  return data.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

// Normaliza um caminho de mídia vindo do catálogo/manifesto para a forma
// canônica "midia/<...>", que é como o pacote o serve em
// /api/pacote/midia/<caminho> e como ele é chaveado no Cache Storage.
// Aceita "midia/ritmos/capa.jpg", "/midia/ritmos/capa.jpg",
// "ritmos/capa.jpg" e URLs absolutas do próprio pacote.
export function normalizarCaminhoMidia(caminho) {
  if (!caminho || typeof caminho !== "string") return null;
  let c = caminho.trim();
  if (!c) return null;
  const marcador = "/api/pacote/";
  const pos = c.indexOf(marcador);
  if (pos >= 0) c = c.slice(pos + marcador.length);
  c = c.replace(/^\/+/, "");
  if (!c.startsWith("midia/")) c = `midia/${c}`;
  return c;
}

// Referências do catálogo são por slug, mas aceitamos também objeto
// embutido ({slug: "..."}) e id numérico, para não quebrar se o formato
// do pacote mudar um pouco.
export function slugDe(referencia) {
  if (referencia == null) return null;
  if (typeof referencia === "string" || typeof referencia === "number") {
    return String(referencia);
  }
  return referencia.slug != null ? String(referencia.slug) : null;
}

export function lista(valor) {
  return Array.isArray(valor) ? valor : [];
}

export function porSlug(itens) {
  const mapa = new Map();
  for (const item of lista(itens)) {
    if (item && item.slug != null) mapa.set(String(item.slug), item);
  }
  return mapa;
}

// ---------------------------------------------------------------------------
// Ritmo -> Variação -> Loop (v0.17)
//
// Um ritmo (capoeira, jongo) tem variações/toques (Toque Angola,
// Toque Iúna, Jongo Paulista); cada variação tem seu loop (stems,
// BPM). Catálogo: catalogo.variacoes = [{slug, ritmo, nome,
// descricao, historia, ordem, exemplo}] e loop.variacao = slug da
// variação. Catálogo antigo, sem variações, continua funcionando:
// cada loop vira uma variação implícita com o nome que já tinha.
// ---------------------------------------------------------------------------

export function variacoesDoRitmo(catalogo, ritmoSlug) {
  const declaradas = lista(catalogo?.variacoes)
    .filter((v) => slugDe(v.ritmo) === ritmoSlug)
    .sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0));
  if (declaradas.length) return declaradas;
  // Sem cadastro de variações: uma variação implícita por loop.
  return lista(catalogo?.loops)
    .filter((loop) => slugDe(loop.ritmo) === ritmoSlug)
    .sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0))
    .map((loop) => ({
      slug: slugDe(loop.variacao) || loop.slug,
      ritmo: ritmoSlug,
      nome: loop.titulo || "Toque de referência",
      descricao: "",
      historia: "",
      ordem: loop.ordem ?? 0,
      implicita: true,
    }));
}

export function loopDaVariacao(catalogo, variacao) {
  if (!variacao) return null;
  const loops = lista(catalogo?.loops)
    .filter((loop) => slugDe(loop.ritmo) === slugDe(variacao.ritmo))
    .sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0));
  return (
    loops.find((loop) => slugDe(loop.variacao) === variacao.slug) ||
    loops.find((loop) => loop.slug === variacao.slug) ||
    null
  );
}

// Variação de um loop (para instrumento, busca e listas).
export function variacaoDoLoop(catalogo, loop) {
  if (!loop) return null;
  const ritmoSlug = slugDe(loop.ritmo);
  return (
    variacoesDoRitmo(catalogo, ritmoSlug).find(
      (v) => v.slug === slugDe(loop.variacao) || v.slug === loop.slug,
    ) || null
  );
}

// Instrumento só aparece publicamente se toca em algum Ritmo
// (v0.52, regra dele): cadastrado sem stem em loop de variação
// alcançável de um ritmo existente não entra na lista de
// Instrumentos, na busca, no detalhe direto nem na Loja — o
// cadastro continua existindo (admin/importação/exportação
// mantêm) e ele volta a aparecer sozinho quando entrar num
// ritmo/variação. A relação é stem -> loop -> variação -> ritmo.
export function slugsInstrumentosEmRitmos(catalogo) {
  const ritmos = porSlug(catalogo?.ritmos);
  const loops = porSlug(catalogo?.loops);
  const variacoesPorRitmo = new Map();
  const slugs = new Set();
  for (const stem of lista(catalogo?.stems)) {
    const loop = loops.get(slugDe(stem.loop));
    const ritmoSlug = slugDe(loop?.ritmo);
    if (!loop || !ritmos.has(ritmoSlug)) continue;
    if (!variacoesPorRitmo.has(ritmoSlug)) {
      variacoesPorRitmo.set(
        ritmoSlug,
        new Set(variacoesDoRitmo(catalogo, ritmoSlug).map((v) => v.slug)),
      );
    }
    const variacoes = variacoesPorRitmo.get(ritmoSlug);
    if (!variacoes.has(slugDe(loop.variacao)) && !variacoes.has(loop.slug)) {
      continue;
    }
    const instrumentoSlug = slugDe(stem.instrumento);
    if (instrumentoSlug) slugs.add(instrumentoSlug);
  }
  return slugs;
}

export function instrumentosVisiveis(catalogo) {
  const emRitmos = slugsInstrumentosEmRitmos(catalogo);
  return lista(catalogo?.instrumentos).filter((instrumento) =>
    emRitmos.has(instrumento.slug));
}

export function instrumentoVisivel(catalogo, slug) {
  return slugsInstrumentosEmRitmos(catalogo).has(slug);
}

// ---------------------------------------------------------------------------
// Estado do loop em execução (v0.32): o player registra aqui, por
// loop, se está tocando e em que ciclo está (contador total de
// ciclos completos + ciclo atual). O detalhe do instrumento lê
// daqui para o quadro "Sobre o loop" — sem inventar: loop que
// nunca tocou nesta abertura simplesmente não tem estado.
// ---------------------------------------------------------------------------

const estadosLoop = new Map();

export function registrarEstadoLoop(estado) {
  if (!estado?.loop) return;
  estadosLoop.set(String(estado.loop), { ...estado });
}

export function obterEstadoLoop(loopSlug) {
  return estadosLoop.get(String(loopSlug)) || null;
}
