/** @import { Router as TipoRouter, Request } from 'express' */
/** @import { Componentes } from '../aplicacao/compor-componentes' */
/** @import { Agendamento, HorarioLiberado } from '../tipos' */
const { Router } = require('express');
const { corpoDaRequisicao, exigirOpcao, inteiroOuNulo } = require('../comum/campos-da-requisicao');
const { dataHoraLocal, dataLocal } = require('../comum/data-hora-local');
const { ErroHttp } = require('../comum/erro-http');
const { mudouOHorario } = require('./servico-de-series');
const { lerFiltroDeAgendamentos, validarAgendamento } = require('./validar-agendamento');

const STATUS_PELO_PAINEL = /** @type {const} */ (['agendado', 'faltou', 'cancelado', 'atendido']);

/** Sem o nome do paciente: este texto vai para a auditoria. @param {Agendamento} agendamento @returns {string} */
function descreverAgendamento({ id, data, hora, profissional_id: profissionalId, profissional_nome: profissional }) {
  const [ano, mes, dia] = data.split('-');
  return `consulta ${id}: ${dia}/${mes}/${ano} às ${hora}, ${profissional || `profissional ${profissionalId}`}`;
}

/**
 * Encaixe de alguém da lista de espera: a consulta marcada encerra o pedido.
 * @param {Componentes} componentes @param {Request} requisicao @returns {(agendamento: Agendamento) => void}
 */
function encaixeDaListaDeEspera({ auditoria, listaDeEspera, relogio }, requisicao) {
  const pedidoId = inteiroOuNulo(corpoDaRequisicao(requisicao).lista_de_espera_id);
  const pedido = pedidoId === null ? null : listaDeEspera.exigirPorId(pedidoId);
  if (pedido && pedido.situacao !== 'aguardando') throw new ErroHttp(400, `Este pedido da lista de espera já foi encerrado (${pedido.situacao}).`);
  return (agendamento) => {
    if (!pedido) return;
    listaDeEspera.mudarSituacao(pedido.id, 'encaixado', { agora: dataHoraLocal(relogio()), agendamentoId: agendamento.id });
    auditoria.registrarDaRequisicao(requisicao, 'espera_encaixada', `pedido ${pedido.id} → consulta ${agendamento.id}`);
  };
}

/** @param {Componentes} componentes @returns {TipoRouter} */
function criarRotasDeCadastro(componentes) {
  const { agendamentos, auditoria, controleDeAcesso, disponibilidade, notificador, profissionais, relogio, servicoDeSeries } = componentes;
  const rotas = Router();

  rotas.get('/api/agendamentos', controleDeAcesso.exigirPerfil(), (requisicao, resposta) => {
    resposta.json(agendamentos.listar(lerFiltroDeAgendamentos(requisicao.query, dataLocal(relogio()))));
  });

  rotas.post('/api/agendamentos', controleDeAcesso.exigirPerfil(), (requisicao, resposta) => {
    const dados = validarAgendamento(corpoDaRequisicao(requisicao), profissionais);
    if (dados.data < dataLocal(relogio())) throw new ErroHttp(400, `Não é possível agendar em uma data que já passou (${dados.data}).`);
    disponibilidade.exigirLivre(dados);
    const encerrarPedido = encaixeDaListaDeEspera(componentes, requisicao);
    const agendamento = agendamentos.criar(dados, requisicao.usuario.id);
    auditoria.registrarDaRequisicao(requisicao, 'agendamento_criado', descreverAgendamento(agendamento));
    encerrarPedido(agendamento);
    notificador.filaAtualizada('agenda');
    resposta.json(agendamento);
  });

  // serie=proximas: os dados do paciente, o profissional e a hora valem também para as próximas da série
  rotas.put('/api/agendamentos/:id', controleDeAcesso.exigirPerfil(), (requisicao, resposta) => {
    const original = agendamentos.exigirPorId(inteiroOuNulo(requisicao.params.id));
    const dados = validarAgendamento(corpoDaRequisicao(requisicao), profissionais);
    // um feriado cadastrado depois não impede corrigir o telefone de quem já estava marcado
    if (mudouOHorario(original, dados) || original.data !== dados.data) disponibilidade.exigirLivre(dados, original.id);
    else agendamentos.exigirHorarioLivre(dados, original.id);
    const outras = corpoDaRequisicao(requisicao).serie === 'proximas' ? servicoDeSeries.alterarAsProximas(original, dados) : 0;
    const agendamento = agendamentos.alterar(original.id, dados);
    const daSerie = outras ? ` (e mais ${outras} da série)` : '';
    auditoria.registrarDaRequisicao(requisicao, 'agendamento_alterado', `${descreverAgendamento(agendamento)}${daSerie}`);
    notificador.filaAtualizada('agenda');
    resposta.json({ ...agendamento, outras_alteradas: outras });
  });

  return rotas;
}

