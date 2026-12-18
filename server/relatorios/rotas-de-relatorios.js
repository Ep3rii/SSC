/** @import { Router as TipoRouter, Request } from 'express' */
/** @import { Componentes } from '../aplicacao/compor-componentes' */
/** @import { RelatorioDoPeriodo } from '../tipos' */
const fs = require('node:fs');
const { Router } = require('express');
const { textoOuNulo } = require('../comum/campos-da-requisicao');
const { dataLocal } = require('../comum/data-hora-local');
const { gerarPlanilhaDoRelatorio } = require('./planilha-do-relatorio');
const { exigirPeriodo, gerarRelatorioDoPeriodo } = require('./relatorio-do-periodo');
const { lerFiltros } = require('./filtros-do-relatorio');

/** ?de=&ate=, ou só ?data= (um dia, o formato de antes); sem nada, hoje. @param {Request['query']} consulta @param {string} hoje */
function periodoDaConsulta(consulta, hoje) {
  const dia = textoOuNulo(consulta.data, 10);
  const de = textoOuNulo(consulta.de, 10) ?? dia ?? hoje;
  return exigirPeriodo({ de, ate: textoOuNulo(consulta.ate, 10) ?? dia ?? de });
}

/**
 * Até dois meses o relatório sai na hora, na thread principal (poucos milissegundos). Mais que isso vai para a thread
 * de relatórios: com anos de senhas, a conta leva segundos e pararia as chamadas.
 */
const DIAS_NA_HORA = 62;

/** @param {{ de: string, ate: string }} periodo @returns {boolean} */
const periodoLongo = ({ de, ate }) => (Date.parse(ate) - Date.parse(de)) / 86_400_000 + 1 > DIAS_NA_HORA;

/** @param {Componentes} componentes @returns {TipoRouter} */
function criarRotasDeRelatorios({ banco, controleDeAcesso, relatoriosEmSegundoPlano, relogio }) {
  const rotas = Router();
  const somenteGerente = controleDeAcesso.exigirPerfil('gerente');

  /**
   * @param {Request} requisicao @param {{ comparar?: boolean, hoje?: string }} [opcoes]
   * @returns {Promise<{ periodo: { de: string, ate: string }, relatorio: RelatorioDoPeriodo }>}
   */
  async function relatorioDoPedido(requisicao, opcoes = {}) {
    const periodo = periodoDaConsulta(requisicao.query, dataLocal(relogio()));
    const filtros = lerFiltros(requisicao.query);
    const relatorio = periodoLongo(periodo)
      ? await relatoriosEmSegundoPlano.relatorio(periodo, filtros, opcoes)
      : gerarRelatorioDoPeriodo(banco, periodo, filtros, opcoes);
    return { periodo, relatorio };
  }

  rotas.get('/api/relatorios', somenteGerente, async (requisicao, resposta) => {
    resposta.json((await relatorioDoPedido(requisicao, { comparar: true, hoje: dataLocal(relogio()) })).relatorio);
  });

  // para ver e analisar: uma aba por tabela
  rotas.get('/api/relatorios.xlsx', somenteGerente, async (requisicao, resposta) => {
    const { periodo, relatorio } = await relatorioDoPedido(requisicao);
    resposta.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    resposta.setHeader('Content-Disposition', `attachment; filename="ssc-relatorio-${periodo.de}_a_${periodo.ate}.xlsx"`);
    resposta.send(gerarPlanilhaDoRelatorio(relatorio));
  });

  // para importar em outro sistema: uma senha por linha, sem nome de paciente; vai do arquivo temporário à rede
  rotas.get('/api/relatorios/senhas.csv', somenteGerente, async (requisicao, resposta) => {
    const periodo = periodoDaConsulta(requisicao.query, dataLocal(relogio()));
    const arquivo = await relatoriosEmSegundoPlano.csvDasSenhas(periodo, lerFiltros(requisicao.query));
    resposta.setHeader('Content-Type', 'text/csv; charset=utf-8');
    resposta.setHeader('Content-Disposition', `attachment; filename="ssc-senhas-${periodo.de}_a_${periodo.ate}.csv"`);
    const leitura = fs.createReadStream(arquivo);
    leitura.on('close', () => fs.rm(arquivo, { force: true }, () => {}));
    leitura.pipe(resposta);
  });

  return rotas;
}

module.exports = { criarRotasDeRelatorios };
