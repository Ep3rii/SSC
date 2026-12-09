/** @import { RegistroDeAuditoria } from '../tipos' */
const crypto = require('node:crypto');

/**
 * A ordem e o formato dos campos não podem mudar: invalidariam os hashes já gravados nas clínicas.
 * @param {Omit<RegistroDeAuditoria, 'id' | 'hash'>} registro
 * @returns {string}
 */
function hashDoRegistro({ quando, usuario_id: usuarioId, usuario, acao, detalhe, ip, hash_anterior: hashAnterior }) {
  const conteudo = JSON.stringify([quando, usuarioId, usuario, acao, detalhe, ip, hashAnterior ?? '']);
  return crypto.createHash('sha256').update(conteudo).digest('hex');
}

module.exports = { hashDoRegistro };
