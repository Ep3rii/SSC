/** @import { Router as TipoRouter, Request } from 'express' */
/** @import { Componentes } from '../aplicacao/compor-componentes' */
/** @import { ConsultaEmConflito, DiaSemAtendimento } from '../tipos' */
const { Router } = require('express');
const { corpoDaRequisicao, inteiroOuNulo } = require('../comum/campos-da-requisicao');
const { MAXIMO_DE_DIAS } = require('./repositorio-de-dias-sem-atendimento');
const { dataLocal } = require('../comum/data-hora-local');
const { dataBrasileiraDoIso } = require('../comum/datas-iso');
const { ErroHttp } = require('../comum/erro-http');
const { consultaEmConflito } = require('../agendamentos/consultas-em-conflito');
const { lerFiltroDeAgendamentos } = require('../agendamentos/validar-agendamento');
const { feriadosNacionaisFixos } = require('./feriados-nacionais');
const { validarDiaSemAtendimento } = require('./validar-dia-sem-atendimento');

/** Para a auditoria. @param {DiaSemAtendimento} dia @returns {string} */
const descreverDia = ({ data, descricao, todo_ano: todoAno }) => `${todoAno ? `${data.slice(8)}/${data.slice(5, 7)} (todo ano)` : dataBrasileiraDoIso(data)}: ${descricao}`;

/** Consultas: o calendário (todos os perfis) e os feriados nacionais sugeridos (gerente). @param {Componentes} componentes @returns {TipoRouter} */
function criarRotasDeConsultaDosDias({ controleDeAcesso, diasSemAtendimento, relogio }) {
  const rotas = Router();
  const somenteGerente = controleDeAcesso.exigirPerfil('gerente');

  rotas.get('/api/dias-sem-atendimento', controleDeAcesso.exigirPerfil(), (requisicao, resposta) => {
    resposta.json(diasSemAtendimento.listar());
  });

  // o calendário da agenda: os "todo ano" já viram datas do período
  rotas.get('/api/dias-sem-atendimento/periodo', controleDeAcesso.exigirPerfil(), (requisicao, resposta) => {
    const { de, ate } = lerFiltroDeAgendamentos(requisicao.query, dataLocal(relogio()));
    resposta.json(diasSemAtendimento.noPeriodo(de, ate));
  });

  // a clínica revisa a lista antes de salvar; os já cadastrados vêm marcados
  rotas.get('/api/dias-sem-atendimento/feriados-nacionais', somenteGerente, (requisicao, resposta) => {
    const ano = Number(dataLocal(relogio()).slice(0, 4));
    resposta.json(feriadosNacionaisFixos(ano).map((feriado) => ({ ...feriado, ja_cadastrado: Boolean(diasSemAtendimento.cadastroDaData(feriado.data)) })));
  });

  return rotas;
}

/** @param {Componentes} componentes @returns {TipoRouter} */
function criarRotasDeCadastroDosDias({ agendamentos, auditoria, controleDeAcesso, diasSemAtendimento, notificador, relogio }) {
  const rotas = Router();
  const somenteGerente = controleDeAcesso.exigirPerfil('gerente');

  /** Consultas já marcadas no dia novo: o painel lista para remarcar. @param {DiaSemAtendimento} dia @returns {ConsultaEmConflito[]} */
  const conflitosDoDia = ({ data, todo_ano: todoAno }) => {
    const hoje = dataLocal(relogio());
    const abertas = todoAno ? agendamentos.abertasNoDiaEMes(data.slice(5), hoje) : agendamentos.abertas({ de: data, ate: data, profissionalId: null });
    return abertas.map(consultaEmConflito);
  };

  /** @param {Request} requisicao @param {DiaSemAtendimento} dia @returns {void} */
  const registrarCriacao = (requisicao, dia) => auditoria.registrarDaRequisicao(requisicao, 'dia_sem_atendimento_criado', descreverDia(dia));

  rotas.post('/api/dias-sem-atendimento', somenteGerente, (requisicao, resposta) => {
    const dia = diasSemAtendimento.criar(validarDiaSemAtendimento(corpoDaRequisicao(requisicao)));
    registrarCriacao(requisicao, dia);
    notificador.filaAtualizada('agenda');
    resposta.json({ dia, conflitos: conflitosDoDia(dia) });
  });

  // vários de uma vez (feriados nacionais): os que já existem são pulados
  rotas.post('/api/dias-sem-atendimento/lote', somenteGerente, (requisicao, resposta) => {
    const pedidos = corpoDaRequisicao(requisicao).dias;
    if (!Array.isArray(pedidos) || !pedidos.length) throw new ErroHttp(400, 'Envie a lista de dias (dias: [...]).');
    const novos = pedidos.map((pedido) => validarDiaSemAtendimento(pedido)).filter(({ data }) => !diasSemAtendimento.cadastroDaData(data));
    const criados = novos.map((dados) => diasSemAtendimento.criar(dados));
    criados.forEach((dia) => registrarCriacao(requisicao, dia));
    notificador.filaAtualizada('agenda');
    resposta.json({ criados, conflitos: criados.flatMap(conflitosDoDia) });
  });

  return rotas;
}

/** Remover um dia, ou vários de uma vez (cada um fica na auditoria). @param {Componentes} componentes @returns {TipoRouter} */
function criarRotasDeRemocaoDosDias({ auditoria, controleDeAcesso, diasSemAtendimento, notificador }) {
  const rotas = Router();
  const somenteGerente = controleDeAcesso.exigirPerfil('gerente');

  /** @param {Request} requisicao @param {(number | null)[]} ids @returns {number} quantos saíram */
  const removerDias = (requisicao, ids) => {
    const removidos = diasSemAtendimento.removerVarios(ids);
    removidos.forEach((dia) => auditoria.registrarDaRequisicao(requisicao, 'dia_sem_atendimento_removido', descreverDia(dia)));
    notificador.filaAtualizada('agenda');
    return removidos.length;
  };

  rotas.delete('/api/dias-sem-atendimento/:id', somenteGerente, (requisicao, resposta) => {
    removerDias(requisicao, [inteiroOuNulo(requisicao.params.id)]);
    resposta.json({ ok: true });
  });

  // remoção em lote: tudo ou nada
  rotas.post('/api/dias-sem-atendimento/remover', somenteGerente, (requisicao, resposta) => {
    const { ids } = corpoDaRequisicao(requisicao);
    if (!Array.isArray(ids) || !ids.length || ids.length > MAXIMO_DE_DIAS) throw new ErroHttp(400, `Envie a lista de ids dos dias (ids: [...], até ${MAXIMO_DE_DIAS}).`);
    const numeros = ids.map(inteiroOuNulo);
    if (numeros.includes(null)) throw new ErroHttp(400, `Ids inválidos: recebido ${JSON.stringify(ids).slice(0, 40)}, esperado números.`);
    resposta.json({ removidos: removerDias(requisicao, numeros) });
  });

  return rotas;
}

/** @param {Componentes} componentes @returns {TipoRouter} */
const criarRotasDeDiasSemAtendimento = (componentes) => Router().use(
  criarRotasDeConsultaDosDias(componentes), criarRotasDeCadastroDosDias(componentes), criarRotasDeRemocaoDosDias(componentes),
);

module.exports = { criarRotasDeDiasSemAtendimento };
