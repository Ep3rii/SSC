/** @import { Router as TipoRouter } from 'express' */
/** @import { Componentes } from '../aplicacao/compor-componentes' */
/** @import { CorpoDaRequisicao, DadosDoLocal } from '../tipos' */
const { Router } = require('express');
const { temPerfil } = require('../autenticacao/controle-de-acesso');
const { corpoDaRequisicao, exigirPreenchido, inteiroOuNulo, situacaoAtivo, textoOuNulo } = require('../comum/campos-da-requisicao');

/** @param {CorpoDaRequisicao} corpo @returns {DadosDoLocal} */
function validarLocal(corpo) {
  const tipo = corpo.tipo === 'consultorio' ? 'consultorio' : 'guiche';
  return {
    nome: exigirPreenchido(textoOuNulo(corpo.nome, 60), 'o nome'),
    tipo,
    profissional: tipo === 'consultorio' ? textoOuNulo(corpo.profissional, 80) : null,
    ativo: situacaoAtivo(corpo.ativo),
  };
}

/** @param {Componentes} componentes @returns {TipoRouter} */
function criarRotasDeLocais({ auditoria, controleDeAcesso, locais, notificador }) {
  const rotas = Router();

  rotas.get('/api/locais', controleDeAcesso.exigirPerfil(), (requisicao, resposta) => {
    resposta.json(locais.listar({ incluirInativos: requisicao.query.todos === '1' && temPerfil(requisicao.usuario, 'gerente') }));
  });

  rotas.post('/api/locais', controleDeAcesso.exigirPerfil('gerente'), (requisicao, resposta) => {
    const local = locais.criar(validarLocal(corpoDaRequisicao(requisicao)));
    auditoria.registrarDaRequisicao(requisicao, 'local_criado', `${local.nome} (id ${local.id})`);
    notificador.filaAtualizada();
    resposta.json(local);
  });

  rotas.put('/api/locais/:id', controleDeAcesso.exigirPerfil('gerente'), (requisicao, resposta) => {
    const local = locais.alterar(inteiroOuNulo(requisicao.params.id), validarLocal(corpoDaRequisicao(requisicao)));
    auditoria.registrarDaRequisicao(requisicao, 'local_alterado', `${local.nome} (id ${local.id})${local.ativo ? '' : ', inativo'}`);
    notificador.filaAtualizada();
    resposta.json(local);
  });

  return rotas;
}

module.exports = { criarRotasDeLocais };
