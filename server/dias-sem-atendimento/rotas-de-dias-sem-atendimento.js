/** @import { Router as TipoRouter, Request } from 'express' */
/** @import { Componentes } from '../aplicacao/compor-componentes' */
/** @import { ConsultaEmConflito, DiaSemAtendimento } from '../tipos' */
const { Router } = require('express');
const { corpoDaRequisicao, inteiroOuNulo } = require('../comum/campos-da-requisicao');
const { dataLocal } = require('../comum/data-hora-local');
const { dataBrasileiraDoIso } = require('../comum/datas-iso');
const { ErroHttp } = require('../comum/erro-http');
const { consultaEmConflito } = require('../agendamentos/consultas-em-conflito');
const { lerFiltroDeAgendamentos } = require('../agendamentos/validar-agendamento');
const { feriadosNacionais } = require('./feriados-nacionais');
const { validarDiaSemAtendimento } = require('./validar-dia-sem-atendimento');

const ANOS_ACEITOS = { primeiro: 2000, ultimo: 2100 };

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
    const ano = inteiroOuNulo(requisicao.query.ano) ?? Number(dataLocal(relogio()).slice(0, 4));
    if (ano < ANOS_ACEITOS.primeiro || ano > ANOS_ACEITOS.ultimo) {
      throw new ErroHttp(400, `Ano inválido: recebido ${ano}, esperado de ${ANOS_ACEITOS.primeiro} a ${ANOS_ACEITOS.ultimo}.`);
    }
    resposta.json(feriadosNacionais(ano).map((feriado) => ({ ...feriado, ja_cadastrado: Boolean(diasSemAtendimento.cadastroDaData(feriado.data)) })));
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

  rotas.delete('/api/dias-sem-atendimento/:id', somenteGerente, (requisicao, resposta) => {
    const dia = diasSemAtendimento.remover(inteiroOuNulo(requisicao.params.id));
    auditoria.registrarDaRequisicao(requisicao, 'dia_sem_atendimento_removido', descreverDia(dia));
    notificador.filaAtualizada('agenda');
    resposta.json({ ok: true });
  });

  return rotas;
}

/** @param {Componentes} componentes @returns {TipoRouter} */
const criarRotasDeDiasSemAtendimento = (componentes) => Router().use(criarRotasDeConsultaDosDias(componentes), criarRotasDeCadastroDosDias(componentes));

module.exports = { criarRotasDeDiasSemAtendimento };
