// Os arquivos da clínica que não estão no banco vão dentro de cada backup, numa tabela só do backup: os logos, as
// imagens e vídeos da TV e o certificado da autoridade da clínica (com a chave dela). Assim o backup é completo
// e tudo o que já existe (lista, cópia externa, cópia cifrada, enviar, trazer, restaurar) passa a levá-los. Num
// computador novo, restaurar traz de volta os logos e os vídeos, e as TVs, os tablets e o programa do totem
// continuam confiando no servidor, porque a autoridade é a mesma.
/** @import { BancoDeDados } from '../banco/banco-de-dados' */
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const TABELA = 'arquivos_do_backup';
/** As pastas inteiras (logos, perfis de aparência, logo impresso, mídia da TV) e o certificado da autoridade. */
const PASTAS_GUARDADAS = ['marca', 'midia-da-tv'];
const ARQUIVOS_GUARDADOS = ['https/ac.crt', 'https/ac.key'];
/** Emitido de novo pela autoridade restaurada, para os IPs desta máquina. */
const CERTIFICADOS_DO_SERVIDOR = ['https/servidor.crt', 'https/servidor.key'];
const CAMINHO_PERMITIDO = /^(?:marca|midia-da-tv)\/[\w.-]+(?:\/[\w.-]+)*$|^https\/ac\.(?:crt|key)$/;

/** @param {string} pasta @param {string} relativa @returns {string[]} os arquivos, com o caminho relativo em barras normais */
function arquivosDaPasta(pasta, relativa) {
  const absoluta = path.join(pasta, relativa);
  if (!fs.existsSync(absoluta)) return [];
  return fs.readdirSync(absoluta, { withFileTypes: true }).flatMap((item) => {
    const caminho = `${relativa}/${item.name}`;
    if (item.isDirectory()) return arquivosDaPasta(pasta, caminho);
    return item.isFile() ? [caminho] : [];
  });
}

/** @param {string} pastaDeDados @returns {string[]} o que vai no backup, dos que existem */
function listarArquivosDaInstalacao(pastaDeDados) {
  const avulsos = ARQUIVOS_GUARDADOS.filter((caminho) => fs.existsSync(path.join(pastaDeDados, caminho)));
  return [...PASTAS_GUARDADAS.flatMap((pasta) => arquivosDaPasta(pastaDeDados, pasta)), ...avulsos].filter((caminho) => CAMINHO_PERMITIDO.test(caminho));
}

/**
 * Grava os arquivos dentro de um backup recém-copiado (antes de ele ir para a lista).
 * @param {string} arquivoDoBackup @param {string} pastaDeDados @returns {void}
 */
function guardarArquivosNoBackup(arquivoDoBackup, pastaDeDados) {
  const conexao = new DatabaseSync(arquivoDoBackup);
  try {
    conexao.exec(`CREATE TABLE IF NOT EXISTS ${TABELA} (caminho TEXT PRIMARY KEY, conteudo BLOB NOT NULL)`);
    const inserir = conexao.prepare(`INSERT OR REPLACE INTO ${TABELA} (caminho, conteudo) VALUES (?, ?)`);
    conexao.exec('BEGIN');
    for (const caminho of listarArquivosDaInstalacao(pastaDeDados)) inserir.run(caminho, fs.readFileSync(path.join(pastaDeDados, caminho)));
    conexao.exec('COMMIT');
  } finally {
    conexao.close();
  }
}

/** @param {string} destino @param {Uint8Array} conteudo @param {boolean} secreto @returns {void} grava ao lado e troca de uma vez */
function gravarNoLugar(destino, conteudo, secreto) {
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  fs.writeFileSync(`${destino}.restaurando`, conteudo, { mode: secreto ? 0o600 : 0o644 });
  fs.renameSync(`${destino}.restaurando`, destino);
}

/**
 * Depois de restaurar um backup: os arquivos guardados nele voltam para a pasta de dados, e a tabela sai do banco em
 * uso (os próximos backups a criam de novo, com os arquivos de então). Backups anteriores à 2.45 não têm a tabela.
 * @param {BancoDeDados} banco o já restaurado @param {string} pastaDeDados
 * @returns {{ arquivos: number, certificado: boolean }} quantos voltaram e se o certificado da clínica estava entre eles
 */
function devolverArquivosDoBackup(banco, pastaDeDados) {
  if (!banco.buscarUm("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?", TABELA)) return { arquivos: 0, certificado: false };
  /** @type {{ caminho: string, conteudo: Uint8Array }[]} */
  const guardados = banco.buscarTodos(`SELECT caminho, conteudo FROM ${TABELA}`);
  // um caminho fora das pastas da clínica (arquivo adulterado) não é gravado
  const validos = guardados.filter(({ caminho }) => CAMINHO_PERMITIDO.test(caminho) && !caminho.split('/').includes('..'));
  for (const { caminho, conteudo } of validos) gravarNoLugar(path.join(pastaDeDados, ...caminho.split('/')), conteudo, caminho.endsWith('.key'));
  const certificado = validos.some(({ caminho }) => caminho === 'https/ac.key');
  if (certificado) CERTIFICADOS_DO_SERVIDOR.forEach((caminho) => fs.rmSync(path.join(pastaDeDados, caminho), { force: true }));
  banco.executarScript(`DROP TABLE ${TABELA}; VACUUM;`);
  return { arquivos: validos.length, certificado };
}

module.exports = { devolverArquivosDoBackup, guardarArquivosNoBackup, listarArquivosDaInstalacao };
