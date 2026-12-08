/** @param {number} numero @returns {string} */
const doisDigitos = (numero) => String(numero).padStart(2, '0');

/** @param {Date} instante @returns {string} AAAA-MM-DD no fuso do servidor */
function dataLocal(instante) {
  return `${instante.getFullYear()}-${doisDigitos(instante.getMonth() + 1)}-${doisDigitos(instante.getDate())}`;
}

/** @param {Date} instante @returns {string} AAAA-MM-DD HH:MM:SS no fuso do servidor */
function dataHoraLocal(instante) {
  const hora = [instante.getHours(), instante.getMinutes(), instante.getSeconds()].map(doisDigitos).join(':');
  return `${dataLocal(instante)} ${hora}`;
}

/** @param {Date} instante @param {number} dias @returns {string} */
function dataLocalDiasAntes(instante, dias) {
  const anterior = new Date(instante);
  anterior.setDate(anterior.getDate() - dias);
  return dataLocal(anterior);
}

/** @param {Date} instante @param {number} segundos @returns {string} */
function dataHoraLocalSegundosAntes(instante, segundos) {
  return dataHoraLocal(new Date(instante.getTime() - segundos * 1000));
}

module.exports = { dataLocal, dataHoraLocal, dataLocalDiasAntes, dataHoraLocalSegundosAntes };
