// Modo desenvolvedor (v0.26, pedido dele): ligado/desligado
// tocando 5 vezes seguidas no nome "Apoena Machado" na tela
// Sobre. Com ele ativo aparecem, nas Configurações, a escolha de
// tema (paletas que o app já teve) e Importar Ritmo / Importar
// Variação de Ritmo; e, na Tela de Ritmo, o menu Exportar Ritmo /
// Exportar esta variação. Sem o modo, nada disso aparece.
//
// Formato do zip (manifesto.json versionado dentro do zip):
//   { formato: "povaria-ritmo" | "povaria-variacao",
//     versaoFormato: 1, exportadoEm, aplicativo: "Povaria",
//     ritmo, variacoes, loops, stems, instrumentos,
//     faixas: [{ ritmo, loop, faixa: {...metadados},
//                arquivo: "faixas/<id>.pcm" }],
//     arquivos: [{ caminho: "midia/...", papel, tamanho }] }
// As mídias vão nos caminhos do catálogo (midia/...), as faixas
// adicionadas pelo usuário como PCM Int16 intercalado.
//
// Importação: valida manifesto, arquivos e áudios ANTES de
// aplicar; ritmo/variação com o mesmo slug atualiza, novo
// adiciona; nunca apaga o que não veio no zip. O importado mora
// no IndexedDB (camada sobre o catálogo embutido/baixado) e
// sobrevive a fechar/abrir o app.

import { CACHE_MIDIA, limitarBpm, URL_MIDIA } from "../../shared/config.js";
import { db } from "../../shared/db.js";
import { lista, normalizarCaminhoMidia, slugDe } from "../../shared/util.js";
import { criarZipPovaria, lerZipPovaria } from "../../shared/zip.js";

const CHAVE_MODO_DESENVOLVEDOR = "povaria:modo-desenvolvedor";
const CHAVE_PALETA = "povaria:paleta";
const CHAVE_CATALOGO_IMPORTADO = "importado:catalogo";
// Apagar Ritmos (v0.30): marca local que suprime os ritmos da
// base (embutida no build de teste ou baixada do pacote) — o
// arquivo do app não muda, então é a marca que faz Home, Ritmos,
// busca e favoritos ficarem vazios, também ao reabrir. Importar
// um zip de ritmo traz só o importado de volta (a base continua
// suprimida); Limpar Cache apaga a marca junto com todo o resto
// e os ritmos de fábrica voltam.
const CHAVE_RITMOS_APAGADOS = "povaria:ritmos-apagados";
const prefixoMidiaImportada = (caminho) => `importado:midia:${caminho}`;

export function ritmosApagados() {
  try {
    return localStorage.getItem(CHAVE_RITMOS_APAGADOS) === "1";
  } catch {
    return false;
  }
}

export function modoDesenvolvedorAtivo() {
  try {
    return localStorage.getItem(CHAVE_MODO_DESENVOLVEDOR) === "1";
  } catch {
    return false;
  }
}

export function definirModoDesenvolvedor(ativo) {
  try {
    localStorage.setItem(CHAVE_MODO_DESENVOLVEDOR, ativo ? "1" : "0");
  } catch { /* vale só nesta abertura */ }
  return Boolean(ativo);
}

