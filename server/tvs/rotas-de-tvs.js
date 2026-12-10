/** @import { Router as TipoRouter } from 'express' */
/** @import { Componentes } from '../aplicacao/compor-componentes' */
/** @import { TvCadastrada } from '../tipos' */
const { Router } = require('express');
const { corpoDaRequisicao, inteiroOuNulo } = require('../comum/campos-da-requisicao');
const { validarTv } = require('./validar-tv');

/** Para a auditoria. @param {TvCadastrada} tv @returns {string} */
const descreverTv = ({ id, nome, endereco, ativa }) => `${nome} (id ${id}, /tv/?tela=${endereco})${ativa ? '' : ', inativa'}`;

/** Cadastros › TVs: gerente e administrador. @param {Componentes} componentes @returns {TipoRouter} */
function criarRotasDeTvs({ auditoria, controleDeAcesso, locais, notificador, tvs }) {
  const rotas = Router();
  const somenteGerente = controleDeAcesso.exigirPerfil('gerente');
  const idsDosLocais = () => new Set(locais.listar({ incluirInativos: true }).map(({ id }) => id));

  // pública: a página inicial lista as TVs para quem esqueceu o endereço de uma delas. Só nome, endereço e os
  // nomes dos locais (os mesmos que a própria TV mostra); locais null = todos
  rotas.get('/api/tvs/publicas', (requisicao, resposta) => {
    const nomeDoLocal = new Map(locais.listar({ incluirInativos: true }).map(({ id, nome }) => [id, nome]));
    resposta.json(tvs.listar().filter(({ ativa }) => ativa).map(({ nome, endereco, locais: ids }) => ({
      nome, endereco, locais: ids && ids.map((id) => nomeDoLocal.get(id) ?? `local ${id}`),
    })));
  });

  rotas.get('/api/tvs', somenteGerente, (requisicao, resposta) => {
    resposta.json(tvs.listar());
  });

  rotas.post('/api/tvs', somenteGerente, (requisicao, resposta) => {
    const tv = tvs.criar(validarTv(corpoDaRequisicao(requisicao), idsDosLocais()));
    auditoria.registrarDaRequisicao(requisicao, 'tv_criada', descreverTv(tv));
    notificador.configuracoesAlteradas();
    resposta.json(tv);
  });

  rotas.put('/api/tvs/:id', somenteGerente, (requisicao, resposta) => {
    const tv = tvs.alterar(inteiroOuNulo(requisicao.params.id), validarTv(corpoDaRequisicao(requisicao), idsDosLocais()));
    auditoria.registrarDaRequisicao(requisicao, 'tv_alterada', descreverTv(tv));
    // as TVs abertas recarregam a própria configuração com o aviso de configuração
    notificador.configuracoesAlteradas();
    resposta.json(tv);
  });

  return rotas;
}

module.exports = { criarRotasDeTvs };
