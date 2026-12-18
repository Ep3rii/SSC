/** @import { Router as TipoRouter } from 'express' */
/** @import { Componentes } from '../aplicacao/compor-componentes' */
const { Router } = require('express');
const { corpoDaRequisicao, textoOuNulo } = require('../comum/campos-da-requisicao');
const { ErroHttp } = require('../comum/erro-http');
const { tokenDaRequisicao } = require('./controle-de-acesso');
const { criarRotaDeTrocarSenha } = require('./rota-de-trocar-senha');

const TAMANHO_MAXIMO_DA_SENHA_RECEBIDA = 200;

/** @param {Componentes} componentes @returns {TipoRouter} */
function criarRotaDeLogin({ auditoria, limiteDeTentativas, servicoDeLogin, sessoes, usuarios }) {
  return Router().post('/api/auth/login', (requisicao, resposta) => {
    const corpo = corpoDaRequisicao(requisicao);
    const ip = requisicao.ip ?? '';
    const nomeDeUsuario = textoOuNulo(corpo.usuario, 60) ?? '';
    servicoDeLogin.exigirLiberado(ip, nomeDeUsuario);
    const usuario = servicoDeLogin.conferir(ip, nomeDeUsuario, String(corpo.senha || '').slice(0, TAMANHO_MAXIMO_DA_SENHA_RECEBIDA));
    if (!usuario) {
      const acao = limiteDeTentativas.registrarFalha(ip, nomeDeUsuario) ? 'login_bloqueado' : 'login_falhou';
      // quem digita a senha no campo do usuário não a deixa gravada na auditoria: só usuários que existem aparecem
      const informado = usuarios.existe(nomeDeUsuario) ? nomeDeUsuario : '(usuário inexistente)';
      auditoria.registrarDaRequisicao(requisicao, acao, `usuário informado: ${nomeDeUsuario ? informado : '(vazio)'}`, null);
      throw new ErroHttp(401, 'Usuário ou senha inválidos.');
    }
    auditoria.registrarDaRequisicao(requisicao, 'login', corpo.desbloqueio ? 'desbloqueou a tela' : '', usuario);
    const { id, nome, usuario: login, perfil, trocar_senha: trocarSenha } = usuario;
    resposta.json({ token: sessoes.criar(id), usuario: { id, nome, usuario: login, perfil, trocar_senha: Boolean(trocarSenha) } });
  });
}

/** @param {Componentes} componentes @returns {TipoRouter} */
function criarRotasDaSessao({ auditoria, configuracoes, controleDeAcesso, sessoes }) {
  const rotas = Router();

  // pedido pelo painel quando a tela fica sem uso; desbloquear é fazer um novo login
  rotas.post('/api/auth/bloquear', (requisicao, resposta) => {
    const token = tokenDaRequisicao(requisicao);
    const sessao = sessoes.buscar(token);
    if (token && sessao) {
      sessoes.encerrar(token);
      auditoria.registrarDaRequisicao(requisicao, 'sessao_bloqueada', `sem uso por ${configuracoes.minutosDeInatividade()} min`, sessao.usuario);
    }
    resposta.json({ ok: true });
  });

  // uso sem chamadas ao servidor (ex.: formulário longo): o próprio exigirLogin registra o uso
  rotas.post('/api/auth/atividade', controleDeAcesso.exigirLogin(), (requisicao, resposta) => {
    resposta.json({ ok: true });
  });

  rotas.post('/api/auth/logout', controleDeAcesso.exigirLogin(), (requisicao, resposta) => {
    sessoes.encerrar(requisicao.token);
    auditoria.registrarDaRequisicao(requisicao, 'logout');
    resposta.json({ ok: true });
  });

  rotas.get('/api/auth/me', controleDeAcesso.exigirLogin(), (requisicao, resposta) => {
    resposta.json({ ...requisicao.usuario, trocar_senha: Boolean(requisicao.usuario.trocar_senha) });
  });

  return rotas;
}

/** @param {Componentes} componentes @returns {TipoRouter} */
function criarRotasDeAutenticacao(componentes) {
  return Router().use(criarRotaDeLogin(componentes), criarRotasDaSessao(componentes), criarRotaDeTrocarSenha(componentes));
}

module.exports = { criarRotasDeAutenticacao };
