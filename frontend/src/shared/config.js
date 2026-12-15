// Configuração do cliente Povaria.
//
// URL base da API: por padrão, mesma origem (""), ou seja, o pacote é
// buscado em /api/pacote/... no mesmo servidor que serve este frontend.
// Para apontar para outro servidor (ex.: backend Django em outra porta
// durante o desenvolvimento), defina antes do módulo principal carregar:
//
//   <script>window.POVARIA_API_BASE = "http://localhost:8000";</script>
//
// ou grave a preferência no navegador:
//   localStorage.setItem("povaria:apiBase", "http://localhost:8000")
//
// (Se a API estiver em outra origem, o backend precisa liberar CORS.)

function baseConfigurada() {
  if (typeof window !== "undefined" && typeof window.POVARIA_API_BASE === "string") {
    return window.POVARIA_API_BASE;
  }
  try {
    if (typeof localStorage !== "undefined") {
      return localStorage.getItem("povaria:apiBase") || "";
    }
  } catch {
    // localStorage indisponível (modo privado etc.): usa mesma origem.
  }
  return "";
}

export const API_BASE_URL = baseConfigurada().replace(/\/+$/, "");

// Nome do cache de mídias (áudios e imagens baixados). O service worker usa
// o mesmo nome — se mudar aqui, mude em service-worker.js também.
// Este cache NÃO é apagado em atualização do app shell: é ele que evita
// baixar áudio e imagem de novo.
export const CACHE_MIDIA = "povaria-midia-v1";

// Endpoints do pacote consolidado (contrato com o backend).
export function urlPacote(recurso) {
  return `${API_BASE_URL}/api/pacote/${recurso.replace(/^\/+/, "")}`;
}

export const URL_VERSAO = () => urlPacote("versao/");
export const URL_CATALOGO = () => urlPacote("catalogo.json");
export const URL_MANIFESTO = () => urlPacote("manifesto.json");
export const URL_MIDIA = (caminho) => urlPacote(caminho);
