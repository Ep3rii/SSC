/** @import { Agendamento, Senha } from '../../tipos-do-painel' */

/** O que a última versão desenhada da tela mostrava: os botões agem sobre isso. */
export const atendimentoNaTela = {
  /** @type {Senha | null} */
  atual: null,
  /** @type {'recepcao' | 'consultorio'} */
  fila: 'recepcao',
  /** @type {Senha | null} */
  proxima: null,
  /** @type {Senha[]} */
  aguardando: [],
  /** @type {Agendamento[]} */
  agendados: [],
};
