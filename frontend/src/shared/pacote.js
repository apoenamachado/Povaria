// Pacote offline do Povaria: baixar, atualizar só o que mudou e ler do local.
//
// Contrato com o backend (pacote consolidado):
//   GET /api/pacote/versao/        manifesto JSON (versao, gerado_em,
//                                  contagens, tamanho_total, arquivos de
//                                  mídia com caminho/tamanho/sha256, urls)
//   GET /api/pacote/catalogo.json  catálogo único (ritmos, loops,
//                                  instrumentos, stems, pessoas, grupos,
//                                  professores, espacos; referências por
//                                  slug; mídias em caminhos "midia/...")
//   GET /api/pacote/manifesto.json mesmo manifesto, como arquivo
//   GET /api/pacote/pacote.zip     pacote inteiro (não usado aqui: baixar
//                                  arquivo a arquivo é o que permite a
//                                  atualização incremental)
//   GET /api/pacote/midia/<caminho> cada áudio/imagem
//
// Regra central: mídia cujo sha256 já está no aparelho NÃO é baixada de
// novo. A comparação é pelo hash do manifesto, conferida também contra o
// Cache Storage — assim nem uma atualização interrompida no meio faz o
// app rebaixar o que já chegou.
//
// Onde cada coisa mora:
//   catálogo + manifesto local + estado -> IndexedDB (db.js)
//   áudios e imagens                    -> Cache Storage (CACHE_MIDIA),
//                                          o mesmo cache do service worker
// Leitura é sempre primeiro do local; rede só para verificar versão nova
// e baixar o que mudou.

import { CACHE_MIDIA, URL_CATALOGO, URL_MIDIA, URL_VERSAO } from "./config.js";
import { midiaImportada } from "../modules/desenvolvedor/desenvolvedor.js";
import { db } from "./db.js";
import { lista, normalizarCaminhoMidia, slugDe } from "./util.js";

const CHAVE_CATALOGO = "catalogo";
const CHAVE_MANIFESTO = "manifesto";
const CHAVE_ESTADO = "estado";
const CHAVE_ESPELHO = "povaria:offlineAtivo";

// ---------------------------------------------------------------------------
// Manifesto: normalização e diff (funções puras, testadas em testes/)
// ---------------------------------------------------------------------------

export function normalizarManifesto(bruto) {
  if (!bruto || typeof bruto !== "object") return null;
  const arquivosBrutos =
    bruto.arquivos || bruto.midias || bruto.arquivos_midia || [];
  const arquivos = [];
  for (const arquivo of lista(arquivosBrutos)) {
    const caminho = normalizarCaminhoMidia(arquivo?.caminho || arquivo?.path);
    if (!caminho) continue;
    arquivos.push({
      caminho,
      tamanho: Number(arquivo.tamanho ?? arquivo.size) || 0,
      sha256: arquivo.sha256 ? String(arquivo.sha256).toLowerCase() : null,
    });
  }
  return {
    versao: bruto.versao != null ? String(bruto.versao) : null,
    gerado_em: bruto.gerado_em || bruto.geradoEm || null,
    contagens: bruto.contagens || {},
    tamanho_total:
      Number(bruto.tamanho_total) ||
      arquivos.reduce((soma, a) => soma + a.tamanho, 0),
    arquivos,
    urls: bruto.urls || {},
  };
}

