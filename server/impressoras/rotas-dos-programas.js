/** @import { Request, Router as TipoRouter } from 'express' */
/** @import { Componentes } from '../aplicacao/compor-componentes' */
const express = require('express');
const { corpoDaRequisicao } = require('../comum/campos-da-requisicao');
const { ErroHttp } = require('../comum/erro-http');
const { codigoDeVerificacao } = require('./codigo-de-verificacao');

const API_DO_PROGRAMA = '/api/programa-de-impressao';
const API_DO_PAINEL = '/api/admin/programas-de-impressao';
/** O programa espera até 25 s por uma senha e chama de novo: o painel o vê conectado o tempo todo. */
const ESPERA_MAXIMA_MS = 25_000;

/** "Authorization: Programa <id>:<segredo>". @param {Request} requisicao @returns {{ id: string, segredo: string }} */
function credenciaisDoPrograma(requisicao) {
  const [, id = '', segredo = ''] = /^Programa ([^:\s]+):(\S+)$/.exec(requisicao.get('authorization') ?? '') ?? [];
  if (!id || segredo.length < 32) throw new ErroHttp(401, 'Programa de impressão sem identificação: esperado "Authorization: Programa <id>:<segredo>".');
  return { id, segredo };
}

/**
 * As rotas que o programa de impressão do totem chama: ele se apresenta, pede senhas e devolve o resultado.
 * @param {TipoRouter} rotas @param {Componentes} componentes @returns {void}
 */
function rotasDoPrograma(rotas, { ambiente, programasDeImpressao, filaDosProgramas, impressoras }) {
  rotas.get(`${API_DO_PROGRAMA}/ola`, (requisicao, resposta) => resposta.json({ ssc: true, versao: ambiente.versao }));

  rotas.post(`${API_DO_PROGRAMA}/conectar`, (requisicao, resposta) => {
    const origem = { ip: requisicao.ip ?? '', segura: requisicao.secure };
    const programa = programasDeImpressao.apresentar(credenciaisDoPrograma(requisicao), corpoDaRequisicao(requisicao), origem);
    resposta.json({ aprovado: programa.aprovado, impressoras: programa.aprovado ? impressoras.doPrograma(programa.id) : [] });
  });

  rotas.get(`${API_DO_PROGRAMA}/trabalho`, async (requisicao, resposta) => {
    const programa = programasDeImpressao.autenticar(credenciaisDoPrograma(requisicao));
    if (!programa.aprovado) throw new ErroHttp(403, `O computador ${programa.computador} aguarda aprovação em Configurações › Impressoras do totem.`);
    programasDeImpressao.registrarVisita(programa.id);
    const espera = Math.min(Math.max(Number(requisicao.query.espera) || ESPERA_MAXIMA_MS, 1000), ESPERA_MAXIMA_MS);
    // programa reiniciado ou rede que caiu durante a espera: a senha seguinte não vai para esta conexão morta
    const conexao = new AbortController();
    resposta.on('close', () => conexao.abort());
    const trabalho = await filaDosProgramas.aguardarTrabalho(programa.id, espera, conexao.signal);
    if (trabalho && conexao.signal.aborted) {
      filaDosProgramas.devolver(trabalho.id);
      return;
    }
    resposta.json({ trabalho });
  });

  rotas.post(`${API_DO_PROGRAMA}/trabalho/:trabalho`, (requisicao, resposta) => {
    const programa = programasDeImpressao.autenticar(credenciaisDoPrograma(requisicao));
    if (!programa.aprovado) throw new ErroHttp(403, `O computador ${programa.computador} aguarda aprovação em Configurações › Impressoras do totem.`);
    const corpo = corpoDaRequisicao(requisicao);
    const erro = corpo.ok === true ? null : String(corpo.erro ?? 'A impressora não imprimiu.').slice(0, 200);
    const situacao = corpo.situacao === 'pouco_papel' ? 'pouco_papel' : 'ok';
    resposta.json({ recebido: filaDosProgramas.responder(programa.id, String(requisicao.params.trabalho), { ok: corpo.ok === true, erro, situacao }) });
  });
}

/**
 * Configurações › Impressoras do totem: os computadores com o programa de impressão (só o administrador).
 * @param {TipoRouter} rotas @param {Componentes} componentes @returns {void}
 */
function rotasDoPainel(rotas, { auditoria, controleDeAcesso, httpsDaClinica, programasDeImpressao }) {
  const somenteAdmin = controleDeAcesso.exigirPerfil('admin');
  rotas.get(API_DO_PAINEL, somenteAdmin, (requisicao, resposta) => {
    const der = httpsDaClinica.autoridade()?.der;
    // o computador não tem tela: só o tablet mostra o código para conferir
    resposta.json(programasDeImpressao.listar().map((programa) => ({
      ...programa,
      codigo_de_verificacao: der && programa.conexao_segura && programa.sistema === 'android' ? codigoDeVerificacao(der, programa.id) : null,
    })));
  });

  rotas.post(`${API_DO_PAINEL}/:id/aprovar`, somenteAdmin, (requisicao, resposta) => {
    const programa = programasDeImpressao.aprovar(String(requisicao.params.id));
    auditoria.registrarDaRequisicao(requisicao, 'programa_de_impressao_aprovado', programa.computador);
    resposta.json(programa);
  });

  rotas.delete(`${API_DO_PAINEL}/:id`, somenteAdmin, (requisicao, resposta) => {
    const programa = programasDeImpressao.excluir(String(requisicao.params.id));
    auditoria.registrarDaRequisicao(requisicao, 'programa_de_impressao_excluido', programa.computador);
    resposta.json({ ok: true });
  });
}

/** @param {Componentes} componentes @returns {TipoRouter} */
function criarRotasDosProgramasDeImpressao(componentes) {
  const rotas = express.Router();
  rotasDoPrograma(rotas, componentes);
  rotasDoPainel(rotas, componentes);
  return rotas;
}

module.exports = { criarRotasDosProgramasDeImpressao };
