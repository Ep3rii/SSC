/** @import { Router as TipoRouter } from 'express' */
/** @import { Componentes } from '../aplicacao/compor-componentes' */
const express = require('express');
const { cssDoTema, gerarTemaDaClinica } = require('./tema-da-clinica');
const { TAMANHO_MAXIMO_BYTES } = require('./logo-da-clinica');

/** @param {Componentes} componentes @returns {TipoRouter} */
function criarRotasDeAparencia({ auditoria, configuracoes, controleDeAcesso, logoDaClinica, notificador }) {
  const rotas = express.Router();
  const somenteAdmin = controleDeAcesso.exigirPerfil('admin');

  // pública: toda tela carrega esta folha logo depois do base.css; sempre revalidada para a cor nova valer na hora
  rotas.get('/aparencia.css', (requisicao, resposta) => {
    resposta.type('text/css').set('Cache-Control', 'no-cache').send(cssDoTema(gerarTemaDaClinica(configuracoes.ler())));
  });

  rotas.get('/marca/logo-da-clinica', (requisicao, resposta) => {
    const logo = logoDaClinica.atual();
    if (!logo) {
      resposta.status(404).end();
      return;
    }
    resposta.type(logo.tipo).set('Cache-Control', 'no-cache').sendFile(logo.arquivo);
  });

  // o corpo é a imagem em si; o tamanho e o formato real são conferidos por LogoDaClinica
  const corpoDaImagem = express.raw({ type: () => true, limit: TAMANHO_MAXIMO_BYTES + 1 });
  rotas.post('/api/admin/aparencia/logo', somenteAdmin, corpoDaImagem, (requisicao, resposta) => {
    logoDaClinica.salvar(Buffer.isBuffer(requisicao.body) ? requisicao.body : Buffer.alloc(0));
    auditoria.registrarDaRequisicao(requisicao, 'logo_alterado', 'logo da clínica enviado');
    notificador.configuracoesAlteradas();
    resposta.json({ logo_da_clinica: logoDaClinica.endereco() });
  });

  rotas.delete('/api/admin/aparencia/logo', somenteAdmin, (requisicao, resposta) => {
    logoDaClinica.remover();
    auditoria.registrarDaRequisicao(requisicao, 'logo_alterado', 'logo da clínica removido');
    notificador.configuracoesAlteradas();
    resposta.json({ logo_da_clinica: null });
  });

  return rotas;
}

module.exports = { criarRotasDeAparencia };