// Temas (paletas), todos em Claro/Escuro: a escolha de paleta é
// do modo desenvolvedor; Claro/Escuro continua em Aparência,
// para todo mundo. As 3 primeiras são as que o app já teve; a
// v0.27 acrescenta mais 5 (pedido dele), na identidade da terra,
// do cerrado, do rio, da festa e do ipê. `amostras` alimenta o
// thumbnail de cada tema no slide das Configurações (fundo,
// barra, destaque e texto do Claro; fundo do Escuro).
export const PALETAS_TEMA = [
  { slug: "branco-terracota", nome: "Branco e Terracota",
    amostras: { fundo: "#fbfaf7", barra: "#ffffff", destaque: "#b34700", texto: "#2b211c", escuro: "#211d1a" } },
  { slug: "terra-e-ouro", nome: "Terra e Ouro",
    amostras: { fundo: "#fff6e5", barra: "#b34700", destaque: "#e8a020", texto: "#3b1d0f", escuro: "#2a150a" } },
  { slug: "amarelo-azul-ceu", nome: "Amarelo e Azul-Céu",
    amostras: { fundo: "#fff8dc", barra: "#ffc400", destaque: "#1d7fb8", texto: "#21303c", escuro: "#10222f" } },
  { slug: "verde-cerrado", nome: "Verde Cerrado",
    amostras: { fundo: "#f4f6ec", barra: "#46632c", destaque: "#5d7d35", texto: "#26331b", escuro: "#1a2413" } },
  { slug: "noite-do-rio", nome: "Noite do Rio",
    amostras: { fundo: "#eef4f7", barra: "#14425c", destaque: "#1b6a8f", texto: "#17303f", escuro: "#0c1e2a" } },
  { slug: "festa-colorida", nome: "Festa Colorida",
    amostras: { fundo: "#fff4ec", barra: "#c22e6d", destaque: "#d63d2f", texto: "#3a1d2b", escuro: "#2a1220" } },
  { slug: "barro-cru", nome: "Barro Cru",
    amostras: { fundo: "#f3efe9", barra: "#6f5b4a", destaque: "#8a6a4f", texto: "#38302a", escuro: "#221c17" } },
  { slug: "ipe-roxo", nome: "Ipê Roxo",
    amostras: { fundo: "#f7f2fa", barra: "#5b3a8e", destaque: "#7b4fb0", texto: "#2e2140", escuro: "#1d1429" } },
];

export function paletaAtual() {
  try {
    const salva = localStorage.getItem(CHAVE_PALETA);
    if (PALETAS_TEMA.some((p) => p.slug === salva)) return salva;
  } catch { /* padrão abaixo */ }
  return "branco-terracota";
}

export function aplicarPaleta(slug) {
  const paleta = PALETAS_TEMA.some((p) => p.slug === slug)
    ? slug
    : "branco-terracota";
  if (typeof document !== "undefined") {
    document.documentElement.dataset.paleta = paleta;
  }
  try {
    localStorage.setItem(CHAVE_PALETA, paleta);
  } catch { /* vale só nesta abertura */ }
  return paleta;
}

// ---------------------------------------------------------------------------
// Mídia importada (vence a embutida e a do pacote)
// ---------------------------------------------------------------------------

const cacheMidiaImportada = new Map();

export async function midiaImportada(caminho) {
  const normalizado = normalizarCaminhoMidia(caminho);
  if (!normalizado) return null;
  if (cacheMidiaImportada.has(normalizado)) {
    return cacheMidiaImportada.get(normalizado);
  }
  let blob = null;
  try {
    const guardado = await db.obter(prefixoMidiaImportada(normalizado));
    if (guardado?.blob) blob = guardado.blob;
  } catch { /* sem IndexedDB, sem mídia importada */ }
  cacheMidiaImportada.set(normalizado, blob);
  return blob;
}

async function guardarMidiaImportada(caminho, dados, tipo) {
  const blob = new Blob([dados], { type: tipo || "application/octet-stream" });
  await db.guardar(prefixoMidiaImportada(caminho), { blob, tipo: blob.type });
  cacheMidiaImportada.set(caminho, blob);
}

// ---------------------------------------------------------------------------
// Catálogo importado: camada sobre o catálogo base
// ---------------------------------------------------------------------------

async function lerCatalogoImportado() {
  try {
    return (await db.obter(CHAVE_CATALOGO_IMPORTADO)) || null;
  } catch {
    return null;
  }
}

// BPM 40–260 também na importação/exportação (v0.52): loop que
// chega ou sai com andamento fora da faixa é limitado (clamp)
// para a borda, sem recusar o zip por isso.
function loopsComBpmLimitado(loops) {
  return lista(loops).map((loop) => {
    if (!loop || typeof loop !== "object") return loop;
    const bruto = Number(loop.andamento_bpm);
    const limitado = limitarBpm(bruto, 100);
    return {
      ...loop,
      andamento_bpm: limitado,
      // Clamp declarado (v0.52): a Tela de Ritmo mostra que o
      // valor guardado precisou ser limitado para 40–260.
      ...(Number.isFinite(bruto) && bruto > 0 && limitado !== Math.round(bruto)
        ? { bpm_limitado: true }
        : {}),
    };
  });
}

function mesclarPorSlug(base, importados) {
  const mapa = new Map(lista(base).map((item) => [item.slug, item]));
  for (const item of lista(importados)) {
    if (item?.slug) mapa.set(item.slug, item);
  }
  return [...mapa.values()];
}

