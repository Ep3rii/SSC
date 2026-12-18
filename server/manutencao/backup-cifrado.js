// A cópia do backup que sai do servidor (pen drive, HD externo, pasta da rede) pode ir cifrada: um pen drive perdido
// não expõe os pacientes (LGPD). AES-256-GCM, com a chave derivada (scrypt) de uma senha que a clínica escolhe e
// guarda; o servidor guarda só a chave derivada, para cifrar as cópias de cada dia. Em outro computador, a cópia
// volta pelo "Enviar backup", com a senha.
// Formato: "SSC-CIFRADO-1\n" + sal (16) + iv (12) + dados cifrados + etiqueta de autenticação (16).
const crypto = require('node:crypto');
const fs = require('node:fs');
const { ErroHttp } = require('../comum/erro-http');

const MARCA = Buffer.from('SSC-CIFRADO-1\n');
const TAMANHO_DO_SAL = 16;
const TAMANHO_DO_IV = 12;
const TAMANHO_DA_ETIQUETA = 16;
const CABECALHO = MARCA.length + TAMANHO_DO_SAL + TAMANHO_DO_IV;
/** O banco é lido e gravado aos pedaços: um backup de anos não ocupa a memória inteira. */
const PEDACO = 1024 * 1024;
const ERRADA = 'A senha da cópia está errada ou o arquivo foi alterado.';

/** @typedef {{ sal: string, chave: string }} CifragemDaCopia sal e chave derivada, em hexadecimal */

/** @param {string} senha @param {Buffer} sal @returns {Buffer} */
const derivarChave = (senha, sal) => crypto.scryptSync(senha.normalize('NFC'), sal, 32);

/** @param {string} senha a escolhida pela clínica @returns {CifragemDaCopia} */
function cifragemDaSenha(senha) {
  const sal = crypto.randomBytes(TAMANHO_DO_SAL);
  return { sal: sal.toString('hex'), chave: derivarChave(senha, sal).toString('hex') };
}

/** @param {Buffer} inicio os primeiros bytes do arquivo @returns {boolean} */
const ehCifrado = (inicio) => inicio.subarray(0, MARCA.length).equals(MARCA);

/**
 * Lê a origem aos pedaços e grava em destino o que `transformar` devolve.
 * @param {number} entrada @param {number} saida descritores @param {{ de: number, ate: number }} trecho
 * @param {(pedaco: Buffer) => Buffer} transformar @returns {void}
 */
function copiarTransformando(entrada, saida, { de, ate }, transformar) {
  const pedaco = Buffer.alloc(PEDACO);
  for (let posicao = de; posicao < ate;) {
    const lidos = fs.readSync(entrada, pedaco, 0, Math.min(PEDACO, ate - posicao), posicao);
    if (lidos === 0) break;
    fs.writeSync(saida, transformar(pedaco.subarray(0, lidos)));
    posicao += lidos;
  }
}

/** @param {string} origem o backup (.db) @param {string} destino @param {CifragemDaCopia} cifragem @returns {void} */
function cifrarArquivo(origem, destino, { sal, chave }) {
  const iv = crypto.randomBytes(TAMANHO_DO_IV);
  const cifra = crypto.createCipheriv('aes-256-gcm', Buffer.from(chave, 'hex'), iv);
  const [entrada, saida] = [fs.openSync(origem, 'r'), fs.openSync(destino, 'w', 0o600)];
  try {
    fs.writeSync(saida, Buffer.concat([MARCA, Buffer.from(sal, 'hex'), iv]));
    copiarTransformando(entrada, saida, { de: 0, ate: fs.fstatSync(entrada).size }, (pedaco) => cifra.update(pedaco));
    fs.writeSync(saida, Buffer.concat([cifra.final(), cifra.getAuthTag()]));
  } finally {
    fs.closeSync(entrada);
    fs.closeSync(saida);
  }
}

/**
 * @param {Buffer} cabecalho os primeiros bytes @param {Buffer} etiqueta os 16 últimos @param {Buffer} chave
 * @returns {crypto.DecipherGCM}
 */
function decifrador(cabecalho, etiqueta, chave) {
  if (!ehCifrado(cabecalho)) throw new ErroHttp(400, 'O arquivo não é uma cópia cifrada do SSC.');
  const iv = cabecalho.subarray(MARCA.length + TAMANHO_DO_SAL, CABECALHO);
  return crypto.createDecipheriv('aes-256-gcm', chave, iv).setAuthTag(etiqueta);
}

/** @param {Buffer} cabecalho @param {CifragemDaCopia | string} chaveOuSenha a cifragem guardada, ou a senha digitada @returns {Buffer} */
function chaveDoArquivo(cabecalho, chaveOuSenha) {
  if (typeof chaveOuSenha !== 'string') return Buffer.from(chaveOuSenha.chave, 'hex');
  return derivarChave(chaveOuSenha, cabecalho.subarray(MARCA.length, MARCA.length + TAMANHO_DO_SAL));
}

/**
 * Para "trazer para o servidor" uma cópia da pasta externa (com a chave guardada). Grava ao lado e só troca se a
 * etiqueta conferir: arquivo alterado ou de outra senha não vira um banco pela metade.
 * @param {string} origem @param {string} destino @param {CifragemDaCopia | string} chaveOuSenha @returns {void}
 */
function decifrarArquivo(origem, destino, chaveOuSenha) {
  const entrada = fs.openSync(origem, 'r');
  const { size } = fs.fstatSync(entrada);
  const [cabecalho, etiqueta] = [Buffer.alloc(CABECALHO), Buffer.alloc(TAMANHO_DA_ETIQUETA)];
  fs.readSync(entrada, cabecalho, 0, CABECALHO, 0);
  fs.readSync(entrada, etiqueta, 0, TAMANHO_DA_ETIQUETA, size - TAMANHO_DA_ETIQUETA);
  const temporario = `${destino}.decifrando`;
  const saida = fs.openSync(temporario, 'w', 0o600);
  try {
    const decifra = decifrador(cabecalho, etiqueta, chaveDoArquivo(cabecalho, chaveOuSenha));
    copiarTransformando(entrada, saida, { de: CABECALHO, ate: size - TAMANHO_DA_ETIQUETA }, (pedaco) => decifra.update(pedaco));
    fs.writeSync(saida, decifra.final());
  } catch (erro) {
    if (erro instanceof ErroHttp) throw erro;
    throw new ErroHttp(400, ERRADA);
  } finally {
    fs.closeSync(entrada);
    fs.closeSync(saida);
  }
  fs.renameSync(temporario, destino);
}

/** Uma cópia cifrada enviada pelo painel (já na memória), com a senha digitada. @param {Buffer} conteudo @param {string} senha @returns {Buffer} */
function decifrarConteudo(conteudo, senha) {
  try {
    const decifra = decifrador(conteudo.subarray(0, CABECALHO), conteudo.subarray(-TAMANHO_DA_ETIQUETA), chaveDoArquivo(conteudo, senha));
    return Buffer.concat([decifra.update(conteudo.subarray(CABECALHO, -TAMANHO_DA_ETIQUETA)), decifra.final()]);
  } catch (erro) {
    if (erro instanceof ErroHttp) throw erro;
    throw new ErroHttp(400, ERRADA);
  }
}

module.exports = { cifragemDaSenha, cifrarArquivo, decifrarArquivo, decifrarConteudo, ehCifrado };
