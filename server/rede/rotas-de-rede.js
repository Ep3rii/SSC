/** @import { Router as TipoRouter } from 'express' */
/** @import { Componentes } from '../aplicacao/compor-componentes' */
const { Router } = require('express');

/** @param {Componentes} componentes @returns {TipoRouter} */
function criarRotasDeRede({ ambiente, auditoria, controleDeAcesso, notificador, vigiaDoIp }) {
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

  return rotas;
}

module.exports = { criarRotasDeRede };
