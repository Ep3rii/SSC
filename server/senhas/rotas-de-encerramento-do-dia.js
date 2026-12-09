/** @import { Router as TipoRouter } from 'express' */
/** @import { Componentes } from '../aplicacao/compor-componentes' */
const { Router } = require('express');
const { comPlural } = require('../comum/plural');

/** @param {Componentes} componentes @returns {TipoRouter} */
function criarRotasDeEncerramentoDoDia({ auditoria, controleDeAcesso, notificador, senhas }) {
  const rotas = Router();

  rotas.get('/api/admin/pendentes', controleDeAcesso.exigirPerfil('gerente'), (requisicao, resposta) => {
    resposta.json({ total: senhas.contarPendentes() });
  });

  rotas.post('/api/admin/encerrar-dia', controleDeAcesso.exigirPerfil('gerente'), (requisicao, resposta) => {
    const encerradas = senhas.cancelarPendentes();
    auditoria.registrarDaRequisicao(requisicao, 'senhas_encerradas', comPlural(encerradas, 'senha pendente', 'senhas pendentes'));
    notificador.filaAtualizada();
    resposta.json({ encerradas });
  });

  return rotas;
}

module.exports = { criarRotasDeEncerramentoDoDia };
