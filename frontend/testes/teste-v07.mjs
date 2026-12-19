// Teste executando o artefato final (povaria-teste.html) em jsdom,
// origem file:// como no WebView do APK. Uso:
//   node frontend/testes/teste-v07.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(
  "/home/hatch/workspace/jongo-site-tools/package.json",
);
const { JSDOM } = require("jsdom");

const html = readFileSync(
  "/home/hatch/workspace/your_files/app-povaria-teste-offline/povaria-teste.html",
  "utf8",
);

let ok = 0;
const falhas = [];
function checar(nome, condicao) {
  if (condicao) { ok += 1; console.log(`ok - ${nome}`); }
  else { falhas.push(nome); console.log(`FALHOU - ${nome}`); }
}
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

const erros = [];
const dom = new JSDOM(html, {
  url: "https://povaria.local/", // localStorage exige origem não-opaca no jsdom; file:// tem smoke abaixo
  runScripts: "dangerously",
  pretendToBeVisual: true,
  beforeParse(window) {
    window.addEventListener("error", (e) => erros.push(String(e.message)));
    // jsdom não toca mídia: registra play/pause sem erro.
    window.HTMLMediaElement.prototype.play = function () {
      this.dataset.tocou = "sim";
      return Promise.resolve();
    };
    window.HTMLMediaElement.prototype.pause = function () {};
    window.scrollTo = () => {};
    // IndexedDB simulado (o app lê do aparelho primeiro).
    const { indexedDB, IDBKeyRange } = require("fake-indexeddb");
    window.indexedDB = indexedDB;
    window.IDBKeyRange = IDBKeyRange;
  },
});
const { window } = dom;
const { document } = window;

await esperar(600);

// --- Home: painel de notícias ---
const painel = document.querySelector("[data-painel-noticias]");
checar("painel de notícias existe na Home", Boolean(painel));
checar("sem o texto antigo do hero", !document.body.textContent.includes("Toque junto com a cultura popular") || painel.textContent.includes("Toque junto"));
const slides = [...document.querySelectorAll(".noticia")];
checar("3 notícias ativas no painel", slides.length === 3);
checar("notícia inativa não aparece", !painel.textContent.includes("Notícia inativa"));
checar("notícias marcadas como exemplo", slides.every((s) => s.textContent.includes("Exemplo")));
const imgNoticia = painel.querySelector(".noticia-imagem");
checar("imagem da notícia é data URI", (imgNoticia?.getAttribute("src") || "").startsWith("data:image/jpeg"));
const css = document.querySelector("style").textContent;
checar("painel full-bleed (margens negativas)", /\.painel-noticias\s*\{[^}]*margin:\s*-1rem -1rem 0/.test(css));
checar("indicadores do painel", document.querySelectorAll("[data-noticia-ir]").length === 3);
document.querySelector('[data-noticia-ir="1"]').click();
checar("indicador troca a notícia", painel.dataset.atual === "1");
await esperar(4800);
checar("painel alterna sozinho", painel.dataset.atual !== "1");

// --- Notificações ---
const selo = document.querySelector("#selo-notificacoes");
checar("sino com contador 3", selo && !selo.hidden && selo.textContent === "3");
document.querySelector("#botao-notificacoes").click();
await esperar(300);
checar("lista de notificações abre", document.body.textContent.includes("Notificações"));
checar("3 notificações listadas", document.querySelectorAll(".notificacao").length === 3);
checar("alerta aparece nas notificações", document.body.textContent.includes("Alerta de exemplo"));

// --- Grid só com nome ---
window.location.hash = "#/";
await esperar(300);
document.querySelector('[data-visualizacao="grid"]').click();
await esperar(300);
const cartoesGrid = [...document.querySelectorAll("#lista-ritmos-home .cartao")];
checar("grid com 4 ritmos", cartoesGrid.length === 4);
checar("grid sem descrição", cartoesGrid.every((c) => !c.querySelector(".cartao-descricao")));
checar("grid só com nome", cartoesGrid.every((c) => c.querySelector(".cartao-texto strong")));
checar("capas data URI no grid", cartoesGrid.every((c) => (c.querySelector("img")?.getAttribute("src") || "").startsWith("data:image/")));

