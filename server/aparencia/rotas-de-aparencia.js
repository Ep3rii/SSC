/** @import { Router as TipoRouter } from 'express' */
/** @import { Componentes } from '../aplicacao/compor-componentes' */
const express = require('express');
const { corpoDaRequisicao } = require('../comum/campos-da-requisicao');
const { cssDoTema, gerarTemaDaClinica } = require('./tema-da-clinica');
const { TAMANHO_MAXIMO_BYTES, TELAS_COM_LOGO, exigirTelaDoLogo } = require('./logo-da-clinica');

/** @param {unknown} tela @returns {string} para a auditoria */
const qualLogo = (tela) => (exigirTelaDoLogo(tela) === 'geral' ? 'logo geral' : `logo da tela ${String(tela)}`);

/** Aberto direto no navegador, um SVG seria uma página: nada de script, nada vindo de fora. */
const CSP_DO_LOGO_SVG = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox";

/** @param {Componentes} componentes @returns {TipoRouter} */
function criarRotasDeAparencia({ auditoria, configuracoes, controleDeAcesso, logoDaClinica, logoImpresso, notificador }) {
  const rotas = express.Router();
  const somenteAdmin = controleDeAcesso.exigirPerfil('admin');

  // pública: toda tela carrega esta folha logo depois do base.css; sempre revalidada para a cor nova valer na hora
  rotas.get('/aparencia.css', (requisicao, resposta) => {
    resposta.type('text/css').set('Cache-Control', 'no-cache').send(cssDoTema(gerarTemaDaClinica(configuracoes.ler())));
  });

  // geral em /marca/logo-da-clinica; o próprio de uma tela em /marca/logo-da-clinica/<tela>
  rotas.get(['/marca/logo-da-clinica', '/marca/logo-da-clinica/:tela'], (requisicao, resposta) => {
    const tela = String(requisicao.params.tela ?? '');
    const logo = tela && !TELAS_COM_LOGO.includes(tela) ? null : logoDaClinica.atual(tela);
    if (!logo) {
      resposta.status(404).end();
      return;
    }
    if (logo.formato === 'svg') resposta.set('Content-Security-Policy', CSP_DO_LOGO_SVG);
    resposta.set({ 'Content-Type': logo.tipo, 'Cache-Control': 'no-cache' }).sendFile(logo.arquivo);
  });

  // o corpo é a imagem em si; o tamanho e o formato real são conferidos por LogoDaClinica
  const corpoDaImagem = express.raw({ type: () => true, limit: TAMANHO_MAXIMO_BYTES + 1 });
  rotas.post('/api/admin/aparencia/logo', somenteAdmin, corpoDaImagem, (requisicao, resposta) => {
    const { tela } = requisicao.query;
    logoDaClinica.salvar(Buffer.isBuffer(requisicao.body) ? requisicao.body : Buffer.alloc(0), tela);
    auditoria.registrarDaRequisicao(requisicao, 'logo_alterado', `${qualLogo(tela)} enviado`);
    notificador.configuracoesAlteradas();
    resposta.json({ logo_da_clinica: logoDaClinica.endereco(), logos: logoDaClinica.enderecosDasTelas(), proprios: logoDaClinica.proprios() });
  });

  rotas.delete('/api/admin/aparencia/logo', somenteAdmin, (requisicao, resposta) => {
    const { tela } = requisicao.query;
    logoDaClinica.remover(tela);
    auditoria.registrarDaRequisicao(requisicao, 'logo_alterado', `${qualLogo(tela)} removido`);
    notificador.configuracoesAlteradas();
    resposta.json({ logo_da_clinica: logoDaClinica.endereco(), logos: logoDaClinica.enderecosDasTelas(), proprios: logoDaClinica.proprios() });
  });

  // o logo da senha impressa em pontos: o painel o desenha no navegador e manda (ver logo-impresso.js)
  rotas.get('/api/admin/aparencia/logo-impresso', somenteAdmin, (requisicao, resposta) => resposta.json(logoImpresso.situacao()));
  rotas.put('/api/admin/aparencia/logo-impresso', somenteAdmin, express.json({ limit: '200kb' }), (requisicao, resposta) => {
    logoImpresso.salvar(corpoDaRequisicao(requisicao));
    resposta.json(logoImpresso.situacao());
  });

  return rotas;
}

module.exports = { criarRotasDeAparencia };