function catalogoVazio() {
  return {
    ritmos: [], variacoes: [], loops: [], stems: [],
    instrumentos: [], pessoas: [], grupos: [], professores: [],
    espacos: [], noticias: [],
  };
}

// Sem os dados de ritmo (v0.30): ritmos, variações, loops, stems
// e as fichas ligadas a ritmo (mestres, grupos, professores,
// espaços) somem; instrumentos, Loja e notícias — que não são
// dados de ritmo — continuam como estavam.
function semDadosDeRitmo(catalogo) {
  return {
    ...catalogo,
    ritmos: [], variacoes: [], loops: [], stems: [],
    pessoas: [], grupos: [], professores: [], espacos: [],
  };
}

// Aplica a camada importada sobre o catálogo base (embutido no
// build de teste ou baixado do pacote): mesmo slug atualiza, slug
// novo adiciona, o que não veio continua como estava. Stems de um
// loop importado substituem os stems antigos daquele loop.
// Com Apagar Ritmos ativo (v0.30), a base entra sem dados de
// ritmo e só o importado aparece — importar um ritmo depois de
// apagar traz aquele ritmo de volta, sem ressuscitar a fábrica.
// Sem base nenhuma mas com importado (ou ritmos apagados), o
// catálogo nasce vazio e recebe a camada: importar funciona
// também numa instalação sem catálogo baixado.
export async function aplicarCatalogoImportado(catalogoBase) {
  const importado = await lerCatalogoImportado();
  const apagados = ritmosApagados();
  if (!catalogoBase && !importado && !apagados) return catalogoBase;
  if (catalogoBase && !importado && !apagados) return catalogoBase;
  let catalogo = catalogoBase
    ? JSON.parse(JSON.stringify(catalogoBase))
    : catalogoVazio();
  if (apagados) catalogo = semDadosDeRitmo(catalogo);
  if (!importado) return catalogo;
  catalogo.ritmos = mesclarPorSlug(catalogo.ritmos, importado.ritmos);
  catalogo.variacoes = mesclarPorSlug(catalogo.variacoes, importado.variacoes);
  catalogo.loops = loopsComBpmLimitado(mesclarPorSlug(catalogo.loops, importado.loops));
  catalogo.instrumentos = mesclarPorSlug(
    catalogo.instrumentos,
    importado.instrumentos,
  );
  const loopsImportados = new Set(lista(importado.loops).map((l) => l.slug));
  if (loopsImportados.size) {
    catalogo.stems = [
      ...lista(catalogo.stems).filter(
        (stem) => !loopsImportados.has(slugDe(stem.loop)),
      ),
      ...lista(importado.stems),
    ];
  }
  return catalogo;
}

// ---------------------------------------------------------------------------
// Exportar
// ---------------------------------------------------------------------------

function tipoDoCaminho(caminho) {
  if (/\.mp3$/i.test(caminho)) return "audio/mpeg";
  if (/\.wav$/i.test(caminho)) return "audio/wav";
  if (/\.ogg$/i.test(caminho)) return "audio/ogg";
  if (/\.m4a$/i.test(caminho)) return "audio/mp4";
  if (/\.jpe?g$/i.test(caminho)) return "image/jpeg";
  if (/\.png$/i.test(caminho)) return "image/png";
  if (/\.webp$/i.test(caminho)) return "image/webp";
  return "application/octet-stream";
}

async function bytesDaMidia(caminho) {
  const importada = await midiaImportada(caminho);
  if (importada) return new Uint8Array(await importada.arrayBuffer());
  const embutida = globalThis.__POVARIA_MIDIAS__?.[caminho];
  if (embutida) {
    const bin = atob(embutida.slice(embutida.indexOf(",") + 1));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }
  const resposta = await fetch(URL_MIDIA(caminho));
  if (!resposta.ok) throw new Error(`mídia ${caminho} não encontrada`);
  return new Uint8Array(await resposta.arrayBuffer());
}

