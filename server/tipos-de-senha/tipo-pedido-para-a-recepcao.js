/** @import { CorpoDaRequisicao, TipoDeSenha, TipoDeSenhaNoTotem } from '../tipos' */
/** @import { RepositorioDeTiposDeSenha } from './repositorio-de-tipos-de-senha' */
const { inteiroOuNulo } = require('../comum/campos-da-requisicao');

const PEDIDOS_DE_PREFERENCIAL = [true, 1, '1', 'preferencial'];

/**
 * Tipo da senha da recepção pedido pelo totem ou pelo painel. Telas abertas antes da v2.7 (ainda em cache)
 * mandam só "normal" ou "preferencial": vale o primeiro tipo ativo com essa preferência.
 * @param {CorpoDaRequisicao} corpo
 * @param {RepositorioDeTiposDeSenha} tiposDeSenha
 * @returns {TipoDeSenha}
 */
function tipoPedidoParaARecepcao(corpo, tiposDeSenha) {
  const tipoId = inteiroOuNulo(corpo.tipo_id);
  if (tipoId) return tiposDeSenha.exigirAtivo(tipoId);
  return tiposDeSenha.exigirAtivoPorPreferencia(PEDIDOS_DE_PREFERENCIAL.includes(/** @type {any} */ (corpo.prioridade)));
}

/** @param {TipoDeSenha} tipo @returns {TipoDeSenhaNoTotem} */
const tipoParaOTotem = ({ id, nome, letra, descricao, preferencial, cor }) => ({
  id, nome, letra, descricao, preferencial: Boolean(preferencial), cor: cor ?? null,
});

module.exports = { tipoPedidoParaARecepcao, tipoParaOTotem };
