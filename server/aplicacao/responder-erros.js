/** @import { ErrorRequestHandler, Request, Response } from 'express' */
/** @import { Logger } from '../tipos' */
const { ErroHttp } = require('../comum/erro-http');

/** @param {Request} requisicao @param {Response} resposta @returns {void} */
function responderRotaInexistente(requisicao, resposta) {
  resposta.status(404).json({ erro: `Rota não encontrada: ${requisicao.method} ${requisicao.baseUrl}${requisicao.path}` });
}

/** Detalhes de erros internos vão só para o log. @param {Logger} logger @returns {ErrorRequestHandler} */
function responderErros(logger) {
  // o Express só reconhece o tratador de erros pelos quatro parâmetros
  return (erro, requisicao, resposta, _proximo) => {
    if (erro instanceof ErroHttp) {
      resposta.status(erro.status).json({ erro: erro.message, codigo: erro.codigo });
      return;
    }
    const status = Number(erro?.status) || 500;
    if (status >= 500) logger.erro('requisicao_falhou', erro, { metodo: requisicao.method, caminho: requisicao.path });
    resposta.status(status).json({ erro: status >= 500 ? 'Erro interno do servidor.' : `Requisição inválida: ${erro.message}` });
  };
}

module.exports = { responderErros, responderRotaInexistente };