// Junta as mídias referenciadas (capa, imagens, áudios) com o
// papel de cada uma; mídia que não se acha vira aviso e a
// referência sai do manifesto (o zip continua importável).
async function juntarMidiasExportacao(referencias) {
  const arquivosZip = [];
  const arquivosManifesto = [];
  const avisos = [];
  const vistos = new Set();
  for (const { caminho, papel } of referencias) {
    const normalizado = normalizarCaminhoMidia(caminho);
    if (!normalizado || vistos.has(normalizado)) continue;
    vistos.add(normalizado);
    try {
      const dados = await bytesDaMidia(normalizado);
      arquivosZip.push({ caminho: normalizado, dados });
      arquivosManifesto.push({
        caminho: normalizado,
        papel,
        tamanho: dados.length,
      });
    } catch {
      avisos.push(`Mídia não encontrada e fora do zip: ${normalizado}`);
    }
  }
  return { arquivosZip, arquivosManifesto, avisos };
}

async function faixasDosLoops(ritmoSlug, loops) {
  const faixas = [];
  const arquivosZip = [];
  for (const loop of loops) {
    let salvas = [];
    try {
      salvas = (await db.obter(`faixas:${ritmoSlug}:${loop.slug}`)) || [];
    } catch { /* sem faixas */ }
    for (const faixa of lista(salvas)) {
      if (!faixa?.pcm?.length) continue;
      const arquivo = `faixas/${faixa.id}.pcm`;
      const pcm = faixa.pcm instanceof Int16Array
        ? faixa.pcm
        : Int16Array.from(faixa.pcm);
      arquivosZip.push({
        caminho: arquivo,
        dados: new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength),
      });
      faixas.push({
        ritmo: ritmoSlug,
        loop: loop.slug,
        arquivo,
        faixa: {
          id: faixa.id,
          nome: faixa.nome,
          criadaEm: faixa.criadaEm,
          nivel: faixa.nivel ?? 0.9,
          canais: faixa.canais === 2 ? 2 : 1,
          sampleRate: faixa.sampleRate,
          ciclos: faixa.ciclos,
          duracaoCiclo: faixa.duracaoCiclo,
          // Forma natural da gravação (v0.53): sem estes campos a
          // faixa importada perderia o andamento em que foi tocada
          // e tocaria fora do ciclo/com tom errado. Zip antigo, sem
          // os campos, importa como taxa 1 (já nasceu alinhada).
          taxaGravacao: Number(faixa.taxaGravacao) || 1,
          bpmGravacao: Number(faixa.bpmGravacao) || null,
          ajusteMs: Number(faixa.ajusteMs) || 0,
          // Seletor Loop da faixa (v0.32) viaja no zip; zip antigo,
          // sem o campo, importa como repetindo (padrão de sempre).
          loop: faixa.loop !== false,
          // Uso único do Ajustar Áudio (v0.35) viaja no zip; zip
          // antigo, sem o campo, importa como ainda não usado.
          ajusteAudioUsado: Boolean(faixa.ajusteAudioUsado),
        },
      });
    }
  }
  return { faixas, arquivosZip };
}

function referenciasDeMidia({ ritmo, variacoes, loops, stems, instrumentos }) {
  const referencias = [];
  if (ritmo) {
    referencias.push({
      caminho: ritmo.imagem_capa || ritmo.imagem,
      papel: "capa-ritmo",
    });
  }
  for (const variacao of variacoes) {
    referencias.push({ caminho: variacao.imagem, papel: "imagem-variacao" });
  }
  for (const loop of loops) {
    referencias.push({
      caminho: loop.audio_referencia || loop.audio,
      papel: "audio-referencia",
    });
  }
  for (const stem of stems) {
    referencias.push({
      caminho: stem.audio_stem || stem.audio,
      papel: "audio-stem",
    });
  }
  for (const instrumento of instrumentos) {
    referencias.push({ caminho: instrumento.imagem, papel: "imagem-instrumento" });
  }
  return referencias.filter((r) => r.caminho);
}

function instrumentosDosStems(catalogo, stems) {
  const slugs = new Set(stems.map((s) => slugDe(s.instrumento)).filter(Boolean));
  return lista(catalogo?.instrumentos).filter((i) => slugs.has(i.slug));
}

