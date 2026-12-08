/** @import { RepositorioDeLocais } from '../locais/repositorio-de-locais' */
/** @import { CorpoDaRequisicao, NovaSenha } from '../tipos' */
const { exigirPreenchido, inteiroOuNulo, textoOuNulo } = require('../comum/campos-da-requisicao');

/** @param {CorpoDaRequisicao} corpo @param {RepositorioDeLocais} locais @param {number} usuarioId @returns {NovaSenha} */
function validarNovaSenha(corpo, locais, usuarioId) {
  /** @type {Pick<NovaSenha, 'origem' | 'prioridade' | 'senhaOrigemId' | 'usuarioId'>} */
  const comum = { origem: 'painel', prioridade: Boolean(corpo.prioridade), senhaOrigemId: inteiroOuNulo(corpo.senha_origem_id), usuarioId };
  // recepção pelo painel é contingência para quando o totem está fora
  if (corpo.fila === 'recepcao') return { ...comum, fila: 'recepcao' };
  const paciente = exigirPreenchido(textoOuNulo(corpo.paciente, 120), 'o nome do paciente');
  const consultorioId = inteiroOuNulo(corpo.consultorio_id);
  if (consultorioId) locais.exigirConsultorioAtivo(consultorioId);
  return { ...comum, fila: 'consultorio', paciente, consultorioId };
}

module.exports = { validarNovaSenha };
