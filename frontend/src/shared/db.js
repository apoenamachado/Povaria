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

function abrirBanco() {
  if (!promessaBanco) {
    promessaBanco = new Promise((resolve, reject) => {
      const pedido = indexedDB.open(NOME_BANCO, VERSAO_BANCO);
      pedido.onupgradeneeded = () => {
        if (!pedido.result.objectStoreNames.contains(LOJA)) {
          pedido.result.createObjectStore(LOJA);
        }
      };
      pedido.onsuccess = () => resolve(pedido.result);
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
};