async function montarZipExportacao({
  formato, ritmo, variacoes, loops, stems, instrumentos, nomeArquivo,
}) {
  const { arquivosZip, arquivosManifesto, avisos } =
    await juntarMidiasExportacao(
      referenciasDeMidia({ ritmo, variacoes, loops, stems, instrumentos }),
    );
  const { faixas, arquivosZip: arquivosFaixas } =
    await faixasDosLoops(ritmo.slug, loops);
  const manifesto = {
    formato,
    versaoFormato: 1,
    aplicativo: "Povaria",
    exportadoEm: new Date().toISOString(),
    ritmo,
    variacoes,
    loops: loopsComBpmLimitado(loops),
    stems,
    instrumentos,
    faixas,
    arquivos: arquivosManifesto,
  };
  const blob = criarZipPovaria([
    {
      caminho: "manifesto.json",
      dados: new TextEncoder().encode(JSON.stringify(manifesto, null, 2)),
    },
    ...arquivosZip,
    ...arquivosFaixas,
  ]);
  return { blob, nome: nomeArquivo, avisos, manifesto };
}

export async function exportarRitmoZip(catalogo, ritmoSlug) {
  const ritmo = lista(catalogo?.ritmos).find((r) => r.slug === ritmoSlug);
  if (!ritmo) throw new Error(`Ritmo não encontrado: ${ritmoSlug}`);
  const variacoes = lista(catalogo?.variacoes)
    .filter((v) => slugDe(v.ritmo) === ritmoSlug);
  const loops = lista(catalogo?.loops)
    .filter((l) => slugDe(l.ritmo) === ritmoSlug);
  const slugsLoops = new Set(loops.map((l) => l.slug));
  const stems = lista(catalogo?.stems)
    .filter((s) => slugsLoops.has(slugDe(s.loop)));
  return montarZipExportacao({
    formato: "povaria-ritmo",
    ritmo,
    variacoes,
    loops,
    stems,
    instrumentos: instrumentosDosStems(catalogo, stems),
    nomeArquivo: `povaria-ritmo-${ritmoSlug}.zip`,
  });
}

export async function exportarVariacaoZip(catalogo, ritmoSlug, variacaoSlug) {
  const ritmo = lista(catalogo?.ritmos).find((r) => r.slug === ritmoSlug);
  if (!ritmo) throw new Error(`Ritmo não encontrado: ${ritmoSlug}`);
  const variacao = lista(catalogo?.variacoes)
    .find((v) => v.slug === variacaoSlug && slugDe(v.ritmo) === ritmoSlug);
  if (!variacao) throw new Error(`Variação não encontrada: ${variacaoSlug}`);
  const loops = lista(catalogo?.loops)
    .filter((l) => slugDe(l.ritmo) === ritmoSlug && slugDe(l.variacao) === variacaoSlug);
  const slugsLoops = new Set(loops.map((l) => l.slug));
  const stems = lista(catalogo?.stems)
    .filter((s) => slugsLoops.has(slugDe(s.loop)));
  return montarZipExportacao({
    formato: "povaria-variacao",
    // Na variação vai o ritmo resumido (slug/nome/capa): importar
    // variação não reescreve o ritmo inteiro.
    ritmo: {
      slug: ritmo.slug,
      nome: ritmo.nome,
      imagem_capa: ritmo.imagem_capa || ritmo.imagem || null,
    },
    variacoes: [variacao],
    loops,
    stems,
    instrumentos: instrumentosDosStems(catalogo, stems),
    nomeArquivo: `povaria-variacao-${ritmoSlug}-${variacaoSlug}.zip`,
  });
}

// ---------------------------------------------------------------------------
// Importar (validar tudo antes de aplicar qualquer coisa)
// ---------------------------------------------------------------------------

function audioPareceValido(dados) {
  if (!dados?.length) return false;
  const texto = (inicio, fim) =>
    String.fromCharCode(...dados.subarray(inicio, fim));
  if (texto(0, 3) === "ID3") return true; // MP3 com tag
  if (dados[0] === 0xff && (dados[1] & 0xe0) === 0xe0) return true; // MP3
  if (texto(0, 4) === "RIFF" && texto(8, 12) === "WAVE") return true; // WAV
  if (texto(0, 4) === "OggS") return true; // OGG
  if (texto(4, 8) === "ftyp") return true; // M4A/MP4
  return false;
}

