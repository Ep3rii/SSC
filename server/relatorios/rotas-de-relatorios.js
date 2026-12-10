/** @import { Router as TipoRouter, Request } from 'express' */
/** @import { Componentes } from '../aplicacao/compor-componentes' */
const { Router } = require('express');
const { textoOuNulo } = require('../comum/campos-da-requisicao');
const { dataLocal } = require('../comum/data-hora-local');
const { gerarPlanilhaDoRelatorio } = require('./planilha-do-relatorio');
const { gerarCsvDasSenhas, listarSenhasParaExportar } = require('./senhas-do-periodo');
const { exigirPeriodo, gerarRelatorioDoPeriodo } = require('./relatorio-do-periodo');
const { lerFiltros } = require('./filtros-do-relatorio');
const { lerMetas, validarMetas } = require('./metas-do-relatorio');
const { corpoDaRequisicao } = require('../comum/campos-da-requisicao');

/** ?de=&ate=, ou só ?data= (um dia, o formato de antes); sem nada, hoje. @param {Request['query']} consulta @param {string} hoje */
function periodoDaConsulta(consulta, hoje) {
  const dia = textoOuNulo(consulta.data, 10);
  const de = textoOuNulo(consulta.de, 10) ?? dia ?? hoje;
  return exigirPeriodo({ de, ate: textoOuNulo(consulta.ate, 10) ?? dia ?? de });
}

/** @param {Componentes} componentes @returns {TipoRouter} */
function criarRotasDeRelatorios({ auditoria, banco, configuracoes, controleDeAcesso, relogio }) {
  const rotas = Router();
  const somenteGerente = controleDeAcesso.exigirPerfil('gerente');

  rotas.get('/api/relatorios', somenteGerente, (requisicao, resposta) => {
    const periodo = periodoDaConsulta(requisicao.query, dataLocal(relogio()));
    resposta.json({ ...gerarRelatorioDoPeriodo(banco, periodo, lerFiltros(requisicao.query), { comparar: true }), metas: lerMetas(configuracoes) });
  });

  // as metas que dão a cor de alerta aos indicadores (vazio = sem meta)
  rotas.put('/api/relatorios/metas', somenteGerente, (requisicao, resposta) => {
    const valores = validarMetas(corpoDaRequisicao(requisicao));
    for (const [chave, valor] of Object.entries(valores)) configuracoes.salvarValor(chave, valor);
    const metas = lerMetas(configuracoes);
    auditoria.registrarDaRequisicao(requisicao, 'metas_alteradas', Object.entries(metas).map(([campo, valor]) => `${campo}: ${valor ?? '—'}`).join(', '));
    resposta.json(metas);
  });

  // para ver e analisar: uma aba por tabela
  rotas.get('/api/relatorios.xlsx', somenteGerente, (requisicao, resposta) => {
    const periodo = periodoDaConsulta(requisicao.query, dataLocal(relogio()));
    resposta.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    resposta.setHeader('Content-Disposition', `attachment; filename="ssc-relatorio-${periodo.de}_a_${periodo.ate}.xlsx"`);
    resposta.send(gerarPlanilhaDoRelatorio(gerarRelatorioDoPeriodo(banco, periodo, lerFiltros(requisicao.query))));
  });

  // para importar em outro sistema: uma senha por linha, sem nome de paciente
  rotas.get('/api/relatorios/senhas.csv', somenteGerente, (requisicao, resposta) => {
    const periodo = periodoDaConsulta(requisicao.query, dataLocal(relogio()));
    resposta.setHeader('Content-Type', 'text/csv; charset=utf-8');
    resposta.setHeader('Content-Disposition', `attachment; filename="ssc-senhas-${periodo.de}_a_${periodo.ate}.csv"`);
    resposta.send(gerarCsvDasSenhas(listarSenhasParaExportar(banco, periodo, lerFiltros(requisicao.query))));
  });

  return rotas;
}

module.exports = { criarRotasDeRelatorios };
