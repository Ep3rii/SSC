/** @import { BackupNaLista, ItemDeBackup } from '../tipos' */

/**
 * A lista do painel: cada backup uma vez, dizendo onde está. Os da cópia externa que o servidor já não tem
 * (apagados depois do prazo, ou servidor reinstalado) entram como automáticos, feitos pelo sistema.
 * @param {ItemDeBackup[]} doServidor
 * @param {{ nome: string, criadoEm: string, tamanho: number }[]} daCopia
 * @returns {BackupNaLista[]} do mais novo ao mais antigo
 */
function juntarBackups(doServidor, daCopia) {
  const naCopia = new Set(daCopia.map(({ nome }) => nome));
  const noServidor = new Set(doServidor.map(({ nome }) => nome));
  /** @type {BackupNaLista[]} */
  const doServidorComLocal = doServidor.map((item) => ({ ...item, locais: naCopia.has(item.nome) ? ['servidor', 'copia'] : ['servidor'] }));
  /** @type {BackupNaLista[]} */
  const soNaCopia = daCopia.filter(({ nome }) => !noServidor.has(nome))
    .map(({ nome, criadoEm, tamanho }) => ({ nome, tipo: 'automatico', criadoEm, tamanho, autor: null, locais: ['copia'] }));
  return [...doServidorComLocal, ...soNaCopia].sort((a, b) => b.criadoEm.localeCompare(a.criadoEm) || b.nome.localeCompare(a.nome));
}

module.exports = { juntarBackups };
