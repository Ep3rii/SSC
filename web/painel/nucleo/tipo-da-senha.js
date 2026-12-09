/** @import { Senha } from '../tipos-do-painel' */
import { escaparHtml } from '../../shared/escapar-html.js';

/** Senhas de consultório e as emitidas antes dos tipos cadastráveis (v2.7) não têm tipo_nome. @type {Record<string, string>} */
export const ROTULO_DO_TIPO = { normal: 'Normal', preferencial: 'Preferencial', agendada: 'Agendada' };

/**
 * Cor do marcador: a preferência vale mais que o tipo cadastrado.
 * @param {Pick<Senha, 'prioridade' | 'agendamento_id'>} senha
 * @returns {'normal' | 'preferencial' | 'agendada'}
 */
export function tipoDaSenha({ prioridade, agendamento_id: agendamentoId }) {
  if (prioridade) return 'preferencial';
  return agendamentoId ? 'agendada' : 'normal';
}

/**
 * Já escapado para HTML: o nome do tipo é cadastrado pela clínica.
 * @param {Pick<Senha, 'prioridade' | 'agendamento_id' | 'tipo_nome'>} senha
 * @returns {string}
 */
export const rotuloDoTipo = (senha) => escaparHtml(senha.tipo_nome || ROTULO_DO_TIPO[tipoDaSenha(senha)]);

/** Frase do resultado da emissão. @param {Pick<Senha, 'prioridade' | 'agendamento_id' | 'tipo_nome'>} senha @returns {string} já escapada */
export const descricaoDoAtendimento = (senha) => (senha.tipo_nome ? rotuloDoTipo(senha) : `Atendimento ${rotuloDoTipo(senha)}`);


export { estiloDaCorDoTipo } from '../../shared/cor-do-tipo.js';
