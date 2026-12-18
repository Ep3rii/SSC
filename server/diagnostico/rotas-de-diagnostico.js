/** @import { Router as TipoRouter } from 'express' */
/** @import { Componentes } from '../aplicacao/compor-componentes' */
const { Router } = require('express');

/** O arquivo que o administrador manda ao suporte. @param {Componentes} componentes @returns {TipoRouter} */
function criarRotasDeDiagnostico({ auditoria, controleDeAcesso, diagnosticoDoSistema, relogio }) {
  const rotas = Router();
  rotas.get('/api/admin/diagnostico', controleDeAcesso.exigirPerfil('admin'), async (requisicao, resposta) => {
    const diagnostico = await diagnosticoDoSistema.gerar();
    const quando = relogio().toISOString().slice(0, 16).replace(/[-:T]/g, '');
    auditoria.registrarDaRequisicao(requisicao, 'diagnostico_baixado', 'diagnóstico do sistema para o suporte');
    resposta.setHeader('Content-Disposition', `attachment; filename="ssc-diagnostico-${quando}.json"`);
    resposta.type('application/json').send(JSON.stringify(diagnostico, null, 2));
  });
  return rotas;
}

module.exports = { criarRotasDeDiagnostico };
