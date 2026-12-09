import { escaparHtml } from './escapar-html.js';

/** @type {Record<string, string>} */
export const ROTULO_DO_STATUS = {
  aguardando: 'Aguardando',
  chamada: 'Chamada',
  em_atendimento: 'Em atendimento',
  finalizada: 'Finalizada',
  ausente: 'Ausente',
  cancelada: 'Cancelada',
  agendado: 'Agendado',
  chegou: 'Chegou',
  atendido: 'Atendido',
  faltou: 'Faltou',
  cancelado: 'Cancelado',
};

/** @param {string | null | undefined} status @returns {string} HTML */
export function seloDeStatus(status) {
  return `<span class="selo ${escaparHtml(status)}">${escaparHtml(ROTULO_DO_STATUS[status ?? ''] || status)}</span>`;
}
