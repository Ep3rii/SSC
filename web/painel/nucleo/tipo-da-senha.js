/** @import { Senha } from '../tipos-do-painel' */

/** @type {Record<string, string>} */
export const ROTULO_DO_TIPO = { normal: 'Normal', preferencial: 'Preferencial', agendada: 'Agendada' };

/** @param {Pick<Senha, 'prioridade' | 'agendamento_id'>} senha @returns {'normal' | 'preferencial' | 'agendada'} */
export function tipoDaSenha({ prioridade, agendamento_id: agendamentoId }) {
  if (prioridade) return 'preferencial';
  return agendamentoId ? 'agendada' : 'normal';
}

/** @param {Pick<Senha, 'prioridade' | 'agendamento_id'>} senha @returns {string} */
export const rotuloDoTipo = (senha) => ROTULO_DO_TIPO[tipoDaSenha(senha)];