/**
 * Consulta futura desmarcada: quantas pessoas da lista de espera aceitariam o horário que vagou.
 * @param {Componentes} componentes @param {Agendamento} consulta @returns {HorarioLiberado | null}
 */
function horarioLiberado({ listaDeEspera, relogio }, consulta) {
  const agora = dataHoraLocal(relogio());
  if (`${consulta.data} ${consulta.hora}` < agora.slice(0, 16)) return null;
  const interessados = listaDeEspera.interessados(consulta).length;
  if (!interessados) return null;
  const { profissional_id: profissionalId, profissional_nome: profissional, data, hora } = consulta;
  return { profissional_id: profissionalId, profissional_nome: profissional ?? null, data, hora, interessados };
}

/** @param {Componentes} componentes @returns {TipoRouter} */
function criarRotasDeSituacao(componentes) {
  const { agendamentos, auditoria, controleDeAcesso, notificador, servicoDeCheckin, servicoDeSeries } = componentes;
  const rotas = Router();

  // desmarcar com serie=proximas desmarca também as próximas da série
  rotas.post('/api/agendamentos/:id/status', controleDeAcesso.exigirPerfil(), (requisicao, resposta) => {
    const corpo = corpoDaRequisicao(requisicao);
    const status = exigirOpcao(corpo.status, STATUS_PELO_PAINEL, 'Status');
    const consulta = agendamentos.exigirPorId(inteiroOuNulo(requisicao.params.id));
    const atingidas = status === 'cancelado' && corpo.serie === 'proximas' ? servicoDeSeries.estaEAsProximas(consulta) : [consulta];
    atingidas.forEach(({ id }) => agendamentos.mudarStatus(id, status));
    const daSerie = atingidas.length > 1 ? ` (e mais ${atingidas.length - 1} da série)` : '';
    auditoria.registrarDaRequisicao(requisicao, 'agendamento_status', `id ${consulta.id} → ${status}${daSerie}`);
    notificador.filaAtualizada('agenda');
    resposta.json({ ok: true, alteradas: atingidas.length, horario_liberado: status === 'cancelado' ? horarioLiberado(componentes, consulta) : null });
  });

  rotas.post('/api/agendamentos/:id/checkin', controleDeAcesso.exigirPerfil(), (requisicao, resposta) => {
    const corpo = corpoDaRequisicao(requisicao);
    const agendamento = agendamentos.exigirPorId(inteiroOuNulo(requisicao.params.id));
    const senha = servicoDeCheckin.fazerCheckin(agendamento, {
      prioridade: Boolean(corpo.prioridade), senhaOrigemId: inteiroOuNulo(corpo.senha_origem_id), usuarioId: requisicao.usuario.id,
    });
    auditoria.registrarDaRequisicao(requisicao, 'agendamento_checkin', `id ${agendamento.id} → senha ${senha.codigo}`);
    notificador.filaAtualizada('agenda');
    resposta.json(senha);
  });

  return rotas;
}

/** @param {Componentes} componentes @returns {TipoRouter} */
function criarRotasDeAgendamentos(componentes) {
  return Router().use(criarRotasDeCadastro(componentes), criarRotasDeSituacao(componentes));
}

module.exports = { criarRotasDeAgendamentos };
