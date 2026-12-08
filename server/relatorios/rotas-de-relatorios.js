/** @import { Router as TipoRouter } from 'express' */
/** @import { Componentes } from '../aplicacao/compor-componentes' */
const { Router } = require('express');
const { textoOuNulo } = require('../comum/campos-da-requisicao');
const { dataLocal } = require('../comum/data-hora-local');
const { gerarRelatorioDoDia } = require('./relatorio-do-dia');

/** @param {Componentes} componentes @returns {TipoRouter} */
function criarRotasDeRelatorios({ banco, controleDeAcesso, relogio }) {
  return Router().get('/api/relatorios', controleDeAcesso.exigirPerfil('gerente'), (requisicao, resposta) => {
    resposta.json(gerarRelatorioDoDia(banco, textoOuNulo(requisicao.query.data, 10) ?? dataLocal(relogio())));
  });
}

module.exports = { criarRotasDeRelatorios };
