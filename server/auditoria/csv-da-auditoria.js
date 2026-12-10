/** @import { RegistroDeAuditoria } from '../tipos' */
const { documentoCsv, linhaCsv } = require('../comum/csv');
const { USUARIO_SISTEMA } = require('./filtro-sql-da-auditoria');

/** @param {RegistroDeAuditoria[]} registros @returns {string} */
function gerarCsvDaAuditoria(registros) {
  const linhas = registros.map(({ id, quando, usuario, acao, detalhe, ip, hash }) => (
    linhaCsv([id, quando, usuario || USUARIO_SISTEMA, acao, detalhe, ip, hash])));
  return documentoCsv(['id;quando;usuario;acao;detalhe;ip;hash', ...linhas]);
}

module.exports = { gerarCsvDaAuditoria };
