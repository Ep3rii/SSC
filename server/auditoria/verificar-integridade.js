/** @import { RegistroDeAuditoria } from '../tipos' */
const { hashDoRegistro } = require('./hash-do-registro');

/** @typedef {{ integra: boolean, verificados: number, problema_id: number | null, motivo?: string }} ResultadoDaIntegridade */

/** @param {RegistroDeAuditoria} registro @param {string | null} hashAnterior @returns {string | null} */
function problemaNoRegistro(registro, hashAnterior) {
  if (hashAnterior !== null && registro.hash_anterior !== hashAnterior) return 'registro anterior alterado ou removido';
  return hashDoRegistro(registro) === registro.hash ? null : 'registro alterado';
}

/**
 * A cadeia começa no registro mais antigo que restou: a limpeza por prazo não conta como adulteração.
 * @param {Iterable<RegistroDeAuditoria>} registros em ordem de id
 * @returns {ResultadoDaIntegridade}
 */
function verificarIntegridade(registros) {
  /** @type {string | null} */
  let hashAnterior = null;
  let verificados = 0;
  for (const registro of registros) {
    const motivo = problemaNoRegistro(registro, hashAnterior);
    if (motivo) return { integra: false, verificados, problema_id: registro.id, motivo };
    hashAnterior = registro.hash;
    verificados += 1;
  }
  return { integra: true, verificados, problema_id: null };
}

module.exports = { verificarIntegridade };
