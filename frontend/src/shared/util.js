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
