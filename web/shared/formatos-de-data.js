/** @param {number} numero @returns {string} */
const doisDigitos = (numero) => String(numero).padStart(2, '0');

/** @param {Date} [instante] @returns {string} AAAA-MM-DD no fuso deste aparelho */
export function dataIsoLocal(instante = new Date()) {
  return `${instante.getFullYear()}-${doisDigitos(instante.getMonth() + 1)}-${doisDigitos(instante.getDate())}`;
}

/** @param {Date} [instante] @returns {string} HH:MM */
export function horaMinutoLocal(instante = new Date()) {
  return `${doisDigitos(instante.getHours())}:${doisDigitos(instante.getMinutes())}`;
}

/** @param {string | null | undefined} dataHora AAAA-MM-DD HH:MM:SS @returns {string} HH:MM */
export function horaDe(dataHora) {
  return dataHora ? dataHora.slice(11, 16) : '';
}

/** @param {string | null | undefined} iso @returns {string} DD/MM/AAAA */
export function dataBrasileira(iso) {
  return iso ? iso.slice(0, 10).split('-').reverse().join('/') : '';
}

/** O servidor grava "AAAA-MM-DD HH:MM:SS" no horário local. @param {string} dataHora @returns {number} */
export function instanteDe(dataHora) {
  return new Date(dataHora.replace(' ', 'T')).getTime();
}

/** @param {string | null | undefined} dataHora @param {number} [agora] @returns {number} */
export function minutosDesde(dataHora, agora = Date.now()) {
  if (!dataHora) return 0;
  return Math.max(0, Math.round((agora - instanteDe(dataHora)) / 60000));
}

/** @param {string} inicio @param {string} fim @returns {number} */
export function minutosEntre(inicio, fim) {
  return Math.max(0, Math.round((instanteDe(fim) - instanteDe(inicio)) / 60000));
}
