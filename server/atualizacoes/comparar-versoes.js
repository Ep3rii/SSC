/** @param {string} versao "v2.13.0" ou "2.13.0" @returns {number[] | null} [2, 13, 0] */
function partesDaVersao(versao) {
  const achado = String(versao).trim().match(/^v?(\d+)\.(\d+)\.(\d+)$/);
  return achado ? achado.slice(1).map(Number) : null;
}

/** @param {string} candidata @param {string} atual @returns {boolean} true se candidata vem depois de atual */
function versaoEhMaisNova(candidata, atual) {
  const [nova, instalada] = [partesDaVersao(candidata), partesDaVersao(atual)];
  if (!nova || !instalada) return false;
  const diferenca = nova.map((parte, indice) => parte - instalada[indice]).find((delta) => delta !== 0);
  return (diferenca ?? 0) > 0;
}

module.exports = { versaoEhMaisNova, partesDaVersao };
