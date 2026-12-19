// IndexedDB mínimo, sem biblioteca externa.
//
// Guarda o que é dado estruturado do pacote offline:
//   "catalogo"  -> catalogo.json completo (ritmos, loops, pessoas, ...)
//   "manifesto" -> manifesto do que está efetivamente baixado neste aparelho
//   "estado"    -> estado do modo offline (ligado/desligado, versão, data,
//                  tamanho baixado, ritmos selecionados)
//
// Áudios e imagens NÃO ficam aqui: ficam no Cache Storage (ver pacote.js),
// que é o lugar natural para respostas HTTP grandes e é o mesmo cache que
// o service worker consulta.

const NOME_BANCO = "povaria";
const VERSAO_BANCO = 1;
const LOJA = "kv";

let promessaBanco = null;
let bancoAtual = null;

function abrirBanco() {
  if (!promessaBanco) {
    promessaBanco = new Promise((resolve, reject) => {
      const pedido = indexedDB.open(NOME_BANCO, VERSAO_BANCO);
      pedido.onupgradeneeded = () => {
        if (!pedido.result.objectStoreNames.contains(LOJA)) {
          pedido.result.createObjectStore(LOJA);
        }
      };
      pedido.onsuccess = () => {
        bancoAtual = pedido.result;
        resolve(pedido.result);
      };
      pedido.onerror = () => reject(pedido.error);
    });
  }
  return promessaBanco;
}

async function transacao(modo, operacao) {
  const banco = await abrirBanco();
  return new Promise((resolve, reject) => {
    const tx = banco.transaction(LOJA, modo);
    const loja = tx.objectStore(LOJA);
    let resultado;
    const pedido = operacao(loja);
    if (pedido) {
      pedido.onsuccess = () => {
        resultado = pedido.result;
      };
      pedido.onerror = () => reject(pedido.error);
    }
    tx.oncomplete = () => resolve(resultado);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export const db = {
  async obter(chave) {
    const valor = await transacao("readonly", (loja) => loja.get(chave));
    return valor === undefined ? null : valor;
  },
  async guardar(chave, valor) {
    await transacao("readwrite", (loja) => loja.put(valor, chave));
  },
  async apagar(chave) {
    await transacao("readwrite", (loja) => loja.delete(chave));
  },
  // Todas as chaves guardadas (para apagar por prefixo: mídia
  // importada, mídia em cache no fallback, etc.).
  async chaves() {
    const chaves = await transacao("readonly", (loja) => loja.getAllKeys());
    return Array.isArray(chaves) ? chaves.map(String) : [];
  },
  // Limpar Cache (v0.30): apaga TODOS os dados do banco do app —
  // catálogo baixado, estado offline, faixas, vídeos, áudios
  // exportados registrados e importados — esvaziando a loja e
  // fechando a conexão; o próximo acesso reabre vazio, como na
  // primeira abertura. Não usa deleteDatabase de propósito: com
  // outra aba/conexão aberta, a exclusão fica bloqueada e segura
  // a fila de aberturas seguintes, travando a tela de limpeza —
  // esvaziar a loja já apaga todos os dados guardados.
  async apagarTudo() {
    await transacao("readwrite", (loja) => loja.clear());
    try { bancoAtual?.close(); } catch { /* já fechado */ }
    bancoAtual = null;
    promessaBanco = null;
  },
};
