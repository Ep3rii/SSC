// ZIP mínimo (o formato do .xlsx): arquivos comprimidos com deflate, sem biblioteca externa.
const zlib = require('node:zlib');

/** Data fixa (1/1/2020) nos cabeçalhos: o conteúdo é o que importa, e o arquivo sai igual para os mesmos dados. */
const HORA_DOS = 0;
const DATA_DOS = ((2020 - 1980) << 9) | (1 << 5) | 1;
const VERSAO = 20;
const UTF8 = 0x0800;
const DEFLATE = 8;

/** @param {number} tamanho @param {(buffer: Buffer) => void} preencher @returns {Buffer} */
function bloco(tamanho, preencher) {
  const buffer = Buffer.alloc(tamanho);
  preencher(buffer);
  return buffer;
}

/**
 * @param {{ nome: string, conteudo: Buffer }[]} arquivos
 * @returns {Buffer}
 */
function criarZip(arquivos) {
  const partes = [];
  const central = [];
  let posicao = 0;
  for (const { nome, conteudo } of arquivos) {
    const nomeEmBytes = Buffer.from(nome, 'utf8');
    const comprimido = zlib.deflateRawSync(conteudo);
    const crc = zlib.crc32(conteudo);
    const comum = (/** @type {Buffer} */ buffer, /** @type {number} */ inicio) => {
      buffer.writeUInt16LE(VERSAO, inicio);
      buffer.writeUInt16LE(UTF8, inicio + 2);
      buffer.writeUInt16LE(DEFLATE, inicio + 4);
      buffer.writeUInt16LE(HORA_DOS, inicio + 6);
      buffer.writeUInt16LE(DATA_DOS, inicio + 8);
      buffer.writeUInt32LE(crc, inicio + 10);
      buffer.writeUInt32LE(comprimido.length, inicio + 14);
      buffer.writeUInt32LE(conteudo.length, inicio + 18);
      buffer.writeUInt16LE(nomeEmBytes.length, inicio + 22);
    };
    const local = bloco(30, (buffer) => { buffer.writeUInt32LE(0x04034b50, 0); comum(buffer, 4); });
    central.push(Buffer.concat([bloco(46, (buffer) => {
      buffer.writeUInt32LE(0x02014b50, 0);
      buffer.writeUInt16LE(VERSAO, 4);
      comum(buffer, 6);
      buffer.writeUInt32LE(posicao, 42);
    }), nomeEmBytes]));
    partes.push(local, nomeEmBytes, comprimido);
    posicao += local.length + nomeEmBytes.length + comprimido.length;
  }
  const diretorio = Buffer.concat(central);
  const fim = bloco(22, (buffer) => {
    buffer.writeUInt32LE(0x06054b50, 0);
    buffer.writeUInt16LE(arquivos.length, 8);
    buffer.writeUInt16LE(arquivos.length, 10);
    buffer.writeUInt32LE(diretorio.length, 12);
    buffer.writeUInt32LE(posicao, 16);
  });
  return Buffer.concat([...partes, diretorio, fim]);
}

module.exports = { criarZip };
