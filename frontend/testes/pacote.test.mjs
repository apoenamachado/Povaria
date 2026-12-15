// Testes da lógica pura do pacote offline (diff de manifesto e seleção
// de mídias). Rodar com: node --test "testes/*.test.mjs"   (sem dependências)

import assert from "node:assert/strict";
import test from "node:test";

import {
  diffManifestos,
  midiasDoCatalogo,
  normalizarManifesto,
  planejarDownload,
} from "../src/shared/pacote.js";

const manifesto = (arquivos, versao = "1") =>
  normalizarManifesto({ versao, gerado_em: "2026-12-15T00:00:00Z", arquivos });

const local = manifesto([
  { caminho: "midia/ritmos/jongo.jpg", tamanho: 100, sha256: "aaa" },
  { caminho: "midia/loops/jongo/tambor.mp3", tamanho: 1000, sha256: "bbb" },
  { caminho: "midia/loops/jongo/ganza.mp3", tamanho: 500, sha256: "ccc" },
  { caminho: "midia/antiga.mp3", tamanho: 50, sha256: "ddd" },
]);

const remoto = manifesto(
  [
    { caminho: "midia/ritmos/jongo.jpg", tamanho: 100, sha256: "aaa" }, // igual
    { caminho: "midia/loops/jongo/tambor.mp3", tamanho: 1100, sha256: "bbb2" }, // mudou
    { caminho: "midia/loops/jongo/ganza.mp3", tamanho: 500, sha256: "ccc" }, // igual
    { caminho: "midia/loops/coco/alfaia.mp3", tamanho: 2000, sha256: "eee" }, // novo
    // midia/antiga.mp3 saiu do pacote
  ],
  "2",
);

test("diff: só baixa o que mudou ou é novo, remove o que saiu", () => {
  const diff = diffManifestos(local, remoto);
  assert.deepEqual(
    diff.baixar.map((a) => a.caminho).sort(),
    ["midia/loops/coco/alfaia.mp3", "midia/loops/jongo/tambor.mp3"],
  );
  assert.equal(diff.bytesBaixar, 3100);
  assert.deepEqual(
    diff.manter.map((a) => a.caminho).sort(),
    ["midia/loops/jongo/ganza.mp3", "midia/ritmos/jongo.jpg"],
  );
  assert.deepEqual(
    diff.remover.map((a) => a.caminho),
    ["midia/antiga.mp3"],
  );
});

test("diff: sem manifesto local, baixa tudo", () => {
  const diff = diffManifestos(null, remoto);
  assert.equal(diff.baixar.length, 4);
  assert.equal(diff.remover.length, 0);
});

test("diff: seleção de ritmos restringe download e remove o resto", () => {
  const desejados = new Set([
    "midia/ritmos/jongo.jpg",
    "midia/loops/jongo/tambor.mp3",
    "midia/loops/jongo/ganza.mp3",
  ]);
  const diff = diffManifestos(local, remoto, desejados);
  assert.deepEqual(
    diff.baixar.map((a) => a.caminho),
    ["midia/loops/jongo/tambor.mp3"],
  );
  // antiga.mp3 saiu do pacote; alfaia (coco) não foi selecionada nem
  // estava baixada, então não entra em remover.
  assert.deepEqual(
    diff.remover.map((a) => a.caminho),
    ["midia/antiga.mp3"],
  );
});

test("planejarDownload: arquivo já em cache com hash certo não rebaixa", () => {
  // Download anterior foi interrompido depois de guardar o tambor novo,
  // mas antes de atualizar o manifesto local.
  const hashes = new Map([
    ["midia/ritmos/jongo.jpg", "aaa"],
    ["midia/loops/jongo/tambor.mp3", "bbb2"],
    ["midia/loops/jongo/ganza.mp3", "ccc"],
    ["midia/antiga.mp3", "ddd"],
  ]);
  const plano = planejarDownload(local, remoto, null, hashes);
  assert.deepEqual(
    plano.baixar.map((a) => a.caminho),
    ["midia/loops/coco/alfaia.mp3"],
  );
});

test("planejarDownload: cache limpo pelo sistema rebaixa só o que falta", () => {
  const hashes = new Map([
    ["midia/ritmos/jongo.jpg", "aaa"],
    // ganza sumiu do cache, embora o manifesto local diga que ela existe
    ["midia/loops/jongo/tambor.mp3", "bbb"],
  ]);
  const plano = planejarDownload(local, remoto, null, hashes);
  assert.deepEqual(
    plano.baixar.map((a) => a.caminho).sort(),
    [
      "midia/loops/coco/alfaia.mp3",
      "midia/loops/jongo/ganza.mp3",
      "midia/loops/jongo/tambor.mp3",
    ],
  );
});

const catalogo = {
  ritmos: [
    { slug: "jongo", nome: "Jongo", imagem_capa: "midia/ritmos/jongo.jpg" },
    { slug: "coco", nome: "Coco", imagem_capa: "ritmos/coco.jpg" },
  ],
  loops: [
    { slug: "jongo-1", ritmo: "jongo", audio_referencia: "midia/loops/jongo/mix.mp3" },
    { slug: "coco-1", ritmo: "coco" },
  ],
  stems: [
    { loop: "jongo-1", instrumento: "tambor", audio_stem: "midia/loops/jongo/tambor.mp3" },
    { loop: "coco-1", instrumento: "alfaia", audio_stem: "midia/loops/coco/alfaia.mp3" },
  ],
  instrumentos: [
    { slug: "tambor", nome: "Tambor", imagem: "midia/instrumentos/tambor.jpg" },
    { slug: "alfaia", nome: "Alfaia", imagem: "midia/instrumentos/alfaia.jpg" },
  ],
  pessoas: [
    { slug: "mestra", nome: "Mestra", ritmos: ["jongo"], imagem: "midia/pessoas/mestra.jpg" },
    { slug: "outra", nome: "Outra", ritmos: ["coco"], imagem: "midia/pessoas/outra.jpg" },
  ],
  grupos: [],
  professores: [],
  espacos: [],
};

test("midiasDoCatalogo: seleção traz capa, loops, stems, instrumentos e fichas do ritmo", () => {
  const midias = midiasDoCatalogo(catalogo, ["jongo"]);
  assert.deepEqual(
    [...midias].sort(),
    [
      "midia/instrumentos/tambor.jpg",
      "midia/loops/jongo/mix.mp3",
      "midia/loops/jongo/tambor.mp3",
      "midia/pessoas/mestra.jpg",
      "midia/ritmos/jongo.jpg",
    ],
  );
});

test("midiasDoCatalogo: sem seleção, todas; caminho sem prefixo é normalizado", () => {
  const midias = midiasDoCatalogo(catalogo, null);
  assert.ok(midias.has("midia/ritmos/coco.jpg"));
  assert.ok(midias.has("midia/loops/coco/alfaia.mp3"));
  assert.equal(midias.size, 9);
});

test("normalizarManifesto: aceita variações de nome de campo", () => {
  const m = normalizarManifesto({
    versao: 3,
    midias: [{ caminho: "/midia/a.mp3", size: 10, sha256: "ABC" }],
  });
  assert.equal(m.versao, "3");
  assert.deepEqual(m.arquivos, [
    { caminho: "midia/a.mp3", tamanho: 10, sha256: "abc" },
  ]);
  assert.equal(m.tamanho_total, 10);
});
