/** @import { Router as TipoRouter } from 'express' */
/** @import { Componentes } from '../aplicacao/compor-componentes' */
const { Router } = require('express');
const { exigirSenhaConfirmada } = require('../autenticacao/confirmar-senha');
const { corpoDaRequisicao } = require('../comum/campos-da-requisicao');

/** @param {Componentes} componentes @returns {TipoRouter} */
function criarRotasDeRede({ ambiente, auditoria, controleDeAcesso, gerenteDoIp, limiteDeTentativas, notificador, usuarios, vigiaDoIp }) {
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
    exigirSenhaConfirmada(requisicao, senha, {
      usuarios, auditoria, limiteDeTentativas, acaoNegada: 'ip_senha_incorreta', mensagem: 'Para mudar a rede, confirme a sua senha de administrador.',
    });
    resposta.status(202).json(await gerenteDoIp.iniciar(String(acao), requisicao.usuario));
  });

  return rotas;
}

module.exports = { criarRotasDeRede };
