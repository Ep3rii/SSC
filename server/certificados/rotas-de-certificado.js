/** @import { Router as TipoRouter } from 'express' */
/** @import { Componentes } from '../aplicacao/compor-componentes' */
const { Router } = require('express');
const { ErroHttp } = require('../comum/erro-http');

/** Públicas: é o que cada aparelho baixa para confiar no HTTPS. @param {Componentes} componentes @returns {TipoRouter} */
function criarRotasDeCertificado({ ambiente, httpsDaClinica }) {
  const rotas = Router();

  rotas.get('/api/https', (requisicao, resposta) => {
    const autoridade = httpsDaClinica.autoridade();
    if (!autoridade) {
      resposta.json({ ativo: Boolean(ambiente.tlsProprio), automatico: false });
      return;
    }
    const { impressaoDigital, validade } = autoridade;
    resposta.json({ ativo: true, automatico: true, porta: httpsDaClinica.porta(), impressao_digital: impressaoDigital, validade });
  });

  rotas.get('/certificado/ssc-certificado-clinica.:formato', (requisicao, resposta, proximo) => {
    const { formato } = requisicao.params;
    if (formato !== 'crt' && formato !== 'pem') {
      proximo();
      return;
    }
    const autoridade = httpsDaClinica.autoridade();
    if (!autoridade) throw new ErroHttp(404, 'HTTPS automático não está ativo.');
    resposta.setHeader('Content-Type', formato === 'crt' ? 'application/x-x509-ca-cert' : 'application/x-pem-file');
    resposta.setHeader('Content-Disposition', `attachment; filename="ssc-certificado-clinica.${formato}"`);
    resposta.send(formato === 'crt' ? autoridade.der : autoridade.pem);
  });

  return rotas;
}

module.exports = { criarRotasDeCertificado };
