// Evidência v0.53: simulação do caminho de buffers da gravação
// com BPM alterado. Uma faixa senoidal de 440 Hz "tocada" junto
// com um ciclo de 4 s: no BPM natural ela dura 4 s; com taxa 2
// (dobro do BPM) dura 2 s reais; com taxa 0,5 dura 8 s reais.
// Compara (a) o método antigo — reamostragem linear para a
// duração do ciclo ao salvar — com (b) o novo — guardar natural
// e converter uma vez sem mudar o tom (esticarMixagemSemMudarTom
// do player.js, o mesmo código do app). Mede duração, tom
// (cruzamentos por zero) e pico/clip.
// Uso: node frontend/testes/simulacao-gravacao-bpm.mjs
import { readFileSync } from "node:fs";

const fonte = readFileSync(
  new URL("../src/modules/player/player.js", import.meta.url), "utf8");
const inicio = fonte.indexOf("async function esticarMixagemSemMudarTom(");
const fim = fonte.indexOf("// ---------------------------------------------------------------------------\n// Detecção de BPM");
if (inicio < 0 || fim < 0) throw new Error("esticarMixagemSemMudarTom não encontrado");
const esticar = new Function(
  `${fonte.slice(inicio, fim)}; return esticarMixagemSemMudarTom;`)();

const SR = 48000;
const CICLO = 4; // segundos no BPM natural
function senoide(segundos, freq = 440, amp = 0.8) {
  const x = new Float32Array(Math.round(segundos * SR));
  for (let i = 0; i < x.length; i++) {
    // Ataques de percussão a cada 0,5 s do tempo tocado, para o
    // esticamento ter o que alinhar (como uma faixa real).
    const t = i / SR;
    const ataque = Math.exp(-((t % 0.5)) / 0.03);
    x[i] = amp * Math.sin(2 * Math.PI * freq * t) * (0.35 + 0.65 * ataque);
  }
  return x;
}
function tomHz(x) {
  // Cruzamentos por zero no miolo (evita bordas do esticamento).
  const de = Math.floor(x.length * 0.25);
  const ate = Math.floor(x.length * 0.75);
  let cruzamentos = 0;
  for (let i = de + 1; i < ate; i++) {
    if ((x[i - 1] < 0 && x[i] >= 0) || (x[i - 1] > 0 && x[i] <= 0)) cruzamentos++;
  }
  return cruzamentos / 2 / ((ate - de) / SR);
}
function pico(x) {
  let p = 0;
  for (const v of x) p = Math.max(p, Math.abs(v));
  return p;
}
// Método antigo (removido na v0.53), reproduzido para comparar:
function reamostrarLinearAntigo(amostras, alvo) {
  const saida = new Float32Array(alvo);
  const fator = amostras.length / alvo;
  for (let i = 0; i < alvo; i++) {
    const pos = i * fator;
    const a = Math.min(amostras.length - 1, Math.floor(pos));
    const b = Math.min(amostras.length - 1, a + 1);
    saida[i] = amostras[a] + (amostras[b] - amostras[a]) * (pos - a);
  }
  return saida;
}

let falhas = 0;
function checar(nome, cond) {
  console.log(`${cond ? "ok" : "FALHOU"} - ${nome}`);
  if (!cond) falhas++;
}

for (const taxa of [2, 0.5, 1.5]) {
  const natural = senoide(CICLO / taxa); // como foi tocada/guardada
  const alvo = Math.round(CICLO * SR);
  const antigo = reamostrarLinearAntigo(natural, alvo);
  const [novo] = await esticar(natural, natural, 1 / taxa, null, null);
  console.log(
    `\ntaxa ${taxa} (BPM ${taxa > 1 ? "acima" : "abaixo"} do natural): ` +
    `natural ${(natural.length / SR).toFixed(2)} s, tom ${tomHz(natural).toFixed(0)} Hz`);
  console.log(
    `  antigo (reamostragem linear ao salvar): ${(antigo.length / SR).toFixed(2)} s, ` +
    `tom ${tomHz(antigo).toFixed(0)} Hz, pico ${pico(antigo).toFixed(2)}`);
  console.log(
    `  novo (natural + conversão sem mudar o tom): ${(novo.length / SR).toFixed(2)} s, ` +
    `tom ${tomHz(novo).toFixed(0)} Hz, pico ${pico(novo).toFixed(2)}`);
  checar(`taxa ${taxa}: método antigo muda o tom (440 -> ~${Math.round(440 / taxa)} Hz)`,
    Math.abs(tomHz(antigo) - 440 / taxa) < 25);
  checar(`taxa ${taxa}: método novo mantém o tom (~440 Hz)`,
    Math.abs(tomHz(novo) - 440) < 25);
  checar(`taxa ${taxa}: método novo dura o ciclo exato (4 s)`,
    Math.abs(novo.length - alvo) <= 1);
  checar(`taxa ${taxa}: sem clip novo (pico <= 0,98)`, pico(novo) <= 0.98);
  // Tocar no BPM da gravação: o buffer alinhado passa pelo
  // time-stretch nativo (tom preservado) — o tom continua o do
  // buffer. No método antigo, o tom errado do buffer é o que soa
  // em qualquer BPM; no novo, 440 Hz em qualquer BPM.
  checar(`taxa ${taxa}: tom que soa tocando no BPM da gravação — novo 440, antigo ${Math.round(440 / taxa)}`,
    Math.abs(tomHz(novo) - 440) < 25 && Math.abs(tomHz(antigo) - 440) > 60);
}
console.log(falhas ? `\n${falhas} falhas` : "\nsimulação ok");
process.exit(falhas ? 1 : 0);
