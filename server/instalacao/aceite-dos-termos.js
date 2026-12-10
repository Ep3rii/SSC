// Prova do aceite dos Termos de Licença de Uso, gravada pelos instaladores em <pasta de dados>/termos-aceitos.txt.
// Cada aceite acrescenta um bloco; os anteriores ficam. O install.sh lê a linha "Versão dos termos" do registro
// para não perguntar de novo quando os Termos não mudaram: não mude o formato dessa linha sem mudar o script.

const LINHA_DA_VERSAO = /^Versão dos termos: (\d+(?:\.\d+)+)/m;

/** @param {string} termos texto do TERMOS-DE-LICENCA.md @returns {string | null} ex.: "1.2" */
function versaoDosTermos(termos) {
  return termos.match(LINHA_DA_VERSAO)?.[1] ?? null;
}

/** @param {string} registro conteúdo do termos-aceitos.txt @returns {string | null} a versão do aceite mais recente */
function ultimaVersaoAceita(registro) {
  const versoes = [...registro.matchAll(new RegExp(LINHA_DA_VERSAO.source, 'gm'))].map((linha) => linha[1]);
  return versoes.at(-1) ?? null;
}

/** @param {number} numero @returns {string} */
const doisDigitos = (numero) => String(numero).padStart(2, '0');

/** Data e hora locais, com o fuso: o registro é lido por pessoas. @param {Date} quando @returns {string} ex.: 2026-12-10 14:05:09 (UTC-03:00) */
function dataHoraComFuso(quando) {
  const data = `${quando.getFullYear()}-${doisDigitos(quando.getMonth() + 1)}-${doisDigitos(quando.getDate())}`;
  const hora = `${doisDigitos(quando.getHours())}:${doisDigitos(quando.getMinutes())}:${doisDigitos(quando.getSeconds())}`;
  const minutos = -quando.getTimezoneOffset();
  const fuso = `${minutos < 0 ? '-' : '+'}${doisDigitos(Math.floor(Math.abs(minutos) / 60))}:${doisDigitos(Math.abs(minutos) % 60)}`;
  return `${data} ${hora} (UTC${fuso})`;
}

/**
 * @param {{ versaoDosTermos: string, quando: Date, usuario: string, forma: string, versaoDoSsc: string }} aceite
 * @returns {string} um bloco do registro, terminado por linha em branco
 */
function blocoDoAceite({ versaoDosTermos: versao, quando, usuario, forma, versaoDoSsc }) {
  return [
    'SSC — aceite dos Termos de Licença de Uso',
    `Versão dos termos: ${versao}`,
    `Aceito em: ${dataHoraComFuso(quando)}`,
    `Por: ${usuario}`,
    `Forma: ${forma}`,
    `Versão do SSC: ${versaoDoSsc}`,
    '',
    '',
  ].join('\n');
}

module.exports = { blocoDoAceite, ultimaVersaoAceita, versaoDosTermos };
