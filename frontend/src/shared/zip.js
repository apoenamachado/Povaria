// ZIP mínimo, sem biblioteca externa (v0.26, modo desenvolvedor):
// escreve arquivos sem compressão (método "store" — áudio e imagem
// já são comprimidos) e lê store ou deflate (o que um zip feito no
// computador costuma usar), via DecompressionStream quando existe.
// Erros em pt-BR, para a importação mostrar o motivo na tela.

const TABELA_CRC32_ZIP = (() => {
  const tabela = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    tabela[n] = c >>> 0;
  }
  return tabela;
})();

function crc32Zip(dados) {
  let crc = 0xffffffff;
  for (let i = 0; i < dados.length; i++) {
    crc = TABELA_CRC32_ZIP[(crc ^ dados[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

// arquivos: [{ caminho, dados: Uint8Array }] -> Blob application/zip
export function criarZipPovaria(arquivos) {
  const codificador = new TextEncoder();
  const partes = [];
  const diretorio = [];
  let deslocamento = 0;
  // Data fixa (1980-01-01): zip reproduzível, sem depender do relógio.
  const horaDos = 0;
  const dataDos = (0 << 9) | (1 << 5) | 1;
  for (const arquivo of arquivos) {
    const nome = codificador.encode(arquivo.caminho);
    const dados = arquivo.dados instanceof Uint8Array
      ? arquivo.dados
      : new Uint8Array(arquivo.dados);
    const crc = crc32Zip(dados);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true); // versão mínima
    local.setUint16(6, 0x0800, true); // nomes em UTF-8
    local.setUint16(8, 0, true); // método store
    local.setUint16(10, horaDos, true);
    local.setUint16(12, dataDos, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, dados.length, true);
    local.setUint32(22, dados.length, true);
    local.setUint16(26, nome.length, true);
    local.setUint16(28, 0, true);
    partes.push(new Uint8Array(local.buffer), nome, dados);

    const central = new DataView(new ArrayBuffer(46));
    central.setUint32(0, 0x02014b50, true);
    central.setUint16(4, 20, true);
    central.setUint16(6, 20, true);
    central.setUint16(8, 0x0800, true);
    central.setUint16(10, 0, true);
    central.setUint16(12, horaDos, true);
    central.setUint16(14, dataDos, true);
    central.setUint32(16, crc, true);
    central.setUint32(20, dados.length, true);
    central.setUint32(24, dados.length, true);
    central.setUint16(28, nome.length, true);
    central.setUint32(42, deslocamento, true);
    diretorio.push(new Uint8Array(central.buffer), nome);
    deslocamento += 30 + nome.length + dados.length;
  }
  const tamanhoDiretorio = diretorio.reduce((s, p) => s + p.length, 0);
  const fim = new DataView(new ArrayBuffer(22));
  fim.setUint32(0, 0x06054b50, true);
  fim.setUint16(8, arquivos.length, true);
  fim.setUint16(10, arquivos.length, true);
  fim.setUint32(12, tamanhoDiretorio, true);
  fim.setUint32(16, deslocamento, true);
  return new Blob([...partes, ...diretorio, new Uint8Array(fim.buffer)], {
    type: "application/zip",
  });
}

async function inflarDeflateZip(dados) {
  if (typeof DecompressionStream === "undefined") {
    throw new Error(
      "Este zip usa compressão deflate e o aparelho não soube abrir. " +
      "Exporte de novo pelo Povaria ou gere o zip sem compressão.",
    );
  }
  const fluxo = new Blob([dados]).stream()
    .pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(fluxo).arrayBuffer());
}

// ArrayBuffer -> Map caminho -> Uint8Array. Valida assinatura,
// tamanhos e CRC de cada arquivo; qualquer problema vira erro
// claro, sem devolver conteúdo pela metade.
export async function lerZipPovaria(buffer) {
  const bytes = new Uint8Array(buffer);
  const vista = new DataView(buffer);
  if (bytes.length < 22) {
    throw new Error("Arquivo muito pequeno para ser um zip válido.");
  }
  // Procura o registro final (EOCD) de trás para frente.
  let posFim = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 65536); i--) {
    if (vista.getUint32(i, true) === 0x06054b50) { posFim = i; break; }
  }
  if (posFim < 0) {
    throw new Error("Não parece um arquivo zip (registro final não encontrado).");
  }
  const total = vista.getUint16(posFim + 10, true);
  let pos = vista.getUint32(posFim + 16, true);
  const decodificador = new TextDecoder();
  const arquivos = new Map();
  for (let n = 0; n < total; n++) {
    if (pos + 46 > bytes.length || vista.getUint32(pos, true) !== 0x02014b50) {
      throw new Error("Zip corrompido: diretório de arquivos ilegível.");
    }
    const metodo = vista.getUint16(pos + 10, true);
    const crcEsperado = vista.getUint32(pos + 16, true);
    const tamanhoComprimido = vista.getUint32(pos + 20, true);
    const tamanho = vista.getUint32(pos + 24, true);
    const tamNome = vista.getUint16(pos + 28, true);
    const tamExtra = vista.getUint16(pos + 30, true);
    const tamComentario = vista.getUint16(pos + 32, true);
    const deslocamentoLocal = vista.getUint32(pos + 42, true);
    const caminho = decodificador.decode(bytes.subarray(pos + 46, pos + 46 + tamNome));
    pos += 46 + tamNome + tamExtra + tamComentario;
    if (!caminho || caminho.endsWith("/")) continue; // pasta
    if (caminho.startsWith("/") || caminho.split("/").includes("..")) {
      throw new Error(`Caminho inseguro dentro do zip: ${caminho}`);
    }
    if (deslocamentoLocal + 30 > bytes.length ||
        vista.getUint32(deslocamentoLocal, true) !== 0x04034b50) {
      throw new Error(`Zip corrompido: arquivo ${caminho} ilegível.`);
    }
    const tamNomeLocal = vista.getUint16(deslocamentoLocal + 26, true);
    const tamExtraLocal = vista.getUint16(deslocamentoLocal + 28, true);
    const inicio = deslocamentoLocal + 30 + tamNomeLocal + tamExtraLocal;
    const comprimido = bytes.subarray(inicio, inicio + tamanhoComprimido);
    if (comprimido.length !== tamanhoComprimido) {
      throw new Error(`Zip truncado: arquivo ${caminho} incompleto.`);
    }
    let dados;
    if (metodo === 0) dados = new Uint8Array(comprimido);
    else if (metodo === 8) dados = await inflarDeflateZip(comprimido);
    else {
      throw new Error(
        `Arquivo ${caminho} usa compressão não suportada (método ${metodo}).`,
      );
    }
    if (dados.length !== tamanho) {
      throw new Error(`Arquivo ${caminho} com tamanho diferente do declarado no zip.`);
    }
    if (crc32Zip(dados) !== crcEsperado) {
      throw new Error(`Arquivo ${caminho} corrompido (CRC não confere).`);
    }
    arquivos.set(caminho, dados);
  }
  if (!arquivos.size) throw new Error("O zip está vazio.");
  return arquivos;
}
