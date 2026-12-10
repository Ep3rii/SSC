/** @import { Router as TipoRouter } from 'express' */
/** @import { Componentes } from '../aplicacao/compor-componentes' */
const express = require('express');
const { ErroHttp } = require('../comum/erro-http');
const { svgDoQrCode, TAMANHO_MAXIMO_DO_TEXTO } = require('./qr-code');

/** A página do celular consulta a cada 20 s; isto já é muito mais que um paciente precisa. */
const CONSULTAS_POR_MINUTO = 120;

/** Públicas: a página /fila do celular e o QR em SVG (endereço das TVs no painel). @param {Componentes} componentes @returns {TipoRouter} */
function criarRotasDeAcompanhamento({ consultaDoAcompanhamento, relogio }) {
  const rotas = express.Router();
  /** @type {Map<string, { inicio: number, consultas: number }>} */
  const consultasPorIp = new Map();

  /** @param {string} ip @returns {void} */
  const limitarConsultas = (ip) => {
    const agora = relogio().getTime();
    const janela = consultasPorIp.get(ip);
    if (!janela || agora - janela.inicio > 60_000) {
      consultasPorIp.set(ip, { inicio: agora, consultas: 1 });
      return;
    }
    janela.consultas += 1;
    if (janela.consultas > CONSULTAS_POR_MINUTO) throw new ErroHttp(429, 'Muitas consultas seguidas: aguarde um minuto.');
  };

  rotas.get('/api/fila/:token', (requisicao, resposta) => {
    limitarConsultas(requisicao.ip ?? '');
    resposta.set('Cache-Control', 'no-store').json(consultaDoAcompanhamento.situacao(String(requisicao.params.token).slice(0, 40)));
  });

  rotas.get('/qr.svg', (requisicao, resposta) => {
    const texto = typeof requisicao.query.texto === 'string' ? requisicao.query.texto : '';
    if (!texto || texto.length > TAMANHO_MAXIMO_DO_TEXTO) throw new ErroHttp(400, `Texto do QR inválido: esperado de 1 a ${TAMANHO_MAXIMO_DO_TEXTO} caracteres.`);
    resposta.type('image/svg+xml').set('Cache-Control', 'public, max-age=3600').send(svgDoQrCode(texto));
  });

  return rotas;
}

module.exports = { criarRotasDeAcompanhamento };
