/** @import { Router as TipoRouter } from 'express' */
/** @import { Componentes } from '../aplicacao/compor-componentes' */
const { Router } = require('express');
const { corpoDaRequisicao } = require('../comum/campos-da-requisicao');
const { ErroHttp } = require('../comum/erro-http');
const { gerarHashDeSenha, senhaConfere } = require('./hash-de-senha');
const { exigirSenhaForte } = require('./politica-de-senha');

/** @param {Componentes} componentes @returns {TipoRouter} */
function criarRotaDeTrocarSenha({ auditoria, controleDeAcesso, primeiroAcesso, sessoes, usuarios }) {
  return Router().post('/api/auth/trocar-senha', controleDeAcesso.exigirLogin(), (requisicao, resposta) => {
    const { atual, nova } = corpoDaRequisicao(requisicao);
    const usuario = usuarios.exigirPorId(requisicao.usuario.id);
    if (!senhaConfere(String(atual || '').slice(0, 200), usuario.senha_hash)) throw new ErroHttp(400, 'Senha atual incorreta.');
    const senhaNova = exigirSenhaForte(nova, usuario);
    if (senhaConfere(senhaNova, usuario.senha_hash)) throw new ErroHttp(400, 'A nova senha deve ser diferente da atual.');
    usuarios.definirSenha(usuario.id, gerarHashDeSenha(senhaNova), { trocarNoProximoAcesso: false });
    // quem conhecia a senha antiga perde o acesso nos outros computadores
    sessoes.encerrarOutras(usuario.id, requisicao.token);
    if (usuario.usuario === 'admin') primeiroAcesso.concluir();
    auditoria.registrarDaRequisicao(requisicao, 'senha_trocada');
    resposta.json({ ok: true });
  });
}

module.exports = { criarRotaDeTrocarSenha };
