// Datas AAAA-MM-DD calculadas em UTC: o fuso e o horário de verão nunca mudam o dia.
const DIA_MS = 86_400_000;

/** @param {number} numero @returns {string} */
const doisDigitos = (numero) => String(numero).padStart(2, '0');

/** @param {Date} data em UTC @returns {string} */
const isoDaDataUtc = (data) => `${data.getUTCFullYear()}-${doisDigitos(data.getUTCMonth() + 1)}-${doisDigitos(data.getUTCDate())}`;

/** @param {string} iso @returns {Date} meia-noite UTC do dia */
const dataUtcDoIso = (iso) => new Date(`${iso}T00:00:00Z`);

/** @param {string} iso @param {number} dias @returns {string} */
const somarDiasAoIso = (iso, dias) => isoDaDataUtc(new Date(dataUtcDoIso(iso).getTime() + dias * DIA_MS));

/** @param {string} iso @returns {number} 0 = domingo ... 6 = sábado */
const diaDaSemanaDoIso = (iso) => dataUtcDoIso(iso).getUTCDay();

/**
 * O mesmo dia do mês, alguns meses depois; dia 31 vira o último dia dos meses mais curtos.
 * @param {string} iso @param {number} meses @returns {string}
 */
function somarMesesAoIso(iso, meses) {
  const [ano, mes, dia] = iso.split('-').map(Number);
  const destino = new Date(Date.UTC(ano, mes - 1 + meses, 1));
  const ultimoDia = new Date(Date.UTC(destino.getUTCFullYear(), destino.getUTCMonth() + 1, 0)).getUTCDate();
  destino.setUTCDate(Math.min(dia, ultimoDia));
  return isoDaDataUtc(destino);
}

/** @param {string} iso @returns {string} DD/MM/AAAA */
const dataBrasileiraDoIso = (iso) => iso.split('-').reverse().join('/');

module.exports = { dataBrasileiraDoIso, diaDaSemanaDoIso, isoDaDataUtc, somarDiasAoIso, somarMesesAoIso };