function validarManifestoImportacao(manifesto, arquivosZip, tipoEsperado) {
  const erros = [];
  if (!manifesto || typeof manifesto !== "object") {
    return ["Manifesto inválido: manifesto.json não é um objeto JSON."];
  }
  if (!["povaria-ritmo", "povaria-variacao"].includes(manifesto.formato)) {
    erros.push(
      `Formato desconhecido: "${manifesto.formato || "(vazio)"}". ` +
      "Esperado um zip exportado pelo Povaria (ritmo ou variação).",
    );
    return erros;
  }
  if (tipoEsperado && manifesto.formato !== tipoEsperado) {
    erros.push(
      tipoEsperado === "povaria-ritmo"
        ? "Este zip é de uma variação, não de um ritmo inteiro. Use Importar Variação de Ritmo."
        : "Este zip é de um ritmo inteiro, não de uma variação. Use Importar Ritmo.",
    );
  }
  if (Number(manifesto.versaoFormato) > 1) {
    erros.push(
      `Versão do formato ${manifesto.versaoFormato} é mais nova que a suportada (1). Atualize o app.`,
    );
  }
  const ritmo = manifesto.ritmo;
  if (!ritmo?.slug || !ritmo?.nome) {
    erros.push("Manifesto sem ritmo (slug e nome são obrigatórios).");
  }
  for (const campo of ["variacoes", "loops", "stems", "instrumentos", "faixas", "arquivos"]) {
    if (manifesto[campo] != null && !Array.isArray(manifesto[campo])) {
      erros.push(`Campo "${campo}" do manifesto não é uma lista.`);
    }
  }
  if (manifesto.formato === "povaria-variacao" &&
      lista(manifesto.variacoes).length !== 1) {
    erros.push("Zip de variação deve trazer exatamente uma variação.");
  }
  for (const variacao of lista(manifesto.variacoes)) {
    if (!variacao?.slug || !variacao?.nome) {
      erros.push("Variação sem slug ou nome no manifesto.");
    } else if (slugDe(variacao.ritmo) !== ritmo?.slug) {
      erros.push(
        `Variação "${variacao.nome}" aponta para outro ritmo (${slugDe(variacao.ritmo)}).`,
      );
    }
  }
  for (const loop of lista(manifesto.loops)) {
    if (!loop?.slug) erros.push("Loop sem slug no manifesto.");
    else if (slugDe(loop.ritmo) !== ritmo?.slug) {
      erros.push(`Loop "${loop.slug}" aponta para outro ritmo (${slugDe(loop.ritmo)}).`);
    }
  }
  // Arquivos declarados precisam estar no zip, com o tamanho certo.
  const declarados = new Map();
  for (const arquivo of lista(manifesto.arquivos)) {
    const caminho = normalizarCaminhoMidia(arquivo?.caminho);
    if (!caminho) {
      erros.push("Arquivo sem caminho válido no manifesto.");
      continue;
    }
    declarados.set(caminho, arquivo);
    const dados = arquivosZip.get(caminho);
    if (!dados) {
      erros.push(`Arquivo declarado não está no zip: ${caminho}`);
    } else if (arquivo.tamanho != null && dados.length !== Number(arquivo.tamanho)) {
      erros.push(
        `Arquivo ${caminho} com tamanho ${dados.length}, diferente do declarado (${arquivo.tamanho}).`,
      );
    } else if (String(arquivo.papel || "").startsWith("audio") &&
               !audioPareceValido(dados)) {
      erros.push(`Áudio inválido ou corrompido: ${caminho}`);
    }
  }
  // Toda mídia referenciada pelos dados precisa vir no zip.
  const referencias = referenciasDeMidia({
    ritmo: manifesto.formato === "povaria-ritmo" ? ritmo : null,
    variacoes: lista(manifesto.variacoes),
    loops: lista(manifesto.loops),
    stems: lista(manifesto.stems),
    instrumentos: lista(manifesto.instrumentos),
  });
  for (const { caminho } of referencias) {
    const normalizado = normalizarCaminhoMidia(caminho);
    if (normalizado && !declarados.has(normalizado)) {
      erros.push(`Mídia referenciada não veio no zip: ${normalizado}`);
    }
  }
  for (const item of lista(manifesto.faixas)) {
    const dados = item?.arquivo ? arquivosZip.get(item.arquivo) : null;
    if (!item?.faixa?.id || !item?.loop) {
      erros.push("Faixa adicionada sem identificação no manifesto.");
    } else if (!dados) {
      erros.push(`Áudio da faixa "${item.faixa.nome || item.faixa.id}" não está no zip.`);
    } else if (!dados.length || dados.length % 2 !== 0 ||
               !(Number(item.faixa.sampleRate) > 0)) {
      erros.push(`Faixa "${item.faixa.nome || item.faixa.id}" com PCM inválido.`);
    }
  }
  return erros;
}