// busca + favoritos (regressão)
const busca = document.querySelector("#busca-home");
busca.value = "jongo";
busca.dispatchEvent(new window.Event("input", { bubbles: true }));
const visiveis = cartoesGrid.filter((c) => !c.hidden);
checar("busca filtra para o jongo", visiveis.length === 1 && visiveis[0].textContent.includes("Jongo"));
busca.value = "";
busca.dispatchEvent(new window.Event("input", { bubbles: true }));
document.querySelector('[data-favoritar="jongo"]').click();
await esperar(900);
checar("seção Favoritos aparece", Boolean(document.querySelector("#lista-favoritos")));
document.querySelector('#lista-favoritos [data-favoritar="jongo"]').click();
await esperar(900);
checar("desfavoritar remove a seção", !document.querySelector("#lista-favoritos"));

// --- Tela do loop ---
window.location.hash = "#/ritmo/jongo";
await esperar(400);
const artigo = document.querySelector("article.ritmo");
checar("nome do ritmo na barra da tela", artigo.querySelector(".ritmo-topo-nome")?.textContent === "Jongo");
checar("sem card nome/descrição no loop", !artigo.querySelector(".ritmo-capa") && !artigo.querySelector(".hero"));
checar('sem texto "Loops"', ![...artigo.querySelectorAll("h3")].some((h) => h.textContent.trim() === "Loops"));
const player = artigo.querySelector("[data-player]");
checar("sem nome ao lado do play", !player.querySelector(".player-titulo"));
checar("BPM 120 exibido", player.querySelector("[data-bpm-valor]")?.textContent === "120");
const audios = [...player.querySelectorAll("audio")];
checar("3 stems do jongo data URI mp3", audios.length === 3 && audios.every((a) => (a.getAttribute("src") || "").startsWith("data:audio/mpeg")));
player.querySelector("[data-tocar]").click();
await esperar(200);
checar("play dispara nos 3 stems", audios.every((a) => a.dataset.tocou === "sim"));
const posicao = audios.map((a) => a.currentTime);
const taxas = audios.map((a) => a.playbackRate);
player.querySelector("[data-mudo]").click();
checar("mute silencia sem desalinhar",
  audios[0].muted === true &&
  audios.every((a, i) => a.currentTime === posicao[i] && a.playbackRate === taxas[i]));

// --- Detalhe do ritmo ---
window.location.hash = "#/ritmo-detalhes/jongo";
await esperar(400);
const detalhe = document.querySelector("article.ritmo-detalhes");
checar("detalhe sem card inicial", !detalhe.querySelector(".ritmo-capa") && !detalhe.querySelector(".hero"));
const titulos = [...detalhe.querySelectorAll(".secao-titulo")].map((h) => h.textContent.trim());
checar("Aprender logo após Locais",
  titulos.indexOf("Aprender") === titulos.indexOf("Locais") + 1);
checar("Aprender com exemplos marcados",
  detalhe.textContent.includes("Professor(a) de exemplo") &&
  detalhe.textContent.includes("Exemplo"));

// --- Temas Claro/Escuro ---
window.location.hash = "#/configuracoes";
await esperar(300);
checar("opções Claro e Escuro existem",
  Boolean(document.querySelector('[data-tema-opcao="claro"]')) &&
  Boolean(document.querySelector('[data-tema-opcao="escuro"]')));
document.querySelector('[data-tema-opcao="escuro"]').click();
checar("tema escuro aplicado", document.documentElement.dataset.tema === "escuro");
checar("tema escuro persistido", window.localStorage.getItem("povaria:tema") === "escuro");
document.querySelector('[data-tema-opcao="claro"]').click();
checar("tema claro aplicado e persistido",
  document.documentElement.dataset.tema === "claro" &&
  window.localStorage.getItem("povaria:tema") === "claro");
checar("CSS dos dois temas presente",
  css.includes('[data-tema="escuro"]'));
checar("tema Amarelo e Azul-Céu aplicado",
  css.includes("--fundo: #fff8e0") && css.includes("--barra: #ffb000") &&
  css.includes("--azul: #00aadc") && css.includes("--marrom: #7a3410") &&
  css.includes("--texto: #7a3410"));
checar("layout flat sem gradiente", !css.includes("linear-gradient"));

