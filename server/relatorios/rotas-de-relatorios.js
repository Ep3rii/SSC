/** @import { Router as TipoRouter, Request } from 'express' */
/** @import { Componentes } from '../aplicacao/compor-componentes' */
const { Router } = require('express');
const { textoOuNulo } = require('../comum/campos-da-requisicao');
const { dataLocal } = require('../comum/data-hora-local');
const { gerarCsvDoRelatorio } = require('./csv-do-relatorio');
const { exigirPeriodo, gerarRelatorioDoPeriodo } = require('./relatorio-do-periodo');

/** ?de=&ate=, ou só ?data= (um dia, o formato de antes); sem nada, hoje. @param {Request['query']} consulta @param {string} hoje */
function periodoDaConsulta(consulta, hoje) {
  const dia = textoOuNulo(consulta.data, 10);
  const de = textoOuNulo(consulta.de, 10) ?? dia ?? hoje;
  return exigirPeriodo({ de, ate: textoOuNulo(consulta.ate, 10) ?? dia ?? de });
}

/** @param {Componentes} componentes @returns {TipoRouter} */
function criarRotasDeRelatorios({ banco, controleDeAcesso, relogio }) {
  const rotas = Router();
  const somenteGerente = controleDeAcesso.exigirPerfil('gerente');

  rotas.get('/api/relatorios', somenteGerente, (requisicao, resposta) => {
    resposta.json(gerarRelatorioDoPeriodo(banco, periodoDaConsulta(requisicao.query, dataLocal(relogio()))));
  });

  rotas.get('/api/relatorios.csv', somenteGerente, (requisicao, resposta) => {
    const periodo = periodoDaConsulta(requisicao.query, dataLocal(relogio()));
    resposta.setHeader('Content-Type', 'text/csv; charset=utf-8');
    resposta.setHeader('Content-Disposition', `attachment; filename="ssc-relatorio-${periodo.de}_a_${periodo.ate}.csv"`);
    resposta.send(gerarCsvDoRelatorio(gerarRelatorioDoPeriodo(banco, periodo)));
  });

  return rotas;
}

module.exports = { criarRotasDeRelatorios };
