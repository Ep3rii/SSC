/** @import { Agendamento, Senha } from '../../tipos-do-painel' */
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { mostrarAviso } from '../../../shared/avisos-na-tela.js';
import { escaparHtml } from '../../../shared/escapar-html.js';
import { dataIsoLocal } from '../../../shared/formatos-de-data.js';
import { elemento } from '../../nucleo/elementos-da-pagina.js';
import { abrirJanela } from '../../nucleo/janela-modal.js';
import { opcoesDeConsultorio } from '../../nucleo/opcoes-de-consultorio.js';

/** @param {Agendamento} consulta @returns {string} */
const opcaoDoAgendado = (consulta) => {
  const profissional = consulta.profissional_nome ? ` · ${escaparHtml(consulta.profissional_nome)}` : '';
  return `<option value="${consulta.id}">${escaparHtml(consulta.hora)} · ${escaparHtml(consulta.paciente)}${profissional}</option>`;
};

/**
 * Do guichê para o consultório: com agendamento faz o check-in; sem, emite uma senha avulsa.
 * Em ambos a senha da recepção é finalizada.
 * @param {number} senhaId
 * @returns {Promise<void>}
 */
export async function abrirEncaminhamento(senhaId) {
  /** @type {Senha | undefined} */
  const senha = (/** @type {Senha[]} */ (await chamarApi('/senhas?fila=recepcao'))).find(({ id }) => id === senhaId);
  /** @type {Agendamento[]} */
  const agenda = (/** @type {Agendamento[]} */ (await chamarApi(`/agendamentos?data=${dataIsoLocal()}`))).filter((consulta) => ['agendado', 'faltou'].includes(consulta.status) && !consulta.senha_id);
  const codigo = escaparHtml(senha?.codigo || '');
  abrirJanela({
    titulo: `Encaminhar ${senha?.codigo || ''} ao consultório`,
    ok: 'Gerar senha do consultório',
    corpo: `
      <label>Paciente agendado hoje
        <select name="agendamento_id" id="enc-agendamento">
          <option value="">— Sem consulta marcada (encaixe ou avulso) —</option>
          ${agenda.map(opcaoDoAgendado).join('')}
        </select>
      </label>
      <div id="enc-avulso" class="modal-corpo">
        <label>Nome do paciente <input name="paciente" maxlength="120"></label>
        <label>Consultório <select name="consultorio_id">${opcoesDeConsultorio(null, { qualquer: true })}</select></label>
      </div>
      <label class="linha-check"><input type="checkbox" name="prioridade" ${senha?.prioridade ? 'checked' : ''}> Atendimento preferencial</label>
      <p class="dica">A senha ${codigo} será finalizada e uma nova senha (C…) entrará na fila do consultório.</p>`,
    aoConfirmar: async ({ agendamento_id: agendamentoId, paciente, consultorio_id: consultorioId, prioridade }) => {
      /** @type {Senha} */
      const nova = agendamentoId
        ? await chamarApi(`/agendamentos/${agendamentoId}/checkin`, { metodo: 'POST', corpo: { prioridade, senha_origem_id: senhaId } })
        : await chamarApi('/senhas', { metodo: 'POST', corpo: { fila: 'consultorio', paciente, consultorio_id: consultorioId, prioridade, senha_origem_id: senhaId } });
      mostrarAviso(`Senha ${nova.codigo} gerada para ${nova.paciente}.`, 'ok');
    },
  });
  const agendado = /** @type {HTMLSelectElement} */ (elemento('#enc-agendamento'));
  agendado.addEventListener('change', () => elemento('#enc-avulso').classList.toggle('oculto', Boolean(agendado.value)));
}