// tipoEsperado: "povaria-ritmo" | "povaria-variacao" | null.
// catalogoAtual: para conferir que a variação tem ritmo onde entrar.
export async function importarZipPovaria(arquivo, tipoEsperado, catalogoAtual) {
  if (!arquivo) throw new Error("Nenhum arquivo escolhido.");
  const arquivosZip = await lerZipPovaria(await arquivo.arrayBuffer());
  const manifestoBruto = arquivosZip.get("manifesto.json");
  if (!manifestoBruto) {
    throw new Error(
      "Zip sem manifesto.json: não é um ritmo/variação exportado pelo Povaria.",
    );
  }
  let manifesto;
  try {
    manifesto = JSON.parse(new TextDecoder().decode(manifestoBruto));
  } catch {
    throw new Error("manifesto.json ilegível (JSON inválido).");
  }
  const erros = validarManifestoImportacao(manifesto, arquivosZip, tipoEsperado);
  if (erros.length) {
    throw new Error(`Importação recusada:\n• ${erros.join("\n• ")}`);
  }
  const ritmoSlug = manifesto.ritmo.slug;
  const ritmoExiste = lista(catalogoAtual?.ritmos)
    .some((r) => r.slug === ritmoSlug);
  if (manifesto.formato === "povaria-variacao" && !ritmoExiste) {
    throw new Error(
      `O ritmo "${manifesto.ritmo.nome}" (${ritmoSlug}) não existe neste aparelho. ` +
      "Importe o ritmo inteiro primeiro, depois a variação.",
    );
  }

  // Aplicar: camada importada (mesmo slug atualiza, novo adiciona;
  // nada do que não veio é apagado).
  const camada = (await lerCatalogoImportado()) || {
    ritmos: [], variacoes: [], loops: [], stems: [], instrumentos: [],
  };
  if (manifesto.formato === "povaria-ritmo") {
    camada.ritmos = mesclarPorSlug(camada.ritmos, [manifesto.ritmo]);
  }
  camada.variacoes = mesclarPorSlug(camada.variacoes, manifesto.variacoes);
  camada.loops = loopsComBpmLimitado(mesclarPorSlug(camada.loops, manifesto.loops));
  camada.instrumentos = mesclarPorSlug(camada.instrumentos, manifesto.instrumentos);
  const loopsNovos = new Set(lista(manifesto.loops).map((l) => l.slug));
  camada.stems = [
    ...lista(camada.stems).filter((s) => !loopsNovos.has(slugDe(s.loop))),
    ...lista(manifesto.stems),
  ];
  await db.guardar(CHAVE_CATALOGO_IMPORTADO, camada);

  for (const arquivoDeclarado of lista(manifesto.arquivos)) {
    const caminho = normalizarCaminhoMidia(arquivoDeclarado.caminho);
    await guardarMidiaImportada(
      caminho,
      arquivosZip.get(caminho),
      tipoDoCaminho(caminho),
    );
  }

  // Faixas adicionadas: entram no mixer da variação, por id —
  // mesma faixa atualiza, as outras do aparelho continuam.
  let faixasImportadas = 0;
  const porLoop = new Map();
  for (const item of lista(manifesto.faixas)) {
    if (!porLoop.has(item.loop)) porLoop.set(item.loop, []);
    porLoop.get(item.loop).push(item);
  }
  for (const [loopSlug, itens] of porLoop) {
    const chave = `faixas:${ritmoSlug}:${loopSlug}`;
    const existentes = lista(await db.obter(chave).catch(() => []));
    const mapa = new Map(existentes.map((f) => [f.id, f]));
    for (const item of itens) {
      const dados = arquivosZip.get(item.arquivo);
      const pcm = new Int16Array(
        dados.buffer.slice(dados.byteOffset, dados.byteOffset + dados.byteLength),
      );
      mapa.set(item.faixa.id, { ...item.faixa, pcm });
      faixasImportadas += 1;
    }
    await db.guardar(chave, [...mapa.values()]);
  }

  return {
    formato: manifesto.formato,
    ritmoSlug,
    ritmoNome: manifesto.ritmo.nome,
    ritmoAtualizado: ritmoExiste,
    variacoes: lista(manifesto.variacoes).map((v) => v.nome),
    faixasImportadas,
  };
}

// ---------------------------------------------------------------------------
// Limpeza do modo desenvolvedor (v0.30, pedido dele)
// ---------------------------------------------------------------------------

