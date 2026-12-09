// Datas no formato AAAA-MM-DD, sem depender da página: usadas pelos calendários e testadas em unidade.
export const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export const DIAS_DA_SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const DIAS_CURTOS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const DIA_MS = 86_400_000;

/** @param {number} numero @returns {string} */
export const doisDigitos = (numero) => String(numero).padStart(2, '0');

/** @param {Date} data @returns {string} */
export const paraIso = (data) => `${data.getFullYear()}-${doisDigitos(data.getMonth() + 1)}-${doisDigitos(data.getDate())}`;

/** Meio-dia evita que o horário de verão empurre a data para o dia anterior. @param {string | null | undefined} iso @returns {Date | null} */
export const deIso = (iso) => (/^\d{4}-\d{2}-\d{2}$/.test(iso ?? '') ? new Date(`${iso}T12:00:00`) : null);

/** @param {Date} [agora] @returns {string} */
export const hojeEmIso = (agora = new Date()) => paraIso(agora);

/** @param {string | null | undefined} iso @param {number} dias @returns {string} */
export function somarDias(iso, dias) {
  const data = deIso(iso) ?? new Date();
  data.setDate(data.getDate() + dias);
  return paraIso(data);
}

/** @param {number} ano @param {number} mes 0 a 11 @returns {number} */
export const ultimoDiaDoMes = (ano, mes) => new Date(ano, mes + 1, 0).getDate();

/**
 * Muda o mês mantendo o dia; dia 31 vira o último dia do mês de destino.
 * @param {string} iso
 * @param {number} ano
 * @param {number} mes 0 a 11
 * @returns {string}
 */
export function mesmoDiaEm(iso, ano, mes) {
  const dia = Math.min(deIso(iso)?.getDate() ?? 1, ultimoDiaDoMes(ano, mes));
  return paraIso(new Date(ano, mes, dia, 12));
}

/** @param {number} dias @returns {string} */
function distanciaPorExtenso(dias) {
  return { [-1]: 'ontem', 0: 'hoje', 1: 'amanhã' }[dias] ?? '';
}

/**
 * @param {string | null | undefined} iso
 * @param {Date} [agora]
 * @returns {{ principal: string, curto: string, extra: string }} ex.: "sex, 4 de dezembro de 2026", "sex, 04/12/2026", "hoje"
 */
export function rotuloDaData(iso, agora = new Date()) {
  const data = deIso(iso);
  if (!data) return { principal: 'Escolher data', curto: 'Escolher data', extra: '' };
  const semana = DIAS_CURTOS[data.getDay()];
  const principal = `${semana}, ${data.getDate()} de ${MESES[data.getMonth()]} de ${data.getFullYear()}`;
  const curto = `${semana}, ${doisDigitos(data.getDate())}/${doisDigitos(data.getMonth() + 1)}/${data.getFullYear()}`;
  const hoje = /** @type {Date} */ (deIso(hojeEmIso(agora)));
  return { principal, curto, extra: distanciaPorExtenso(Math.round((data.getTime() - hoje.getTime()) / DIA_MS)) };
}

/** @typedef {{ min: string, max: string }} LimitesDaData campos vazios = sem limite */

/** @param {LimitesDaData} limites @param {string} iso @returns {boolean} */
export const dentroDoLimite = ({ min, max }, iso) => (!min || iso >= min) && (!max || iso <= max);

/** @param {LimitesDaData} limites @param {number} ano @param {number} mes @returns {boolean} algum dia do mês é permitido */
export function mesPermitido({ min, max }, ano, mes) {
  const inicio = `${ano}-${doisDigitos(mes + 1)}-01`;
  const fim = `${ano}-${doisDigitos(mes + 1)}-${doisDigitos(ultimoDiaDoMes(ano, mes))}`;
  return (!max || inicio <= max) && (!min || fim >= min);
}

/** @param {LimitesDaData} limites @param {number} ano @returns {boolean} */
export const anoPermitido = ({ min, max }, ano) => (!max || `${ano}-01-01` <= max) && (!min || `${ano}-12-31` >= min);

/** @param {Date} primeiroDoMes @returns {Date[]} 6 semanas, a partir do domingo anterior ao dia 1 */
export function diasDaGrade(primeiroDoMes) {
  return Array.from({ length: 42 }, (_, posicao) => {
    const dia = new Date(primeiroDoMes);
    dia.setDate(1 - primeiroDoMes.getDay() + posicao);
    return dia;
  });
}
