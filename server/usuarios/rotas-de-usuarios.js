/** @import { Router as TipoRouter } from 'express' */
/** @import { Componentes } from '../aplicacao/compor-componentes' */
/** @import { Usuario } from '../tipos' */
const { Router } = require('express');
const { gerarHashDeSenha } = require('../autenticacao/hash-de-senha');
const { corpoDaRequisicao, inteiroOuNulo } = require('../comum/campos-da-requisicao');
const { ErroHttp } = require('../comum/erro-http');
const { validarAlteracaoDeUsuario, validarNovoUsuario } = require('./validar-usuario');

/** @param {Usuario} antes @param {ReturnType<typeof validarAlteracaoDeUsuario>} depois @returns {string} */
function descreverMudancas(antes, depois) {
  const mudancas = [
    depois.perfil !== antes.perfil && `perfil ${antes.perfil} → ${depois.perfil}`,
    depois.ativo !== antes.ativo && (depois.ativo ? 'reativado' : 'desativado'),
    depois.senha && 'senha redefinida',
    depois.nome !== antes.nome && 'nome alterado',
  ].filter(Boolean);
  return [antes.usuario, mudancas.join(', ')].filter(Boolean).join(': ');
}

/** @param {Componentes} componentes @returns {TipoRouter} */
function criarRotasDeUsuarios({ auditoria, controleDeAcesso, sessoes, usuarios }) {
  const rotas = Router();
  const gerente = controleDeAcesso.exigirPerfil('gerente');

  rotas.get('/api/usuarios', gerente, (requisicao, resposta) => {
    resposta.json(usuarios.listar());
  });

  rotas.post('/api/usuarios', gerente, (requisicao, resposta) => {
    const { senha, ...novo } = validarNovoUsuario(corpoDaRequisicao(requisicao), requisicao.usuario);
    if (usuarios.existe(novo.usuario)) throw new ErroHttp(400, `O usuário "${novo.usuario}" já existe.`);
    const id = usuarios.criar({ ...novo, senhaHash: gerarHashDeSenha(senha) });
    auditoria.registrarDaRequisicao(requisicao, 'usuario_criado', `${novo.usuario} (${novo.perfil})`);
    resposta.json({ id });
  });

  rotas.put('/api/usuarios/:id', gerente, (requisicao, resposta) => {
    const alvo = usuarios.exigirPorId(inteiroOuNulo(requisicao.params.id));
    const alteracao = validarAlteracaoDeUsuario(corpoDaRequisicao(requisicao), requisicao.usuario, alvo);
    usuarios.alterar(alvo.id, alteracao);
    if (alteracao.senha) {
      const trocarNoProximoAcesso = alvo.id !== requisicao.usuario.id;
      usuarios.definirSenha(alvo.id, gerarHashDeSenha(alteracao.senha), { trocarNoProximoAcesso });
    }
    if (!alteracao.ativo || alteracao.senha) sessoes.encerrarOutras(alvo.id, requisicao.token);
    auditoria.registrarDaRequisicao(requisicao, 'usuario_alterado', descreverMudancas(alvo, alteracao));
    resposta.json({ ok: true });
  });

  return rotas;
}

module.exports = { criarRotasDeUsuarios };