// Compara o manifesto local (o que está baixado) com o remoto (o que o
// pacote novo tem), restrito aos caminhos desejados (seleção de ritmos;
// null = pacote inteiro).
//
// Retorna:
//   baixar  arquivos desejados ausentes localmente ou com sha256 diferente
//   manter  arquivos desejados já presentes com o mesmo sha256
//   remover arquivos locais que saíram do pacote ou da seleção
export function diffManifestos(local, remoto, caminhosDesejados = null) {
  const desejados = caminhosDesejados ? new Set(caminhosDesejados) : null;
  const locais = new Map(
    lista(local?.arquivos).map((a) => [a.caminho, a]),
  );
  const baixar = [];
  const manter = [];
  for (const arquivo of lista(remoto?.arquivos)) {
    if (desejados && !desejados.has(arquivo.caminho)) continue;
    const atual = locais.get(arquivo.caminho);
    if (atual && arquivo.sha256 && atual.sha256 === arquivo.sha256) {
      manter.push(arquivo);
    } else {
      baixar.push(arquivo);
    }
  }
  const noPacoteNovo = new Set(
    lista(remoto?.arquivos)
      .filter((a) => !desejados || desejados.has(a.caminho))
      .map((a) => a.caminho),
  );
  const remover = lista(local?.arquivos).filter(
    (a) => !noPacoteNovo.has(a.caminho),
  );
  const somar = (itens) => itens.reduce((s, a) => s + (a.tamanho || 0), 0);
  return {
    baixar,
    manter,
    remover,
    bytesBaixar: somar(baixar),
    bytesManter: somar(manter),
    bytesRemover: somar(remover),
  };
}

// Refinamento do diff com a realidade do Cache Storage: `hashesNoCache` é
// um Map caminho -> sha256 do que está de fato guardado (ou null se o
// arquivo não está lá). Arquivo já em cache com o hash certo sai da lista
// de download mesmo se o manifesto local estiver desatualizado (download
// anterior interrompido, cache limpo pelo sistema, etc.).
export function planejarDownload(local, remoto, caminhosDesejados, hashesNoCache) {
  const diff = diffManifestos(local, remoto, caminhosDesejados);
  const baixar = [];
  const manter = [...diff.manter];
  for (const arquivo of diff.baixar) {
    if (arquivo.sha256 && hashesNoCache?.get(arquivo.caminho) === arquivo.sha256) {
      manter.push(arquivo);
    } else {
      baixar.push(arquivo);
    }
  }
  // E o inverso: o manifesto diz que tem, mas o cache perdeu (limpeza do
  // sistema operacional). Nesse caso baixa de novo só esse arquivo.
  const baixarFinal = [...baixar];
  const manterFinal = [];
  for (const arquivo of manter) {
    if (hashesNoCache && !hashesNoCache.has(arquivo.caminho)) {
      baixarFinal.push(arquivo);
    } else {
      manterFinal.push(arquivo);
    }
  }
  const somar = (itens) => itens.reduce((s, a) => s + (a.tamanho || 0), 0);
  return {
    baixar: baixarFinal,
    manter: manterFinal,
    remover: diff.remover,
    bytesBaixar: somar(baixarFinal),
    bytesManter: somar(manterFinal),
    bytesRemover: diff.bytesRemover,
  };
}

// Quais mídias pertencem aos ritmos selecionados (null = todas as do
// catálogo). Cobre capa do ritmo, áudios dos loops e stems, e imagens dos
// instrumentos, mestres, grupos, professores e espaços ligados ao ritmo.
export function midiasDoCatalogo(catalogo, slugsSelecionados = null) {
  const caminhos = new Set();
  if (!catalogo) return caminhos;
  const selecionados = slugsSelecionados ? new Set(slugsSelecionados) : null;
  const ritmoVale = (slug) => !selecionados || selecionados.has(slug);
  const juntar = (valor) => {
    const caminho = normalizarCaminhoMidia(valor);
    if (caminho) caminhos.add(caminho);
  };

  const ritmos = lista(catalogo.ritmos).filter((r) => ritmoVale(r.slug));
  const slugsRitmos = new Set(ritmos.map((r) => r.slug));
  for (const ritmo of ritmos) juntar(ritmo.imagem_capa || ritmo.imagem);

  const loops = lista(catalogo.loops).filter((l) =>
    slugsRitmos.has(slugDe(l.ritmo)),
  );
  const slugsLoops = new Set(loops.map((l) => l.slug));
  for (const loop of loops) juntar(loop.audio_referencia || loop.audio);

  const stems = lista(catalogo.stems || catalogo.instrumentos_do_loop).filter(
    (s) => slugsLoops.has(slugDe(s.loop)),
  );
  const slugsInstrumentos = new Set();
  for (const stem of stems) {
    juntar(stem.audio_stem || stem.audio);
    const instrumento = slugDe(stem.instrumento);
    if (instrumento) slugsInstrumentos.add(instrumento);
  }
  for (const instrumento of lista(catalogo.instrumentos)) {
    if (slugsInstrumentos.has(instrumento.slug)) juntar(instrumento.imagem);
  }

  for (const colecao of ["pessoas", "grupos", "professores", "espacos"]) {
    for (const ficha of lista(catalogo[colecao])) {
      const ligados = lista(ficha.ritmos).map(slugDe);
      // Ficha sem ritmo declarado entra sempre (não dá para saber a quem
      // pertence; imagem é leve perto do áudio).
      if (!ligados.length || ligados.some((s) => slugsRitmos.has(s))) {
        juntar(ficha.imagem);
      }
    }
  }
  return caminhos;
}

