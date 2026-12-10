/** @import { ConfiguracaoPublica } from '../../tipos-do-painel' */

const HORA_MINUTO = /^([01]\d|2[0-3]):[0-5]\d$/;

/** @param {string} horaMinuto @returns {number} */
const emMinutos = (horaMinuto) => {
  const [horas, minutos] = horaMinuto.split(':').map(Number);
  return horas * 60 + minutos;
};

/** @param {number} minutos @returns {string} */
const emHoraMinuto = (minutos) => `${String(Math.floor(minutos / 60)).padStart(2, '0')}:${String(minutos % 60).padStart(2, '0')}`;

/** Horários oferecidos: do início ao fim da agenda, no intervalo configurado. @param {ConfiguracaoPublica} configuracao @returns {string[]} */
export function horariosDaAgenda({ agenda_inicio: inicio = '07:00', agenda_fim: fim = '18:00', agenda_intervalo: intervalo = 30 }) {
  const passo = Number(intervalo) || 30;
  const total = Math.max(0, Math.ceil((emMinutos(fim) - emMinutos(inicio)) / passo));
  return Array.from({ length: total }, (_, posicao) => emHoraMinuto(emMinutos(inicio) + posicao * passo));
}

/** @param {string} inicio @param {string} fim @param {number} passo @returns {string[]} de inicio até antes de fim */
function horariosEntre(inicio, fim, passo) {
  const total = Math.max(0, Math.ceil((emMinutos(fim) - emMinutos(inicio)) / passo));
  return Array.from({ length: total }, (_, posicao) => emHoraMinuto(emMinutos(inicio) + posicao * passo));
}

/**
 * Horários oferecidos ao profissional no dia: os intervalos do horário próprio dele (no passo da agenda),
 * ou o horário da clínica. Dia em que ele não atende: nenhum.
 * @param {ConfiguracaoPublica} configuracao @param {Record<string, [string, string][]> | null | undefined} horario @param {string} data AAAA-MM-DD
 * @returns {string[]}
 */
export function horariosDoDia(configuracao, horario, data) {
  if (!horario) return horariosDaAgenda(configuracao);
  const passo = Number(configuracao.agenda_intervalo) || 30;
  const diaDaSemana = new Date(`${data}T12:00:00`).getDay();
  return (horario[String(diaDaSemana)] ?? []).flatMap(([inicio, fim]) => horariosEntre(inicio, fim, passo));
}

/** @param {string} valor @returns {boolean} */
export const ehHoraMinuto = (valor) => HORA_MINUTO.test(valor);

/** Digitação do encaixe: só números, com os dois-pontos colocados sozinhos. @param {string} digitado @returns {string} */
export function formatarEncaixe(digitado) {
  const numeros = digitado.replace(/\D/g, '').slice(0, 4);
  return numeros.length > 2 ? `${numeros.slice(0, 2)}:${numeros.slice(2)}` : numeros;
}
