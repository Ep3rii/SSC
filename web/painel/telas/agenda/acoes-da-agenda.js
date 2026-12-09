/** @import { Senha } from '../../tipos-do-painel' */
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { mostrarAviso } from '../../../shared/avisos-na-tela.js';
import { escaparHtml } from '../../../shared/escapar-html.js';
import { registrarAcoes } from '../../nucleo/acoes-de-clique.js';
import { consultaNaTela } from '../../nucleo/consultas-na-tela.js';
import { estadoDoPainel } from '../../nucleo/estado-do-painel.js';
import { abrirJanela } from '../../nucleo/janela-modal.js';
import { renderizar } from '../../nucleo/renderizacao.js';
import { executarComTratamento } from '../../nucleo/tratamento-de-erros.js';
import { mudarMesDaAgenda } from './calendario-da-agenda.js';
import { abrirAgendamento } from './janela-agendamento.js';

/** @type {Record<string, string>} */
const PERGUNTA_ANTES_DE = { cancelado: 'Desmarcar a consulta', faltou: 'Registrar falta na consulta' };

/** @param {string | undefined} id @returns {void} */
function abrirCheckin(id) {
  const consulta = consultaNaTela(id);
  if (!consulta) return;
  const onde = consulta.consultorio_nome ? ` · ${escaparHtml(consulta.consultorio_nome)}` : ' · qualquer consultório';
  abrirJanela({
    titulo: `Check-in: ${consulta.paciente}`,
    ok: 'Gerar senha',
    corpo: `
      <p>Horário <strong>${escaparHtml(consulta.hora)}</strong> · ${escaparHtml(consulta.profissional_nome || 'Sem profissional')}${onde}</p>
      <label class="linha-check"><input type="checkbox" name="prioridade"> Atendimento preferencial</label>`,
    aoConfirmar: async ({ prioridade }) => {
      /** @type {Senha} */
      const senha = await chamarApi(`/agendamentos/${consulta.id}/checkin`, { metodo: 'POST', corpo: { prioridade } });
      mostrarAviso(`Senha ${senha.codigo} gerada para ${senha.paciente}.`, 'ok');
    },
  });
}

/** @param {string | undefined} id @param {string | undefined} status @returns {Promise<void>} */
async function mudarStatusDaConsulta(id, status) {
  const consulta = consultaNaTela(id);
  const quem = consulta ? ` de ${consulta.paciente} às ${consulta.hora}` : '';
  const pergunta = PERGUNTA_ANTES_DE[status ?? ''];
  if (pergunta && !window.confirm(`${pergunta}${quem}?`)) return;
  await chamarApi(`/agendamentos/${id}/status`, { metodo: 'POST', corpo: { status } });
  renderizar();
}

/** @returns {void} */
export function registrarAcoesDaAgenda() {
  registrarAcoes({
    diaCalendario: ({ data }) => {
      estadoDoPainel.dataDaAgenda = data ?? estadoDoPainel.dataDaAgenda;
      renderizar();
    },
    mesAgenda: ({ delta }) => {
      mudarMesDaAgenda(Number(delta));
      renderizar();
    },
    novoAgendamento: () => abrirAgendamento(),
    editarAgendamento: ({ id }) => abrirAgendamento(consultaNaTela(id) ?? null),
    checkin: ({ id }) => abrirCheckin(id),
    statusAgendamento: ({ id, status }) => executarComTratamento(() => mudarStatusDaConsulta(id, status)),
  });
}
