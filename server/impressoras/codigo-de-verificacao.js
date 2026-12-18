const { createHash } = require('node:crypto');

/**
 * O código que o painel mostra ao lado do tablet e que o app mostra nas configurações dele. O app calcula com o
 * certificado que fixou no primeiro contato; o servidor, com o da clínica. Se alguém na rede se pôs no meio no primeiro
 * contato, o tablet fixou outro certificado e os códigos não batem. O mesmo cálculo está em
 * app-android/.../servidor/CertificadoDaClinica.kt: SHA-256 do certificado (DER) seguido do id do aparelho, os 3
 * primeiros bytes em hexadecimal, "A1B-2C3".
 * @param {Buffer} derDaAutoridade o certificado da autoridade da clínica, em DER
 * @param {string} idDoAparelho
 * @returns {string}
 */
function codigoDeVerificacao(derDaAutoridade, idDoAparelho) {
  const hexa = createHash('sha256').update(derDaAutoridade).update(idDoAparelho, 'utf8').digest('hex').slice(0, 6).toUpperCase();
  return `${hexa.slice(0, 3)}-${hexa.slice(3)}`;
}

module.exports = { codigoDeVerificacao };
