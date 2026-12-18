// Reduzir o prazo de retenção (LGPD) apaga, na manutenção seguinte, os nomes e contatos de pacientes mais antigos:
// não tem volta. Antes de salvar um prazo menor, o painel mostra quantos registros serão atingidos e pede confirmação.
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { comPlural } from '../../../shared/plural.js';
import { confirmar } from '../../nucleo/confirmacao.js';

/** @param {number} antes dias (0 = nunca apagar) @param {number} depois @returns {boolean} */
const prazoDiminuiu = (antes, depois) => depois > 0 && (antes === 0 || depois < antes);

/**
 * @param {string | undefined} salvo o prazo gravado @param {string} escolhido o do formulário
 * @returns {Promise<boolean>} true se pode salvar (o prazo não diminuiu, ou a pessoa confirmou)
 */
export async function confirmarReducaoDaRetencao(salvo, escolhido) {
  const [antes, depois] = [Number(salvo) || 0, Number(escolhido) || 0];
  if (!prazoDiminuiu(antes, depois)) return true;
  /** @type {{ senhas: number, agendamentos: number, lista_de_espera: number }} */
  const atingidos = await chamarApi(`/admin/retencao/previa?dias=${depois}`);
  const total = atingidos.senhas + atingidos.agendamentos + atingidos.lista_de_espera;
  const partes = [comPlural(atingidos.senhas, 'senha', 'senhas'), comPlural(atingidos.agendamentos, 'consulta', 'consultas'),
    comPlural(atingidos.lista_de_espera, 'pedido da lista de espera', 'pedidos da lista de espera')];
  return confirmar({
    titulo: 'Reduzir o prazo de retenção?', ok: `Reduzir para ${depois} dias`, cancelar: 'Manter o prazo de agora', perigo: true,
    mensagem: total
      ? `Na próxima manutenção (em até 6 horas), os nomes e contatos de pacientes de ${partes.join(', ')} serão apagados. Não dá para desfazer.`
      : 'Nenhum registro de agora passa do novo prazo; daqui em diante, os mais antigos que ele serão apagados.',
  });
}
