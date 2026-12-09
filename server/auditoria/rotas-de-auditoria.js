/** @import { Request, Router as TipoRouter } from 'express' */
/** @import { Componentes } from '../aplicacao/compor-componentes' */
/** @import { FiltroDeAuditoria, Relogio } from '../tipos' */
const { Router } = require('express');
const { exigirDataIso, exigirOpcao, inteiroOuNulo, textoOuNulo } = require('../comum/campos-da-requisicao');
const { dataLocal } = require('../comum/data-hora-local');
const { ErroHttp } = require('../comum/erro-http');
const { CATEGORIAS_DE_AUDITORIA } = require('./categorias-de-auditoria');
const { gerarCsvDaAuditoria } = require('./csv-da-auditoria');
const { verificarIntegridade } = require('./verificar-integridade');
const { comPlural } = require('../comum/plural');

/** @param {Request['query']} consulta @param {Relogio} relogio @returns {FiltroDeAuditoria} */
function lerFiltro(consulta, relogio) {
  const de = exigirDataIso(textoOuNulo(consulta.de, 10) ?? dataLocal(relogio()));
  const ate = exigirDataIso(textoOuNulo(consulta.ate, 10) ?? de);
  if (de > ate) throw new ErroHttp(400, `Período inválido: o início (${de}) deve ser até o fim (${ate}).`);
  const categoria = textoOuNulo(consulta.categoria, 20);
  return {
    de, ate, categoria: categoria && exigirOpcao(categoria, Object.keys(CATEGORIAS_DE_AUDITORIA), 'Categoria'),
    usuario: textoOuNulo(consulta.usuario, 60), busca: textoOuNulo(consulta.q, 100), acao: textoOuNulo(consulta.acao, 40),
    pagina: inteiroOuNulo(consulta.pagina) ?? 1,
  };
}

/** @param {Componentes} componentes @returns {TipoRouter} */
function criarRotasDeAuditoria({ auditoria, banco, consultaDeAuditoria, controleDeAcesso, relogio }) {
  const rotas = Router();
  const somenteAdmin = controleDeAcesso.exigirPerfil('admin');

  rotas.get('/api/admin/auditoria', somenteAdmin, (requisicao, resposta) => {
    resposta.json(consultaDeAuditoria.consultar(lerFiltro(requisicao.query, relogio)));
  });

  rotas.get('/api/admin/auditoria/integridade', somenteAdmin, (requisicao, resposta) => {
    const resultado = verificarIntegridade(banco.percorrer('SELECT * FROM auditoria ORDER BY id'));
    const detalhe = resultado.integra
      ? `${resultado.verificados} registros íntegros` : `PROBLEMA no registro ${resultado.problema_id}: ${resultado.motivo}`;
    auditoria.registrarDaRequisicao(requisicao, 'auditoria_verificada', detalhe);
    resposta.json(resultado);
  });

  rotas.get('/api/admin/auditoria.csv', somenteAdmin, (requisicao, resposta) => {
    const filtro = lerFiltro(requisicao.query, relogio);
    const registros = consultaDeAuditoria.listarParaExportar(filtro);
    auditoria.registrarDaRequisicao(requisicao, 'auditoria_exportada', `${comPlural(registros.length, 'registro', 'registros')} de ${filtro.de} a ${filtro.ate}`);
    resposta.setHeader('Content-Type', 'text/csv; charset=utf-8');
    resposta.setHeader('Content-Disposition', `attachment; filename="ssc-auditoria-${filtro.de}_a_${filtro.ate}.csv"`);
    resposta.send(gerarCsvDaAuditoria(registros));
  });

  return rotas;
}

module.exports = { criarRotasDeAuditoria };