function removerChavesLocais(armazenamento, filtro) {
  if (!armazenamento) return;
  try {
    const chaves = [];
    for (let i = 0; i < armazenamento.length; i++) {
      const chave = armazenamento.key(i);
      if (chave && filtro(chave)) chaves.push(chave);
    }
    for (const chave of chaves) armazenamento.removeItem(chave);
  } catch { /* armazenamento indisponível: segue */ }
}

async function apagarCachesDoPovaria(somenteDadosDeRitmo) {
  if (typeof caches === "undefined") return;
  try {
    const nomes = await caches.keys();
    await Promise.all(
      nomes
        .filter((nome) => somenteDadosDeRitmo
          ? nome === CACHE_MIDIA || nome === "povaria-dados-v1"
          : nome.startsWith("povaria-"))
        .map((nome) => caches.delete(nome)),
    );
  } catch { /* sem Cache Storage (WebView em file://): segue */ }
}

// Apagar Ritmos: apaga do app todos os dados de ritmo — ritmo,
// variações, loops, informações, os mesmos dados exportados e
// importados por zip. Na prática:
//   - a camada importada (catálogo + mídias) é apagada do
//     IndexedDB;
//   - o pacote offline baixado (catálogo, manifesto, estado e
//     mídias em cache) é apagado;
//   - os favoritos de variação são apagados;
//   - a base de fábrica (embutida no build de teste) é suprimida
//     pela marca povaria:ritmos-apagados, porque o arquivo do app
//     não muda — Home, Ritmos, busca e Favoritos ficam vazios,
//     também ao reabrir.
// Ficam: faixas gravadas, vídeos, áudios exportados registrados,
// preferências, modo desenvolvedor e arquivos em Downloads.
// Recuperação: importar um zip de ritmo (traz só ele) ou Limpar
// Cache (volta aos ritmos de fábrica, apagando todo o resto).
export async function apagarRitmosDoAparelho() {
  try {
    localStorage.setItem(CHAVE_RITMOS_APAGADOS, "1");
  } catch { /* sem persistência, vale nesta abertura */ }
  removerChavesLocais(
    typeof localStorage !== "undefined" ? localStorage : null,
    (chave) => chave === "povaria:favoritos" ||
      chave === "povaria:favoritos-variacoes" ||
      chave === "povaria:offlineAtivo",
  );
  let chavesApagadas = 0;
  try {
    const chaves = await db.chaves();
    const apagar = chaves.filter((chave) =>
      chave === "catalogo" || chave === "manifesto" ||
      chave === "estado" || chave.startsWith("importado:") ||
      chave.startsWith("midia-cache:"));
    await Promise.all(apagar.map((chave) => db.apagar(chave)));
    chavesApagadas = apagar.length;
  } catch { /* a marca acima já esvazia as telas */ }
  cacheMidiaImportada.clear();
  await apagarCachesDoPovaria(true);
  return { chavesApagadas };
}

// Limpar Cache: apaga tudo que o app criou em todo o tempo —
// IndexedDB inteiro (catálogo baixado/offline, faixas, vídeos,
// áudios exportados registrados, importados), Cache Storage do
// Povaria (app shell, dados e mídias), preferências e estado
// local (tema, paleta, favoritos, perfil, modo desenvolvedor,
// marca de ritmos apagados, tour...). O app volta ao estado de
// primeira abertura: ritmos de fábrica de volta e tour pendente
// para a próxima abertura. Arquivos já salvos em Downloads NÃO
// são apagados: são da pessoa, fora do app.
// Remove só as chaves povaria:* locais. Usado também depois da
// repintura das Configurações no Limpar Cache: pintar tema/paleta
// de fábrica grava as chaves de novo, e o estado final tem de ser
// armazenamento vazio, como na primeira abertura.
export function limparPreferenciasLocais() {
  removerChavesLocais(
    typeof localStorage !== "undefined" ? localStorage : null,
    (chave) => chave.startsWith("povaria:"),
  );
  removerChavesLocais(
    typeof sessionStorage !== "undefined" ? sessionStorage : null,
    (chave) => chave.startsWith("povaria:"),
  );
}

export async function limparCacheDoAparelho() {
  cacheMidiaImportada.clear();
  await db.apagarTudo();
  await apagarCachesDoPovaria(false);
  limparPreferenciasLocais();
}
