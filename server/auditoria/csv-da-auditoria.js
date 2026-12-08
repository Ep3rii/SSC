/** @import { RegistroDeAuditoria } from '../tipos' */
const { USUARIO_SISTEMA } = require('./filtro-sql-da-auditoria');

// sem a marca BOM o Excel abre os acentos errados
const BOM_UTF8 = '﻿';
const INICIO_DE_FORMULA = /^[=+\-@\t\r]/;

/** @param {unknown} valor @returns {string} */
function campoCsv(valor) {
  const texto = String(valor ?? '');
  // o Excel executaria como fórmula um texto iniciado por = + - @
  const seguro = INICIO_DE_FORMULA.test(texto) ? `'${texto}` : texto;
  return `"${seguro.replace(/"/g, '""')}"`;
}

/** @param {RegistroDeAuditoria[]} registros @returns {string} */
function gerarCsvDaAuditoria(registros) {
  const linhas = registros.map(({ id, quando, usuario, acao, detalhe, ip, hash }) => (
    [id, quando, usuario || USUARIO_SISTEMA, acao, detalhe, ip, hash].map(campoCsv).join(';')));
  return BOM_UTF8 + ['id;quando;usuario;acao;detalhe;ip;hash', ...linhas].join('\r\n');
}

module.exports = { gerarCsvDaAuditoria };
