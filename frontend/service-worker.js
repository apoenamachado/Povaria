// Service worker do Povaria — offline-first.
//
// Estratégia:
//   app shell (HTML, CSS, JS, ícone)  cache-first, cache versionado
//   mídias já baixadas (/api/pacote/midia/...)  cache-first, cache próprio
//   catálogo (/api/pacote/catalogo.json)        cache-first (a cópia de
//                                               trabalho mora no IndexedDB)
//   versão/manifesto (/api/pacote/versao/, manifesto.json)
//                                               rede sempre: é a única
//                                               forma de saber se há pacote
//                                               novo; sem rede, responde 503
//                                               e o app segue com o local
//   pedidos com cache: "no-store"/"reload" (download/atualização do
//   pacote)                                     rede sempre, sem gravar
//                                               por cima do cache
//
// O cache de mídias (povaria-midia-v1, mesmo nome de src/shared/config.js)
// nunca é apagado aqui: ele guarda os áudios e imagens baixados pelo botão
// "Navegar offline" e é o que evita tráfego repetido. Só os caches de app
// shell antigos são limpos na ativação.

const VERSAO_SHELL = "v1";
const CACHE_SHELL = `povaria-shell-${VERSAO_SHELL}`;
const CACHE_MIDIA = "povaria-midia-v1";
const CACHE_DADOS = "povaria-dados-v1";

const ARQUIVOS_SHELL = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icons/icon.svg",
  "./src/main.js",
  "./vendor/lame.min.js",
  "./src/shared/config.js",
  "./src/shared/db.js",
  "./src/shared/pacote.js",
  "./src/shared/util.js",
  "./src/shared/styles.css",
  "./src/modules/catalogo/catalogo.js",
  "./src/modules/ritmo/ritmo.js",
  "./src/modules/player/player.js",
  "./src/modules/fichas/fichas.js",
];

self.addEventListener("install", (evento) => {
  evento.waitUntil(
    caches
      .open(CACHE_SHELL)
      .then((cache) => cache.addAll(ARQUIVOS_SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (evento) => {
  evento.waitUntil(
    caches
      .keys()
      .then((nomes) =>
        Promise.all(
          nomes
            .filter(
              (nome) =>
                nome.startsWith("povaria-shell-") && nome !== CACHE_SHELL,
            )
            .map((nome) => caches.delete(nome)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

function ehPacote(url) {
  return url.pathname.includes("/api/pacote/");
}

function ehVerificacaoDeVersao(url) {
  return (
    url.pathname.endsWith("/api/pacote/versao/") ||
    url.pathname.endsWith("/api/pacote/manifesto.json")
  );
}

function ehMidia(url) {
  return url.pathname.includes("/api/pacote/midia/");
}

function ehCatalogo(url) {
  return url.pathname.endsWith("/api/pacote/catalogo.json");
}

// Responde a pedidos Range (busca dentro do áudio) a partir da cópia em
// cache, fatiando o conteúdo — alguns navegadores exigem 206 para tocar.
async function respostaComRange(resposta, cabecalhoRange) {
  const correspondencia = /bytes=(\d*)-(\d*)/.exec(cabecalhoRange || "");
  if (!correspondencia) return resposta;
  const blob = await resposta.blob();
  const total = blob.size;
  let inicio = correspondencia[1] ? Number(correspondencia[1]) : 0;
  let fim = correspondencia[2] ? Number(correspondencia[2]) : total - 1;
  if (!correspondencia[1] && correspondencia[2]) {
    inicio = Math.max(0, total - Number(correspondencia[2]));
    fim = total - 1;
  }
  fim = Math.min(fim, total - 1);
  if (inicio > fim || inicio >= total) {
    return new Response(null, {
      status: 416,
      headers: { "Content-Range": `bytes */${total}` },
    });
  }
  const fatia = blob.slice(inicio, fim + 1, blob.type);
  return new Response(fatia, {
    status: 206,
    headers: {
      "Content-Type": blob.type || "application/octet-stream",
      "Content-Length": String(fatia.size),
      "Content-Range": `bytes ${inicio}-${fim}/${total}`,
      "Accept-Ranges": "bytes",
    },
  });
}

async function cacheFirst(pedido, nomeCache) {
  const cache = await caches.open(nomeCache);
  // A chave é a URL sem o cabeçalho Range: um arquivo só por mídia.
  const chave = new Request(pedido.url, { method: "GET" });
  const emCache = await cache.match(chave);
  if (emCache) {
    const range = pedido.headers.get("range");
    return range ? respostaComRange(emCache, range) : emCache;
  }
  const resposta = await fetch(pedido);
  if (resposta.ok && pedido.method === "GET" && !pedido.headers.get("range")) {
    // Guarda uma cópia: mídia ouvida/vista no modo online já fica no
    // aparelho e não é baixada de novo ao ativar o offline.
    await cache.put(chave, resposta.clone());
  }
  return resposta;
}

self.addEventListener("fetch", (evento) => {
  const pedido = evento.request;
  if (pedido.method !== "GET") return;

  const url = new URL(pedido.url);

  // Download/atualização explícita do pacote: rede, sem interferência.
  if (pedido.cache === "no-store" || pedido.cache === "reload") return;

  // Verificação de versão: rede ou nada (nunca uma resposta velha).
  if (ehVerificacaoDeVersao(url)) {
    evento.respondWith(
      fetch(pedido).catch(
        () =>
          new Response(
            JSON.stringify({ erro: "sem conexão para verificar a versão" }),
            {
              status: 503,
              headers: { "Content-Type": "application/json" },
            },
          ),
      ),
    );
    return;
  }

  if (ehMidia(url)) {
    evento.respondWith(cacheFirst(pedido, CACHE_MIDIA));
    return;
  }

  if (ehCatalogo(url)) {
    evento.respondWith(cacheFirst(pedido, CACHE_DADOS));
    return;
  }

  // Restante do pacote (ex.: pacote.zip): direto da rede.
  if (ehPacote(url)) return;

  // Navegação: app shell do cache; sem cache, tenta a rede.
  if (pedido.mode === "navigate") {
    evento.respondWith(
      caches
        .match("./index.html", { ignoreSearch: true })
        .then((emCache) => emCache || fetch(pedido)),
    );
    return;
  }

  // Demais arquivos do próprio site: cache-first com preenchimento.
  if (url.origin === self.location.origin) {
    evento.respondWith(cacheFirst(pedido, CACHE_SHELL));
  }
});
