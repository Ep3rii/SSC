/** @import { Request, Router as TipoRouter } from 'express' */
/** @import { Componentes } from '../aplicacao/compor-componentes' */
const express = require('express');
const { corpoDaRequisicao, inteiroOuNulo } = require('../comum/campos-da-requisicao');
const { tipoDoFormato } = require('./logo-da-clinica');

const PERFIS = '/api/admin/aparencia/perfis';
/** O mesmo cuidado do logo atual: aberto direto no navegador, um SVG não roda script nem busca nada de fora. */
const CSP_DO_LOGO_SVG = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox";

/** @param {Request} requisicao @returns {number | null} */
const idDoPerfil = (requisicao) => inteiroOuNulo(requisicao.params.id);

/**
 * Pública como os logos atuais: a prévia de cada perfil no painel. O nome é o hash do conteúdo, então nunca muda.
 * @param {TipoRouter} rotas @param {Componentes['acervoDeLogos']} acervoDeLogos @returns {void}
 */
function servirLogosDosPerfis(rotas, acervoDeLogos) {
  rotas.get('/marca/perfis/:arquivo', (requisicao, resposta) => {
    const arquivo = acervoDeLogos.arquivoPeloNome(String(requisicao.params.arquivo));
    const tipo = tipoDoFormato(String(requisicao.params.arquivo).split('.').pop() ?? '');
    if (!arquivo || !tipo) {
      resposta.status(404).end();
      return;
    }
    if (tipo.startsWith('image/svg')) resposta.set('Content-Security-Policy', CSP_DO_LOGO_SVG);
    resposta.set({ 'Content-Type': tipo, 'Cache-Control': 'public, max-age=31536000, immutable' }).sendFile(arquivo);
  });
}

/** @param {Componentes} componentes @returns {TipoRouter} */
function criarRotasDePerfisDeAparencia({ acervoDeLogos, auditoria, controleDeAcesso, notificador, perfisDeAparencia }) {
  const rotas = express.Router();
  const somenteAdmin = controleDeAcesso.exigirPerfil('admin');
  /** @param {Request} requisicao @param {string} detalhe */
  const registrar = (requisicao, detalhe) => auditoria.registrarDaRequisicao(requisicao, 'perfil_de_aparencia', detalhe);
  servirLogosDosPerfis(rotas, acervoDeLogos);

  rotas.get(PERFIS, somenteAdmin, (requisicao, resposta) => {
    resposta.json(perfisDeAparencia.situacao());
  });

  rotas.post(PERFIS, somenteAdmin, (requisicao, resposta) => {
    const perfil = perfisDeAparencia.salvarAtualComo(corpoDaRequisicao(requisicao).nome);
    registrar(requisicao, `Perfil "${perfil.nome}" criado com a aparência atual`);
    resposta.status(201).json(perfisDeAparencia.situacao());
  });

  rotas.post(`${PERFIS}/:id/aplicar`, somenteAdmin, (requisicao, resposta) => {
    const perfil = perfisDeAparencia.aplicar(idDoPerfil(requisicao));
    registrar(requisicao, `Perfil "${perfil.nome}" aplicado`);
    notificador.configuracoesAlteradas();
    resposta.json(perfisDeAparencia.situacao());
  });

  rotas.post(`${PERFIS}/:id/atualizar`, somenteAdmin, (requisicao, resposta) => {
    const perfil = perfisDeAparencia.atualizar(idDoPerfil(requisicao));
    registrar(requisicao, `Perfil "${perfil.nome}" atualizado com a aparência atual`);
    resposta.json(perfisDeAparencia.situacao());
  });

  rotas.put(`${PERFIS}/:id`, somenteAdmin, (requisicao, resposta) => {
    const { antes, depois } = perfisDeAparencia.renomear(idDoPerfil(requisicao), corpoDaRequisicao(requisicao).nome);
    registrar(requisicao, `Perfil "${antes}" renomeado para "${depois}"`);
    resposta.json(perfisDeAparencia.situacao());
  });

  rotas.delete(`${PERFIS}/:id`, somenteAdmin, (requisicao, resposta) => {
    const perfil = perfisDeAparencia.excluir(idDoPerfil(requisicao));
    registrar(requisicao, `Perfil "${perfil.nome}" excluído`);
    resposta.json(perfisDeAparencia.situacao());
  });

  return rotas;
}

module.exports = { criarRotasDePerfisDeAparencia };