// ---------------------------------------------------------------------------
// Estado local (IndexedDB + espelho em localStorage para a abertura)
// ---------------------------------------------------------------------------

export async function lerEstado() {
  return (await db.obter(CHAVE_ESTADO)) || null;
}

export async function lerCatalogoLocal() {
  return (await db.obter(CHAVE_CATALOGO)) || null;
}

export async function lerManifestoLocal() {
  return (await db.obter(CHAVE_MANIFESTO)) || null;
}

async function guardarEstado(estado) {
  await db.guardar(CHAVE_ESTADO, estado);
  try {
    localStorage.setItem(CHAVE_ESPELHO, estado?.offlineAtivo ? "1" : "0");
  } catch {
    // Sem localStorage o IndexedDB continua sendo a fonte da verdade.
  }
  return estado;
}

// Leitura síncrona e aproximada, só para pintar o selo "Offline" já na
// abertura, antes do IndexedDB responder.
export function offlineAtivoEspelhado() {
  try {
    return localStorage.getItem(CHAVE_ESPELHO) === "1";
  } catch {
    return false;
  }
}

// Desativar NÃO apaga nada: o pacote continua no aparelho e reativar é
// instantâneo, sem baixar de novo.
export async function definirOfflineAtivo(ativo) {
  const estado = (await lerEstado()) || {};
  estado.offlineAtivo = Boolean(ativo);
  return guardarEstado(estado);
}

// ---------------------------------------------------------------------------
// Cache Storage de mídias
// ---------------------------------------------------------------------------

// Cache Storage nem sempre existe (WebView em file://, contexto não
// seguro). Sem ele, as mídias ficam no IndexedDB, com a mesma interface
// mínima (match/put/delete) — o modo offline funciona igual.
function cacheMidiaFallback() {
  const chave = (url) => `midia-cache:${url}`;
  return {
    async match(url) {
      const guardado = await db.obter(chave(url));
      if (!guardado?.blob) return undefined;
      return new Response(guardado.blob, {
        headers: {
          "Content-Type": guardado.tipo || "application/octet-stream",
          ...(guardado.sha256 ? { "X-Povaria-Sha256": guardado.sha256 } : {}),
        },
      });
    },
    async put(url, resposta) {
      const blob = await resposta.clone().blob();
      await db.guardar(chave(url), {
        blob,
        tipo: resposta.headers.get("content-type") || blob.type,
        sha256: resposta.headers.get("x-povaria-sha256") || null,
      });
    },
    async delete(url) {
      await db.apagar(chave(url));
      return true;
    },
  };
}

async function cacheMidia() {
  if (typeof caches !== "undefined") {
    try {
      return await caches.open(CACHE_MIDIA);
    } catch {
      // Cai para o fallback abaixo.
    }
  }
  return cacheMidiaFallback();
}

export async function respostaMidiaEmCache(caminho) {
  const normalizado = normalizarCaminhoMidia(caminho);
  if (!normalizado) return null;
  const cache = await cacheMidia();
  return (await cache.match(URL_MIDIA(normalizado))) || null;
}

export async function midiaEstaBaixada(caminho) {
  return Boolean(await respostaMidiaEmCache(caminho));
}

