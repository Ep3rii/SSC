// O que a cópia do backup faz na pasta escolhida (pen drive, HD externo, pasta da rede). São chamadas síncronas do fs
// e podem travar por muito tempo com a rede fora do ar: rodam na thread da pasta da cópia (trabalho-da-pasta-da-copia.js),
// nunca na thread principal.
/** @import { CopiaDoBackupListada, EspacoEmDisco } from '../tipos' */
/** @import { CifragemDaCopia } from './backup-cifrado' */
const fs = require('node:fs');
const path = require('node:path');
const { ErroHttp } = require('../comum/erro-http');
const { cifrarArquivo, decifrarArquivo } = require('./backup-cifrado');

/** Dentro da pasta escolhida: os backups ficam juntos, sem misturar com os arquivos do pen drive. */
const SUBPASTA = 'SSC-backups';
/** O backup do dia, puro ou cifrado (cópia protegida com senha). */
const ARQUIVO_DE_BACKUP = /^ssc-\d{4}-\d{2}-\d{2}\.db(?:\.cifrado)?$/;
const EXTENSAO_CIFRADA = '.cifrado';

/** Windows (E:\, C:\Backups), rede (\\servidor\pasta) ou Linux (/media/pendrive). @param {string} caminho @returns {boolean} */
const ehCaminhoCompleto = (caminho) => path.isAbsolute(caminho) || /^\\\\[^\\]+\\[^\\]+/.test(caminho);

/** @param {string} destino @returns {void} */
function conferirGravavel(destino) {
  if (!ehCaminhoCompleto(destino)) {
    throw new ErroHttp(400, `Informe o caminho completo da pasta (ex.: E:\\ ou \\\\servidor\\backups); recebido "${destino.slice(0, 60)}".`);
  }
  if (!fs.existsSync(destino) || !fs.statSync(destino).isDirectory()) {
    throw new ErroHttp(400, `A pasta ${destino} não foi encontrada: confira se o pen drive está conectado ou se a pasta da rede está acessível.`);
  }
  const teste = path.join(destino, `.ssc-teste-${process.pid}`);
  try {
    fs.writeFileSync(teste, 'ok');
    fs.rmSync(teste, { force: true });
  } catch {
    throw new ErroHttp(400, `Sem permissão para gravar em ${destino}: escolha outra pasta ou libere a gravação para o SSC.`);
  }
}

/**
 * Grava ao lado e troca de uma vez, e apaga as cópias além dos dias mantidos.
 * @param {{ origem: string, destino: string, nome: string, cifragem: CifragemDaCopia | null, diasMantidos: number }} pedido
 *   origem: o backup no servidor; nome: o nome dele
 * @returns {string | null} o nome da cópia, ou null se a do dia já estava lá
 */
function copiar({ origem, destino, nome, cifragem, diasMantidos }) {
  conferirGravavel(destino);
  const pasta = path.join(destino, SUBPASTA);
  // o do dia já está lá (puro ou cifrado)
  if ([nome, `${nome}${EXTENSAO_CIFRADA}`].some((jaCopiado) => fs.existsSync(path.join(pasta, jaCopiado)))) return null;
  const nomeDaCopia = cifragem ? `${nome}${EXTENSAO_CIFRADA}` : nome;
  const final = path.join(pasta, nomeDaCopia);
  fs.mkdirSync(pasta, { recursive: true });
  if (cifragem) cifrarArquivo(origem, `${final}.novo`, cifragem);
  else fs.copyFileSync(origem, `${final}.novo`);
  fs.renameSync(`${final}.novo`, final);
  const copias = fs.readdirSync(pasta).filter((arquivo) => ARQUIVO_DE_BACKUP.test(arquivo)).sort();
  for (const antiga of copias.slice(0, -diasMantidos)) fs.rmSync(path.join(pasta, antiga), { force: true });
  return nomeDaCopia;
}

/** @param {string} destino @returns {CopiaDoBackupListada[]} vazia se a pasta não existe */
function listar(destino) {
  const pasta = path.join(destino, SUBPASTA);
  if (!fs.existsSync(pasta)) return [];
  return fs.readdirSync(pasta).filter((nome) => ARQUIVO_DE_BACKUP.test(nome)).map((nome) => {
    const { size, mtime } = fs.statSync(path.join(pasta, nome));
    return { nome, criadoEm: mtime.toISOString(), tamanho: size };
  });
}

/** @param {string} destino @returns {EspacoEmDisco | null} null se a pasta não existe (pen drive tirado) */
function medir(destino) {
  if (!fs.existsSync(destino)) return null;
  const { bavail, blocks, bsize } = fs.statfsSync(destino);
  return { livre: bavail * bsize, total: blocks * bsize };
}

/** Só nomes de backup diário: nada de "../" chegando a outros arquivos. @param {string} destino @param {string} nome @returns {string} */
function exigirCopia(destino, nome) {
  const caminho = path.join(destino, SUBPASTA, path.basename(nome));
  if (!ARQUIVO_DE_BACKUP.test(nome) || !fs.existsSync(caminho)) throw new ErroHttp(404, `Backup não encontrado na cópia: "${nome.slice(0, 60)}".`);
  return caminho;
}

/**
 * Traz uma cópia para um arquivo do servidor. Para baixar, vem como está; para restaurar (decifrar), a cifrada volta
 * decifrada com a chave guardada.
 * @param {{ destino: string, nome: string, saida: string, decifrar: boolean, cifragem: CifragemDaCopia | null }} pedido
 * @returns {void}
 */
function trazer({ destino, nome, saida, decifrar, cifragem }) {
  const caminho = exigirCopia(destino, nome);
  if (!decifrar || !nome.endsWith(EXTENSAO_CIFRADA)) {
    fs.copyFileSync(caminho, saida);
    return;
  }
  if (!cifragem) throw new ErroHttp(400, 'Esta cópia é protegida com senha: baixe-a e use "Enviar backup", informando a senha dela.');
  try {
    decifrarArquivo(caminho, saida, cifragem);
  } catch {
    throw new ErroHttp(400, 'Esta cópia foi protegida com outra senha: baixe-a e use "Enviar backup", informando a senha dela.');
  }
}

/** O que a thread sabe fazer, pelo nome. */
const OPERACOES_DA_PASTA = { conferirGravavel, copiar, listar, medir, trazer };

module.exports = { ARQUIVO_DE_BACKUP, OPERACOES_DA_PASTA };
