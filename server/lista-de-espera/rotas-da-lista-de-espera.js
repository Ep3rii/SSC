/** @import { Router as TipoRouter } from 'express' */
/** @import { Componentes } from '../aplicacao/compor-componentes' */
/** @import { PedidoDeEspera } from '../tipos' */
const { Router } = require('express');
const { corpoDaRequisicao, exigirDataIso, exigirHoraMinuto, exigirOpcao, inteiroOuNulo } = require('../comum/campos-da-requisicao');
const { dataHoraLocal } = require('../comum/data-hora-local');
const { validarPedidoDeEspera } = require('./validar-pedido-de-espera');

const NOMES_DOS_PERIODOS = { qualquer: 'qualquer período', manha: 'manhã', tarde: 'tarde' };
const DIAS_CURTOS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

/** Sem o nome do paciente: este texto vai para a auditoria. @param {PedidoDeEspera} pedido @returns {string} */
function descreverPedido({ id, profissional_nome: profissional, periodo, dias_semana: dias }) {
  const quando = dias ? `, ${dias.split(',').map((dia) => DIAS_CURTOS[Number(dia)]).join('/')}` : '';
  return `pedido ${id}: ${profissional ?? 'qualquer profissional'}, ${NOMES_DOS_PERIODOS[/** @type {keyof typeof NOMES_DOS_PERIODOS} */ (periodo)]}${quando}`;
}

/** Lista de espera da agenda: todos os perfis que marcam consultas. @param {Componentes} componentes @returns {TipoRouter} */
function criarRotasDaListaDeEspera({ auditoria, controleDeAcesso, listaDeEspera, notificador, profissionais, relogio }) {
  const rotas = Router();
  const qualquerPerfil = controleDeAcesso.exigirPerfil();

  rotas.get('/api/lista-de-espera', qualquerPerfil, (requisicao, resposta) => {
    resposta.json(listaDeEspera.listar());
  });

  // quem aceitaria um horário vago (o painel destaca essas pessoas)
  rotas.get('/api/lista-de-espera/interessados', qualquerPerfil, (requisicao, resposta) => {
    const { query } = requisicao;
    const horario = {
      profissional_id: inteiroOuNulo(query.profissional_id) ?? 0, data: exigirDataIso(String(query.data ?? '')), hora: exigirHoraMinuto(query.hora),
    };
    resposta.json(listaDeEspera.interessados(horario).map(({ id }) => id));
  });

  rotas.post('/api/lista-de-espera', qualquerPerfil, (requisicao, resposta) => {
    const pedido = listaDeEspera.criar(validarPedidoDeEspera(corpoDaRequisicao(requisicao), profissionais), {
      usuarioId: requisicao.usuario.id, agora: dataHoraLocal(relogio()),
    });
    auditoria.registrarDaRequisicao(requisicao, 'espera_criada', descreverPedido(pedido));
    notificador.filaAtualizada('agenda');
    resposta.json(pedido);
  });

  rotas.put('/api/lista-de-espera/:id', qualquerPerfil, (requisicao, resposta) => {
    const pedido = listaDeEspera.alterar(inteiroOuNulo(requisicao.params.id), validarPedidoDeEspera(corpoDaRequisicao(requisicao), profissionais));
    auditoria.registrarDaRequisicao(requisicao, 'espera_alterada', descreverPedido(pedido));
    notificador.filaAtualizada('agenda');
    resposta.json(pedido);
  });

  // "encaixado" vem da consulta marcada (POST /api/agendamentos com lista_de_espera_id); aqui, desistir ou voltar a esperar
  rotas.post('/api/lista-de-espera/:id/situacao', qualquerPerfil, (requisicao, resposta) => {
    const situacao = exigirOpcao(corpoDaRequisicao(requisicao).situacao, /** @type {const} */ (['desistiu', 'aguardando']), 'Situação');
    const { id } = listaDeEspera.exigirPorId(inteiroOuNulo(requisicao.params.id));
    const pedido = listaDeEspera.mudarSituacao(id, situacao, { agora: dataHoraLocal(relogio()) });
    auditoria.registrarDaRequisicao(requisicao, 'espera_situacao', `pedido ${id} → ${situacao}`);
    notificador.filaAtualizada('agenda');
    resposta.json(pedido);
  });

  return rotas;
}

module.exports = { criarRotasDaListaDeEspera, descreverPedido };
