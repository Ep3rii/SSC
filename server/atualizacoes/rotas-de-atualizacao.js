/** @import { Router as TipoRouter } from 'express' */
/** @import { Componentes } from '../aplicacao/compor-componentes' */
const { Router } = require('express');
const { corpoDaRequisicao } = require('../comum/campos-da-requisicao');
const { ErroHttp } = require('../comum/erro-http');
const { partesDaVersao } = require('./comparar-versoes');

/** @param {Componentes} componentes @returns {TipoRouter} */
function criarRotasDeAtualizacao({ controleDeAcesso, verificadorDeAtualizacao }) {
  const rotas = Router();
  const somenteAdmin = controleDeAcesso.exigirPerfil('admin');

  rotas.get('/api/admin/atualizacao', somenteAdmin, (requisicao, resposta) => {
    resposta.json(verificadorDeAtualizacao.situacao());
  });

  rotas.post('/api/admin/atualizacao/verificar', somenteAdmin, async (requisicao, resposta) => {
    await verificadorDeAtualizacao.verificar();
    resposta.json(verificadorDeAtualizacao.situacao());
  });

  rotas.post('/api/admin/atualizacao/dispensar', somenteAdmin, (requisicao, resposta) => {
    const versao = String(corpoDaRequisicao(requisicao).versao ?? '');
    if (!partesDaVersao(versao)) throw new ErroHttp(400, `Versão inválida: recebido "${versao.slice(0, 20)}", esperado o formato 2.14.0.`);
    verificadorDeAtualizacao.dispensar(versao);
    resposta.json(verificadorDeAtualizacao.situacao());
  });

  return rotas;
}

module.exports = { criarRotasDeAtualizacao };
