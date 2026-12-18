/** @import { Agendamento, HorarioLiberado, Senha } from '../../tipos-do-painel' */
import { confirmar } from '../../nucleo/confirmacao.js';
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
import { abrirBloqueio, removerBloqueio } from './janela-bloqueio.js';
import { abrirDiasSemAtendimento } from './janela-dias-sem-atendimento.js';
import { abrirPedidoDeEspera, mudarSituacaoDoPedido } from './janela-pedido-de-espera.js';
import { indisponibilidadesNaTela } from './indisponibilidades-da-agenda.js';
import { destacarInteressados, destaqueDaEspera, limparDestaqueDaEspera, pedidoNaTela } from './lista-de-espera.js';
import { escolhaDaSerie } from './serie-de-consultas.js';
import { comPlural } from '../../../shared/plural.js';

/** @type {Record<string, string>} */
/** O que perguntar antes de cada mudança, e o botão que confirma. */
const PERGUNTA_ANTES_DE = {
  cancelado: { titulo: 'Desmarcar a consulta', ok: 'Desmarcar', perigo: true },
  faltou: { titulo: 'Registrar falta na consulta', ok: 'Registrar falta', perigo: false },
};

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

/**
 * Horário futuro que vagou: avisa quantas pessoas da lista de espera combinam; "Ver" as destaca no cartão da lista.
 * @param {HorarioLiberado | null} horario @returns {void}
 */
function avisarHorarioLiberado(horario) {
  if (!horario) return;
  const quem = comPlural(horario.interessados, 'pessoa', 'pessoas');
  mostrarAviso(`Horário liberado: ${quem} na lista de espera para ${horario.profissional_nome || 'o profissional'}.`, 'ok', {
    rotulo: 'Ver',
    aoClicar: () => executarComTratamento(async () => {
      await destacarInteressados(horario);
      await renderizar();
      document.querySelector('.lista-de-espera')?.scrollIntoView({ block: 'nearest' });
    }),
  });
}

/** @param {string | undefined} id @param {string | undefined} status @param {'esta' | 'proximas'} [serie] @returns {Promise<void>} */
async function enviarStatus(id, status, serie = 'esta') {
  /** @type {{ alteradas: number, horario_liberado: HorarioLiberado | null }} */
  const resposta = await chamarApi(`/agendamentos/${id}/status`, { metodo: 'POST', corpo: { status, serie } });
  if (resposta.alteradas > 1) mostrarAviso(`${resposta.alteradas} consultas da série desmarcadas.`, 'ok');
  avisarHorarioLiberado(resposta.horario_liberado);
  renderizar();
}

/** Desmarcar uma consulta da série pergunta se as próximas também saem. @param {Agendamento} consulta @returns {void} */
function desmarcarDaSerie(consulta) {
  abrirJanela({
    titulo: `Desmarcar a consulta de ${consulta.paciente}`, ok: 'Desmarcar', perigo: true,
    corpo: `<p>Horário <strong>${escaparHtml(consulta.hora)}</strong> · ${escaparHtml(consulta.profissional_nome || 'Sem profissional')}</p>
      ${escolhaDaSerie('Esta consulta faz parte de uma série. Desmarcar:')}`,
    aoConfirmar: (dados) => enviarStatus(String(consulta.id), 'cancelado', dados.serie === 'proximas' ? 'proximas' : 'esta'),
  });
}

/** @param {string | undefined} id @param {string | undefined} status @returns {Promise<void>} */
async function mudarStatusDaConsulta(id, status) {
  const consulta = consultaNaTela(id);
  if (consulta?.serie_id && status === 'cancelado') {
    desmarcarDaSerie(consulta);
    return;
  }
  const quem = consulta ? ` de ${consulta.paciente} às ${consulta.hora}` : '';
  const pergunta = PERGUNTA_ANTES_DE[/** @type {keyof typeof PERGUNTA_ANTES_DE} */ (status ?? '')];
  if (pergunta && !(await confirmar({ titulo: `${pergunta.titulo}${quem}?`, ok: pergunta.ok, perigo: pergunta.perigo }))) return;
  await enviarStatus(id, status);
}

/** Com um horário vago destacado, o encaixe já vem nele; sem, a pessoa escolhe a data e o horário. @param {string | undefined} id @returns {void} */
function encaixarDaEspera(id) {
  const pedido = pedidoNaTela(id);
  if (!pedido) return;
  const { horario } = destaqueDaEspera;
  const noHorarioVago = horario && destaqueDaEspera.ids.has(pedido.id);
  abrirAgendamento(null, {
    paciente: pedido.paciente, telefone: pedido.telefone, observacoes: pedido.observacoes, lista_de_espera_id: pedido.id,
    profissional_id: noHorarioVago ? horario.profissional_id : pedido.profissional_id,
    ...(noHorarioVago ? { data: horario.data, hora: horario.hora } : {}),
  });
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
    diasSemAtendimento: () => abrirDiasSemAtendimento(),
    bloquearHorario: () => abrirBloqueio(),
    removerBloqueio: ({ id }) => {
      const bloqueio = indisponibilidadesNaTela.bloqueios.find((cada) => cada.id === Number(id));
      if (bloqueio) executarComTratamento(() => removerBloqueio(bloqueio));
    },
    novoPedidoDeEspera: () => abrirPedidoDeEspera(),
    editarEspera: ({ id }) => abrirPedidoDeEspera(pedidoNaTela(id) ?? null),
    encaixarEspera: ({ id }) => encaixarDaEspera(id),
    situacaoEspera: ({ id, situacao }) => {
      const pedido = pedidoNaTela(id);
      if (pedido) executarComTratamento(() => mudarSituacaoDoPedido(pedido, situacao === 'aguardando' ? 'aguardando' : 'desistiu'));
    },
    limparDestaqueDaEspera: () => {
      limparDestaqueDaEspera();
      renderizar();
    },
  });
}
