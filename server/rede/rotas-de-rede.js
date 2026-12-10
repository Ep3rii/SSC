/** @import { Router as TipoRouter } from 'express' */
/** @import { Componentes } from '../aplicacao/compor-componentes' */
const { Router } = require('express');
const { senhaConfere } = require('../autenticacao/hash-de-senha');
const { corpoDaRequisicao } = require('../comum/campos-da-requisicao');
const { ErroHttp } = require('../comum/erro-http');

/** @param {Componentes} componentes @returns {TipoRouter} */
function criarRotasDeRede({ ambiente, auditoria, controleDeAcesso, gerenteDoIp, notificador, usuarios, vigiaDoIp }) {
  const rotas = Router();

  rotas.get('/api/admin/rede', controleDeAcesso.exigirPerfil('admin'), (requisicao, resposta) => {
    resposta.json({ alerta: vigiaDoIp.alerta, porta: ambiente.porta, protocolo: ambiente.tlsProprio ? 'https' : 'http' });
  });

  rotas.post('/api/admin/rede/ciente', controleDeAcesso.exigirPerfil('admin'), (requisicao, resposta) => {
    const resolvido = vigiaDoIp.confirmarNovoIp();
    if (resolvido) auditoria.registrarDaRequisicao(requisicao, 'ip_confirmado', resolvido.atual);
    notificador.redeAlterada();
    resposta.json({ ok: true });
  });

  rotas.get('/api/admin/rede/ip', controleDeAcesso.exigirPerfil('admin'), async (requisicao, resposta) => {
    resposta.json(await gerenteDoIp.situacao());
  });

  // mudar a rede derruba a TV e o totem se der errado: pede de novo a senha de quem está no painel
  rotas.post('/api/admin/rede/ip', controleDeAcesso.exigirPerfil('admin'), async (requisicao, resposta) => {
    const { acao, senha } = corpoDaRequisicao(requisicao);
    const administrador = usuarios.exigirPorId(requisicao.usuario.id);
    if (!senhaConfere(String(senha || '').slice(0, 200), administrador.senha_hash)) {
      auditoria.registrarDaRequisicao(requisicao, 'ip_senha_incorreta', String(acao).slice(0, 20));
      throw new ErroHttp(403, 'Senha incorreta. Para mudar a rede, confirme a sua senha de administrador.');
    }
    resposta.status(202).json(await gerenteDoIp.iniciar(String(acao), requisicao.usuario));
  });

  return rotas;
}

module.exports = { criarRotasDeRede };