async function sha256Hex(blob) {
  if (!globalThis.crypto?.subtle) return null;
  const resumo = await crypto.subtle.digest(
    "SHA-256",
    await blob.arrayBuffer(),
  );
  return [...new Uint8Array(resumo)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

// Map caminho -> sha256 do que está realmente no Cache Storage, para os
// caminhos pedidos. O hash gravado no cabeçalho na hora do download evita
// reler o arquivo; sem cabeçalho (mídia guardada oportunisticamente pelo
// service worker no modo online), o hash é calculado do conteúdo.
async function hashesEmCache(caminhos) {
  const hashes = new Map();
  const cache = await cacheMidia();
  for (const caminho of caminhos) {
    const resposta = await cache.match(URL_MIDIA(caminho));
    if (!resposta) continue;
    const gravado = resposta.headers.get("x-povaria-sha256");
    hashes.set(
      caminho,
      gravado ? gravado.toLowerCase() : await sha256Hex(await resposta.blob()),
    );
  }
  return hashes;
}

// ---------------------------------------------------------------------------
// Rede: só verificar versão e baixar o que mudou
// ---------------------------------------------------------------------------

async function buscarJson(url, signal) {
  const resposta = await fetch(url, { cache: "no-store", signal });
  if (!resposta.ok) {
    throw new Error(`Servidor respondeu ${resposta.status} em ${url}`);
  }
  return resposta.json();
}

export async function buscarManifestoRemoto(signal) {
  return normalizarManifesto(await buscarJson(URL_VERSAO(), signal));
}

// Só o catálogo (JSON leve), sem baixar mídia. Usado na primeira abertura
// online e para montar a lista de ritmos do botão "Navegar offline".
export async function baixarCatalogo(signal) {
  const catalogo = await buscarJson(URL_CATALOGO(), signal);
  await db.guardar(CHAVE_CATALOGO, catalogo);
  return catalogo;
}

// Verifica se há versão nova sem baixar mídia nenhuma. A estimativa de
// bytes usa a seleção atual sobre o catálogo local — é aproximada se o
// pacote novo trouxer ritmos novos.
export async function verificarAtualizacao(signal) {
  const [remoto, local, catalogo, estado] = await Promise.all([
    buscarManifestoRemoto(signal),
    lerManifestoLocal(),
    lerCatalogoLocal(),
    lerEstado(),
  ]);
  const temNovaVersao = Boolean(
    remoto && (!local || remoto.versao !== local.versao),
  );
  let bytesEstimados = 0;
  let arquivosNovos = 0;
  if (temNovaVersao) {
    const desejados = estado?.ritmosSelecionados
      ? midiasDoCatalogo(catalogo, estado.ritmosSelecionados)
      : null;
    const diff = diffManifestos(local, remoto, desejados);
    bytesEstimados = diff.bytesBaixar;
    arquivosNovos = diff.baixar.length;
  }
  return {
    temNovaVersao,
    versaoLocal: local?.versao ?? null,
    versaoRemota: remoto?.versao ?? null,
    geradoEm: remoto?.gerado_em ?? null,
    bytesEstimados,
    arquivosNovos,
  };
}

async function baixarArquivo(arquivo, { signal, aoProgredirBytes }) {
  const resposta = await fetch(URL_MIDIA(arquivo.caminho), {
    cache: "no-store",
    signal,
  });
  if (!resposta.ok) {
    throw new Error(
      `Servidor respondeu ${resposta.status} ao baixar ${arquivo.caminho}`,
    );
  }
  let blob;
  if (resposta.body?.getReader) {
    const leitor = resposta.body.getReader();
    const partes = [];
    for (;;) {
      const { done, value } = await leitor.read();
      if (done) break;
      partes.push(value);
      aoProgredirBytes?.(value.byteLength);
    }
    blob = new Blob(partes, {
      type: resposta.headers.get("content-type") || "application/octet-stream",
    });
  } else {
    blob = await resposta.blob();
    aoProgredirBytes?.(blob.size);
  }

  // Confere a integridade antes de guardar: arquivo corrompido não entra
  // no cache (senão o hash "certo" no manifesto esconderia o problema).
  if (arquivo.sha256) {
    const hash = await sha256Hex(blob);
    if (hash && hash !== arquivo.sha256) {
      throw new Error(`Arquivo ${arquivo.caminho} chegou corrompido (hash não confere).`);
    }
  }

  const cache = await cacheMidia();
  await cache.put(
    URL_MIDIA(arquivo.caminho),
    new Response(blob, {
      headers: {
        "Content-Type": blob.type || "application/octet-stream",
        "Content-Length": String(blob.size),
        ...(arquivo.sha256
          ? { "X-Povaria-Sha256": arquivo.sha256 }
          : {}),
      },
    }),
  );
}

// Baixa/atualiza o pacote e ativa o modo offline.
//
//   ritmosSelecionados: array de slugs, ou null para todos os ritmos.
//   onProgress({fase, arquivoAtual, arquivosFeitos, arquivosTotal,
//               bytesFeitos, bytesTotal})
//   signal: AbortSignal para cancelar (o que já baixou fica guardado e
//           não é baixado de novo na próxima tentativa).
export async function baixarPacote({
  ritmosSelecionados = null,
  onProgress = () => {},
  signal,
} = {}) {
  onProgress({ fase: "verificando" });
  const [remoto, local, catalogoLocal] = await Promise.all([
    buscarManifestoRemoto(signal),
    lerManifestoLocal(),
    lerCatalogoLocal(),
  ]);
  if (!remoto) throw new Error("Manifesto do pacote veio vazio.");

  // Catálogo só é rebaixado se a versão mudou (ou se ainda não temos um).
  let catalogo = catalogoLocal;
  if (!catalogo || local?.versao !== remoto.versao) {
    onProgress({ fase: "catalogo" });
    catalogo = await baixarCatalogo(signal);
  }

  const desejados = ritmosSelecionados
    ? midiasDoCatalogo(catalogo, ritmosSelecionados)
    : null;
  const caminhosParaConferir = new Set([
    ...lista(remoto.arquivos).map((a) => a.caminho),
    ...lista(local?.arquivos).map((a) => a.caminho),
  ]);
  const hashes = await hashesEmCache(caminhosParaConferir);
  const plano = planejarDownload(local, remoto, desejados, hashes);

  const arquivosTotal = plano.baixar.length;
  const bytesTotal = plano.bytesBaixar;
  let arquivosFeitos = 0;
  let bytesFeitos = 0;
  onProgress({
    fase: "baixando",
    arquivoAtual: null,
    arquivosFeitos,
    arquivosTotal,
    bytesFeitos,
    bytesTotal,
  });

  // Sequencial de propósito: progresso legível no celular e sem abrir
  // dezenas de conexões de áudio ao mesmo tempo.
  for (const arquivo of plano.baixar) {
    if (signal?.aborted) {
      throw new DOMException("Download cancelado.", "AbortError");
    }
    const bytesAntes = bytesFeitos;
    await baixarArquivo(arquivo, {
      signal,
      aoProgredirBytes: (n) => {
        bytesFeitos += n;
        onProgress({
          fase: "baixando",
          arquivoAtual: arquivo.caminho,
          arquivosFeitos,
          arquivosTotal,
          bytesFeitos,
          bytesTotal,
        });
      },
    });
    // Se o servidor não mandou Content-Length, o progresso por bytes pode
    // passar do total estimado; o manifesto é a referência.
    bytesFeitos = Math.max(bytesFeitos, bytesAntes + (arquivo.tamanho || 0));
    arquivosFeitos += 1;
    onProgress({
      fase: "baixando",
      arquivoAtual: arquivo.caminho,
      arquivosFeitos,
      arquivosTotal,
      bytesFeitos,
      bytesTotal,
    });
  }

  if (plano.remover.length) {
    onProgress({ fase: "removendo", arquivosTotal: plano.remover.length });
    const cache = await cacheMidia();
    for (const arquivo of plano.remover) {
      await cache.delete(URL_MIDIA(arquivo.caminho));
    }
  }

  // O manifesto local descreve o que está de fato neste aparelho (pode ser
  // um subconjunto do pacote, se a pessoa escolheu só alguns ritmos).
  const arquivosBaixados = lista(remoto.arquivos).filter(
    (a) => !desejados || desejados.has(a.caminho),
  );
  const tamanhoBaixado = arquivosBaixados.reduce(
    (s, a) => s + (a.tamanho || 0),
    0,
  );
  await db.guardar(CHAVE_MANIFESTO, {
    ...remoto,
    tamanho_total: tamanhoBaixado,
    arquivos: arquivosBaixados,
  });
  const estado = await guardarEstado({
    offlineAtivo: true,
    versao: remoto.versao,
    geradoEm: remoto.gerado_em,
    baixadoEm: new Date().toISOString(),
    tamanhoBaixado,
    totalArquivos: arquivosBaixados.length,
    ritmosSelecionados: ritmosSelecionados ? [...ritmosSelecionados] : null,
  });

  onProgress({
    fase: "concluido",
    arquivosFeitos,
    arquivosTotal,
    bytesFeitos: bytesTotal,
    bytesTotal,
    reaproveitados: plano.manter.length,
    removidos: plano.remover.length,
  });
  return { estado, catalogo, plano };
}

// ---------------------------------------------------------------------------
// Ligar mídias da tela ao que está baixado
// ---------------------------------------------------------------------------

// Elementos com data-midia="midia/..." ganham src aqui — nunca no HTML —
// para o modo offline jamais disparar rede por uma mídia não baixada:
//   - modo offline + mídia em cache  -> object URL do conteúdo local
//   - modo offline + mídia ausente   -> sem src; mostra o aviso irmão
//                                       [data-midia-aviso] e marca
//                                       data-midia-estado="ausente"
//   - modo online                    -> URL do pacote (o service worker
//                                       responde cache-first)
// Retorna as object URLs criadas, para quem renderizou revogá-las depois.
export async function aplicarMidias(raiz, { offlineAtivo }) {
  const objectUrls = [];
  const elementos = [...raiz.querySelectorAll("[data-midia]")];
  await Promise.all(
    elementos.map(async (elemento) => {
      const caminho = normalizarCaminhoMidia(elemento.dataset.midia);
      if (!caminho) return;
      const aviso = elemento.parentElement?.querySelector("[data-midia-aviso]");
      // Mídia importada no modo desenvolvedor (v0.26) vence a
      // embutida e a do pacote: é a atualização feita no aparelho.
      const importada = await midiaImportada(caminho);
      if (importada) {
        const url = URL.createObjectURL(importada);
        objectUrls.push(url);
        elemento.src = url;
        elemento.dataset.midiaEstado = "importado";
        if (aviso) aviso.hidden = true;
        return;
      }
      // Build de teste em arquivo único (APK/WebView em file://): as
      // mídias vêm embutidas como data URI em __POVARIA_MIDIAS__.
      // Sem isso, o src apontaria para /api/pacote/... — caminho que
      // não existe dentro do APK, e imagem/áudio não carregam.
      const embutida = globalThis.__POVARIA_MIDIAS__?.[caminho];
      if (embutida) {
        elemento.src = embutida;
        elemento.dataset.midiaEstado = "embutido";
        if (aviso) aviso.hidden = true;
        return;
      }
      if (!offlineAtivo) {
        elemento.src = URL_MIDIA(caminho);
        elemento.dataset.midiaEstado = "rede-ou-cache";
        if (aviso) aviso.hidden = true;
        return;
      }
      const resposta = await respostaMidiaEmCache(caminho);
      if (resposta) {
        const url = URL.createObjectURL(await resposta.blob());
        objectUrls.push(url);
        elemento.src = url;
        elemento.dataset.midiaEstado = "local";
        if (aviso) aviso.hidden = true;
      } else {
        elemento.removeAttribute("src");
        elemento.dataset.midiaEstado = "ausente";
        if (aviso) aviso.hidden = false;
      }
    }),
  );
  return objectUrls;
}
