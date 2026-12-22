// Evidência v0.53: detector de BPM do app (porte JS em player.js,
// entre os marcadores [detector-bpm]) rodado sobre o mix real dos
// stems dos 9 loops atuais, decodificados com ffmpeg para mono
// 22.050 Hz e somados truncando na menor duração (mesmo processo
// do script externo bpm-do-loop.py).
// Uso: node frontend/testes/detectar-bpm-9-loops.mjs
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const fonte = readFileSync(
  new URL("../src/modules/player/player.js", import.meta.url), "utf8");
const inicio = fonte.indexOf("// [detector-bpm:inicio]");
const fim = fonte.indexOf("// [detector-bpm:fim]");
if (inicio < 0 || fim < 0) throw new Error("marcadores do detector não encontrados");
const codigo = fonte.slice(inicio, fim).replace(/^export\s+/gm, "");
const detectarBpmDeAmostras = new Function(
  `${codigo}; return detectarBpmDeAmostras;`)();

const RAIZ = new URL("../assets/", import.meta.url).pathname;
const LOOPS = [
  ["Jongo do Tamandaré", 120, "jongo/audios", ["candongueiro.mp3", "caxambu.mp3", "tambu.mp3"]],
  ["Capoeira Regional", 100, "capoeira-regional", ["agogo.mp3", "atabaque.mp3", "berimbau.mp3", "pandeiro.mp3"]],
  ["Capoeira Angola", 68, "capoeira-angola", ["agogo.mp3", "atabaque.mp3", "berimbau.mp3", "pandeiro.mp3"]],
  ["Congo de Ouro", 110, "afro-congo-de-ouro", ["ga.mp3", "le.mp3", "rum.mp3", "rumpi.mp3"]],
  ["Nagô", 100, "afro-nago", ["ga.mp3", "rum.mp3"]],
  ["Batá", 82, "afro-bata", ["agogo.mp3", "le.mp3", "rum.mp3", "rumpi.mp3"]],
  ["Ciranda", 103, "afro-ciranda", ["bombo.mp3", "caixa.mp3", "ganza.mp3"]],
  ["Barravento", 108, "afro-barravento", ["ga.mp3", "le.mp3", "rum.mp3", "rumpi.mp3"]],
  ["Aguerê", 82, "afro-aguere", ["ga.mp3", "le.mp3", "rum.mp3", "rumpi.mp3"]],
];

function decodificar(caminho) {
  const bruto = execFileSync("ffmpeg", [
    "-v", "error", "-i", caminho, "-ac", "1", "-ar", "22050", "-f", "f32le", "-",
  ], { maxBuffer: 64 * 1024 * 1024 });
  return new Float32Array(bruto.buffer, bruto.byteOffset, bruto.length / 4);
}

let acertos = 0;
for (const [nome, esperado, pasta, arquivos] of LOOPS) {
  const stems = arquivos.map((a) => decodificar(`${RAIZ}${pasta}/${a}`));
  const n = Math.min(...stems.map((s) => s.length));
  const mix = new Float32Array(n);
  for (const s of stems) for (let i = 0; i < n; i++) mix[i] += s[i];
  const r = detectarBpmDeAmostras(mix, 22050, { modo: "ciclo" });
  const erro = r.bpmArredondado - esperado;
  if (erro === 0) acertos += 1;
  console.log(
    `${nome}: esperado ${esperado}, detectado ${r.bpm.toFixed(1)} ` +
    `(arredondado ${r.bpmArredondado}, erro ${erro >= 0 ? "+" : ""}${erro}) · ` +
    `confiança ${r.confiancaRotulo} (${r.confianca.toFixed(2)}) · ` +
    `${r.temposPorCiclo} tempos/ciclo · ciclo ${r.duracaoSegundos.toFixed(2)} s · ` +
    `rivais: ${r.candidatos.slice(1, 4).map((c) => c.bpm.toFixed(1)).join(", ")}` +
    (r.avisos.length ? ` · AVISO: ${r.avisos.join(" ")}` : ""));
  // Stem sozinho (limite declarado): primeiro stem de cada loop.
  try {
    const solo = detectarBpmDeAmostras(stems[0].subarray(0, n), 22050, { modo: "ciclo" });
    console.log(
      `  stem sozinho (${arquivos[0]}): ${solo.bpm.toFixed(1)} BPM ` +
      `(confiança ${solo.confiancaRotulo} ${solo.confianca.toFixed(2)})`);
  } catch (e) {
    console.log(`  stem sozinho (${arquivos[0]}): erro — ${e.message}`);
  }
}
console.log(`\nMix dos stems: ${acertos}/9 exatos`);
if (acertos < 9) process.exit(1);
