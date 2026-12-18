/** @import { DadosDoFormulario, PedidoDeEspera } from '../../tipos-do-painel' */
import { confirmar } from '../../nucleo/confirmacao.js';
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { mostrarAviso } from '../../../shared/avisos-na-tela.js';
import { escaparHtml } from '../../../shared/escapar-html.js';
import { estadoDoPainel } from '../../nucleo/estado-do-painel.js';
import { abrirJanela } from '../../nucleo/janela-modal.js';
import { renderizar } from '../../nucleo/renderizacao.js';

const PERIODOS = [['qualquer', 'Qualquer período'], ['manha', 'Manhã (antes do meio-dia)'], ['tarde', 'Tarde (a partir do meio-dia)']];
const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

/** @param {PedidoDeEspera | null} pedido @returns {string} */
function campos(pedido) {
  const profissionais = estadoDoPainel.profissionais.filter(({ ativo, id }) => ativo || id === pedido?.profissional_id);
  const opcoes = profissionais.map(({ id, nome }) => `<option value="${id}" ${id === pedido?.profissional_id ? 'selected' : ''}>${escaparHtml(nome)}</option>`).join('');
  const dias = new Set((pedido?.dias_semana ?? '').split(',').filter(Boolean).map(Number));
  /** @param {'paciente' | 'telefone' | 'observacoes'} campo */
  const valor = (campo) => escaparHtml(pedido?.[campo] || '');
  return `
      <div class="grade formulario">
        <label>Nome do paciente <input name="paciente" required maxlength="120" value="${valor('paciente')}"></label>
        <label>Telefone <input name="telefone" maxlength="30" inputmode="tel" value="${valor('telefone')}"></label>
      </div>
      <div class="grade formulario">
        <label>Profissional <select name="profissional_id"><option value="">Qualquer profissional</option>${opcoes}</select></label>
        <label>Período <select name="periodo">${PERIODOS.map(([id, nome]) => `<option value="${id}" ${id === (pedido?.periodo ?? 'qualquer') ? 'selected' : ''}>${nome}</option>`).join('')}</select></label>
      </div>
      <fieldset class="dias-da-espera"><legend>Dias da semana <span class="dica">(nenhum marcado: qualquer dia)</span></legend>
        ${DIAS.map((nome, dia) => `<label class="linha-check"><input type="checkbox" name="dia_${dia}" ${dias.has(dia) ? 'checked' : ''}> ${nome}</label>`).join('')}
      </fieldset>
      <label>Observações <textarea name="observacoes" rows="2" maxlength="500">${valor('observacoes')}</textarea></label>`;
}

/** As caixas dia_0 … dia_6 viram a lista de dias da semana. @param {DadosDoFormulario} dados @returns {Record<string, unknown>} */
function corpoDoPedido(dados) {
  const diasSemana = DIAS.map((_, dia) => dia).filter((dia) => dados[`dia_${dia}`] === true);
  return {
    paciente: dados.paciente, telefone: dados.telefone, profissional_id: dados.profissional_id || null,
    periodo: dados.periodo, dias_semana: diasSemana, observacoes: dados.observacoes,
  };
}

/** @param {PedidoDeEspera | null} [pedido] null para um pedido novo @returns {void} */
export function abrirPedidoDeEspera(pedido = null) {
  abrirJanela({
    titulo: pedido ? 'Editar pedido da lista de espera' : 'Adicionar à lista de espera',
    ok: pedido ? 'Salvar' : 'Adicionar',
    largo: true,
    corpo: campos(pedido),
    aoConfirmar: async (dados) => {
      await chamarApi(pedido ? `/lista-de-espera/${pedido.id}` : '/lista-de-espera', { metodo: pedido ? 'PUT' : 'POST', corpo: corpoDoPedido(dados) });
      mostrarAviso(pedido ? 'Pedido atualizado.' : `${String(dados.paciente).trim()} entrou na lista de espera.`, 'ok');
      renderizar();
    },
  });
}

/** @param {PedidoDeEspera} pedido @param {'desistiu' | 'aguardando'} situacao @returns {Promise<void>} */
export async function mudarSituacaoDoPedido(pedido, situacao) {
  if (situacao === 'desistiu' && !(await confirmar({ titulo: `${pedido.paciente} desistiu de esperar?`, ok: 'Encerrar o pedido', mensagem: 'O pedido sai da lista de espera.' }))) return;
  await chamarApi(`/lista-de-espera/${pedido.id}/situacao`, { metodo: 'POST', corpo: { situacao } });
  mostrarAviso(situacao === 'desistiu' ? 'Pedido encerrado.' : `${pedido.paciente} voltou para a lista de espera.`, 'ok');
  renderizar();
}