// --- Regressão: instrumento Aprender/Comprar ---
window.location.hash = "#/instrumento/candongueiro";
await esperar(400);
checar("painéis Aprender/Comprar do instrumento",
  document.body.textContent.includes("Aprender") &&
  document.body.textContent.includes("Comprar") &&
  document.body.textContent.includes("Exemplo"));

// sem código vazado / erros
checar("sem código vazado na página", !document.querySelector("#conteudo").textContent.includes("function renderHome"));
checar("zero erros de JS", erros.length === 0);
if (erros.length) console.log("erros:", erros);

// --- v0.7: ilustrações aprovadas, sem referências originais ---
checar("nenhuma imagem de referência original no artefato",
  !html.includes("retrato-magenta") && !html.includes("homem-pandeiro") &&
  !html.includes("mulher-celular") && !html.includes("tambores-jongo"));
const midiasEmbutidas = window.__POVARIA_MIDIAS__ || {};
checar("capas ilustradas dos 4 ritmos embutidas",
  ["jongo", "capoeira-angola", "samba-de-roda", "coco"].every((slug) =>
    (midiasEmbutidas[`midia/ritmos/${slug}.jpg`] || "").startsWith("data:image/jpeg")));
checar("imagens ilustradas dos 14 instrumentos embutidas",
  Object.keys(midiasEmbutidas).filter((c) => c.startsWith("midia/instrumentos/")).length === 14);
checar("ícones favorito/sino embutidos",
  Boolean(midiasEmbutidas["midia/icones/favorito.jpg"]) &&
  Boolean(midiasEmbutidas["midia/icones/notificacoes.jpg"]));
const iconeSino = document.querySelector("#icone-notificacoes");
checar("sino ilustrado ligado na barra superior",
  !iconeSino.hidden && (iconeSino.getAttribute("src") || "").startsWith("data:image/jpeg"));
window.location.hash = "#/";
await esperar(400);
const botoesFav = [...document.querySelectorAll("[data-favoritar] img")];
checar("coração ilustrado nos botões de favoritar",
  botoesFav.length >= 4 &&
  botoesFav.every((img) => (img.getAttribute("src") || "").startsWith("data:image/jpeg")));
window.location.hash = "#/instrumentos";
await esperar(400);
const iconesInstrumentos = [...document.querySelectorAll(".linha-icone img")];
checar("aba Instrumentos com ilustrações",
  iconesInstrumentos.length === 14 &&
  iconesInstrumentos.every((img) => (img.getAttribute("src") || "").startsWith("data:image/jpeg")));
window.location.hash = "#/ritmo/jongo";
await esperar(400);
const iconesMixer = [...document.querySelectorAll(".canal-icone img")];
checar("mixer com ilustrações dos tambores",
  iconesMixer.length === 3 &&
  iconesMixer.every((img) => (img.getAttribute("src") || "").startsWith("data:image/jpeg")));
checar("zero erros de JS (v0.7)", erros.length === 0);

// Smoke em file:// (como abre dentro do WebView do APK)
const domFile = new JSDOM(html, {
  url: "file:///android_asset/povaria-teste.html",
  runScripts: "dangerously",
  pretendToBeVisual: true,
  beforeParse(window) {
    window.HTMLMediaElement.prototype.play = function () { return Promise.resolve(); };
    window.HTMLMediaElement.prototype.pause = function () {};
    window.scrollTo = () => {};
    const { indexedDB, IDBKeyRange } = require("fake-indexeddb");
    window.indexedDB = indexedDB;
    window.IDBKeyRange = IDBKeyRange;
  },
});
await esperar(700);
const docFile = domFile.window.document;
checar("file:// painel de notícias renderiza", Boolean(docFile.querySelector("[data-painel-noticias]")));
checar("file:// sino com contador", docFile.querySelector("#selo-notificacoes")?.textContent === "3");
checar("file:// sino ilustrado ligado",
  (docFile.querySelector("#icone-notificacoes")?.getAttribute("src") || "").startsWith("data:image/jpeg"));
domFile.window.location.hash = "#/ritmo/jongo";
await esperar(500);
const audiosFile = [...docFile.querySelectorAll("[data-player] audio")];
checar("file:// stems data URI", audiosFile.length === 3 &&
  audiosFile.every((a) => (a.getAttribute("src") || "").startsWith("data:audio/mpeg")));

console.log(`\n${ok} checagens OK, ${falhas.length} falhas`);
process.exit(falhas.length ? 1 : 0);
