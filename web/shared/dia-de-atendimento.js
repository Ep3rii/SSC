import { dataIsoLocal } from './formatos-de-data.js';

/**
 * O relógio deslocado para o dia de atendimento: com início às 06:00, às 02:00 do dia 19 ainda é o dia 18 (clínicas
 * que atendem de madrugada). Serve aos atalhos de período, que contam a partir de "agora".
 * @param {string | undefined} inicioDoDia HH:MM; vazio ou "00:00" é o calendário
 * @param {Date} [agora]
 * @returns {Date}
 */
export function instanteDoDiaDeAtendimento(inicioDoDia, agora = new Date()) {
  const [horas, minutos] = String(inicioDoDia || '00:00').split(':').map(Number);
  return new Date(agora.getTime() - ((horas || 0) * 60 + (minutos || 0)) * 60_000);
}

/**
 * O dia de atendimento: o mesmo cálculo de server/comum/dia-de-atendimento.js, que define o dia de cada senha.
 * @param {string | undefined} inicioDoDia HH:MM @param {Date} [agora] @returns {string} AAAA-MM-DD
 */
export const diaDeAtendimento = (inicioDoDia, agora = new Date()) => dataIsoLocal(instanteDoDiaDeAtendimento(inicioDoDia, agora));
