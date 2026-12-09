/** @import { Router as TipoRouter } from 'express' */
/** @import { Componentes } from '../aplicacao/compor-componentes' */
/** @import { Agendamento } from '../tipos' */
const { Router } = require('express');
const { corpoDaRequisicao, exigirOpcao, inteiroOuNulo } = require('../comum/campos-da-requisicao');
const { dataLocal } = require('../comum/data-hora-local');
const { ErroHttp } = require('../comum/erro-http');
const { lerFiltroDeAgendamentos, validarAgendamento } = require('./validar-agendamento');

const STATUS_PELO_PAINEL = /** @type {const} */ (['agendado', 'faltou', 'cancelado', 'atendido']);

/** Sem o nome do paciente: este texto vai para a auditoria. @param {Agendamento} agendamento @returns {string} */
function descreverAgendamento({ id, data, hora, profissional_id: profissionalId, profissional_nome: profissional }) {
  const [ano, mes, dia] = data.split('-');
  return `consulta ${id}: ${dia}/${mes}/${ano} às ${hora}, ${profissional || `profissional ${profissionalId}`}`;
}

/** @param {Componentes} componentes @returns {TipoRouter} */
function criarRotasDeCadastro({ agendamentos, auditoria, controleDeAcesso, notificador, profissionais, relogio }) {
  const rotas = Router();

  rotas.get('/api/agendamentos', controleDeAcesso.exigirPerfil(), (requisicao, resposta) => {
    resposta.json(agendamentos.listar(lerFiltroDeAgendamentos(requisicao.query, dataLocal(relogio()))));
  });

  rotas.post('/api/agendamentos', controleDeAcesso.exigirPerfil(), (requisicao, resposta) => {
    const dados = validarAgendamento(corpoDaRequisicao(requisicao), profissionais);
    if (dados.data < dataLocal(relogio())) throw new ErroHttp(400, `Não é possível agendar em uma data que já passou (${dados.data}).`);
    agendamentos.exigirHorarioLivre(dados);
    const agendamento = agendamentos.criar(dados, requisicao.usuario.id);
    auditoria.registrarDaRequisicao(requisicao, 'agendamento_criado', descreverAgendamento(agendamento));
    notificador.filaAtualizada('agenda');
    resposta.json(agendamento);
  });

  rotas.put('/api/agendamentos/:id', controleDeAcesso.exigirPerfil(), (requisicao, resposta) => {
    const id = inteiroOuNulo(requisicao.params.id);
    const dados = validarAgendamento(corpoDaRequisicao(requisicao), profissionais);
    agendamentos.exigirHorarioLivre(dados, id);
    const agendamento = agendamentos.alterar(id, dados);
    auditoria.registrarDaRequisicao(requisicao, 'agendamento_alterado', descreverAgendamento(agendamento));
    notificador.filaAtualizada('agenda');
    resposta.json(agendamento);
  });

  return rotas;
}

/** @param {Componentes} componentes @returns {TipoRouter} */
function criarRotasDeSituacao({ agendamentos, auditoria, controleDeAcesso, notificador, servicoDeCheckin }) {
  const rotas = Router();

  rotas.post('/api/agendamentos/:id/status', controleDeAcesso.exigirPerfil(), (requisicao, resposta) => {
    const status = exigirOpcao(corpoDaRequisicao(requisicao).status, STATUS_PELO_PAINEL, 'Status');
    const { id } = agendamentos.exigirPorId(inteiroOuNulo(requisicao.params.id));
    agendamentos.mudarStatus(id, status);
    auditoria.registrarDaRequisicao(requisicao, 'agendamento_status', `id ${id} → ${status}`);
    notificador.filaAtualizada('agenda');
    resposta.json({ ok: true });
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
