// "Bloquear horário": férias, congresso, cirurgia. Um profissional, um dia ou um período, o dia inteiro ou algumas horas.
/** @import { BloqueioDeAgenda, ConsultaEmConflito, DadosDoFormulario } from '../../tipos-do-painel' */
import { confirmar } from '../../nucleo/confirmacao.js';
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { mostrarAviso } from '../../../shared/avisos-na-tela.js';
import { escaparHtml } from '../../../shared/escapar-html.js';
import { dataIsoLocal } from '../../../shared/formatos-de-data.js';
import { elemento } from '../../nucleo/elementos-da-pagina.js';
import { estadoDoPainel } from '../../nucleo/estado-do-painel.js';
import { abrirJanela } from '../../nucleo/janela-modal.js';
import { renderizar } from '../../nucleo/renderizacao.js';
import { avisarConflitos } from './conflitos-da-agenda.js';

/** @returns {string} */
function campos() {
  const ativos = estadoDoPainel.profissionais.filter(({ ativo }) => ativo);
  const escolhido = Number(estadoDoPainel.profissionalFiltrado) || (ativos.length === 1 ? ativos[0].id : 0);
  const opcoes = ativos.map(({ id, nome }) => `<option value="${id}" ${id === escolhido ? 'selected' : ''}>${escaparHtml(nome)}</option>`).join('');
  const hoje = dataIsoLocal();
  const dia = estadoDoPainel.dataDaAgenda < hoje ? hoje : estadoDoPainel.dataDaAgenda;
  return `
      <label>Profissional <select name="profissional_id" required><option value="">Selecione…</option>${opcoes}</select></label>
      <div class="grade formulario">
        <label>Primeiro dia <input type="date" name="data_inicio" required value="${dia}"></label>
        <label>Último dia <span class="dica">(vazio: só o primeiro)</span> <input type="date" name="data_fim"></label>
      </div>
      <label class="linha-check"><input type="checkbox" name="dia_inteiro" checked> O dia inteiro</label>
      <div class="grade formulario horas-do-bloqueio" hidden>
        <label>Das <input type="time" name="hora_inicio" step="300"></label>
        <label>Até <input type="time" name="hora_fim" step="300"></label>
      </div>
      <label>Motivo <input name="motivo" required maxlength="80" placeholder="Ex.: férias, congresso, cirurgia"></label>`;
}

/** @param {DadosDoFormulario} dados @returns {Promise<void>} */
async function salvarBloqueio(dados) {
  /** @type {{ bloqueio: BloqueioDeAgenda, conflitos: ConsultaEmConflito[] }} */
  const { conflitos } = await chamarApi('/bloqueios', { metodo: 'POST', corpo: { ...dados, data_fim: dados.data_fim || null } });
  mostrarAviso('Horário bloqueado.', 'ok');
  avisarConflitos(conflitos, 'Este bloqueio');
  if (estadoDoPainel.telaAtual === 'agenda') renderizar();
}

/** @returns {void} */
export function abrirBloqueio() {
  abrirJanela({ titulo: 'Bloquear horário', ok: 'Bloquear', corpo: campos(), aoConfirmar: salvarBloqueio });
  const diaInteiro = /** @type {HTMLInputElement} */ (elemento('#modal [name=dia_inteiro]'));
  diaInteiro.addEventListener('change', () => {
    elemento('#modal .horas-do-bloqueio').hidden = diaInteiro.checked;
    elemento('#modal .horas-do-bloqueio').querySelectorAll('input').forEach((campo) => { campo.required = !diaInteiro.checked; });
  });
}

/** @param {BloqueioDeAgenda} bloqueio @returns {Promise<void>} */
export async function removerBloqueio(bloqueio) {
  const remover = await confirmar({
    titulo: `Remover o bloqueio "${bloqueio.motivo}"?`, ok: 'Remover bloqueio', perigo: true,
    mensagem: `Os horários de ${bloqueio.profissional_nome ?? 'profissional'} voltam para a agenda.`,
  });
  if (!remover) return;
  await chamarApi(`/bloqueios/${bloqueio.id}`, { metodo: 'DELETE' });
  mostrarAviso('Bloqueio removido.', 'ok');
  renderizar();
}
