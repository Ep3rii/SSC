/** @import { Router as TipoRouter } from 'express' */
/** @import { Componentes } from '../aplicacao/compor-componentes' */
/** @import { TipoDeSenha } from '../tipos' */
const { Router } = require('express');
const { temPerfil } = require('../autenticacao/controle-de-acesso');
const { corpoDaRequisicao, inteiroOuNulo } = require('../comum/campos-da-requisicao');
const { validarTipoDeSenha } = require('./validar-tipo-de-senha');

/** @param {TipoDeSenha} tipo @returns {string} */
const descreverTipo = ({ nome, letra, id, preferencial, ativo }) => `${nome} (${letra}, id ${id}${preferencial ? ', preferencial' : ''}${ativo ? '' : ', inativo'})`;

/** @param {Componentes} componentes @returns {TipoRouter} */
function criarRotasDeTiposDeSenha({ auditoria, controleDeAcesso, notificador, tiposDeSenha }) {
  const rotas = Router();

  rotas.get('/api/tipos-de-senha', controleDeAcesso.exigirPerfil(), (requisicao, resposta) => {
    resposta.json(tiposDeSenha.listar({ incluirInativos: requisicao.query.todos === '1' && temPerfil(requisicao.usuario, 'gerente') }));
  });

  rotas.post('/api/tipos-de-senha', controleDeAcesso.exigirPerfil('gerente'), (requisicao, resposta) => {
    const tipo = tiposDeSenha.criar(validarTipoDeSenha(corpoDaRequisicao(requisicao)));
    auditoria.registrarDaRequisicao(requisicao, 'tipo_de_senha_criado', descreverTipo(tipo));
    // o totem redesenha os botões ao receber o aviso de configuração
    notificador.configuracoesAlteradas();
    resposta.json(tipo);
  });

  rotas.put('/api/tipos-de-senha/:id', controleDeAcesso.exigirPerfil('gerente'), (requisicao, resposta) => {
    const tipo = tiposDeSenha.alterar(inteiroOuNulo(requisicao.params.id), validarTipoDeSenha(corpoDaRequisicao(requisicao)));
    auditoria.registrarDaRequisicao(requisicao, 'tipo_de_senha_alterado', descreverTipo(tipo));
    notificador.configuracoesAlteradas();
    resposta.json(tipo);
  });

  return rotas;
}

module.exports = { criarRotasDeTiposDeSenha };
