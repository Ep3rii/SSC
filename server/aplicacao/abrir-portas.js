/** @import { Express } from 'express' */
/** @import { Server as ServidorHttp } from 'node:http' */
/** @import { Server as ServidorDeTempoReal } from 'socket.io' */
/** @import { Ambiente } from '../tipos' */
/** @import { Componentes } from './compor-componentes' */
const http = require('node:http');
const https = require('node:https');
const { listarIpsDaMaquina } = require('../rede/enderecos-do-servidor');

/** @param {Express} aplicacaoWeb @param {Ambiente} ambiente @returns {ServidorHttp} */
function criarServidorPrincipal(aplicacaoWeb, { tlsProprio }) {
  return tlsProprio ? https.createServer(tlsProprio, aplicacaoWeb) : http.createServer(aplicacaoWeb);
}

/** @param {Express} aplicacaoWeb @param {ServidorDeTempoReal} tempoReal @param {Componentes} componentes @returns {void} */
function abrirPortaHttpsDaClinica(aplicacaoWeb, tempoReal, { ambiente, httpsDaClinica, logger }) {
  httpsDaClinica.atualizar();
  const porta = httpsDaClinica.porta();
  if (!porta) return;
  const servidorHttps = https.createServer(httpsDaClinica.parTls(), aplicacaoWeb);
  httpsDaClinica.vincular(servidorHttps);
  tempoReal.attach(servidorHttps);
  servidorHttps.listen(porta, ambiente.host, () => logger.info('https_no_ar', { porta, paginaDoCertificado: '/certificado' }));
}

/** Uma porta por tela (ex.: PORTA_TV=8082 faz http://ip:8082 abrir a TV). @param {Componentes} componentes @returns {void} */
function abrirPortasDedicadas({ ambiente, logger }) {
  const protocolo = ambiente.tlsProprio ? 'https' : 'http';
  for (const { tela, porta } of ambiente.portasDedicadas) {
    http.createServer((requisicao, resposta) => {
      const host = (requisicao.headers.host ?? 'localhost').replace(/:\d+$/, '');
      const { search } = new URL(requisicao.url ?? '/', 'http://localhost');
      resposta.writeHead(302, { Location: `${protocolo}://${host}:${ambiente.porta}/${tela}${search}` }).end();
    }).listen(porta, ambiente.host, () => logger.info('porta_dedicada_no_ar', { tela, porta }));
  }
}

/**
 * @param {{ aplicacaoWeb: Express, servidorPrincipal: ServidorHttp, tempoReal: ServidorDeTempoReal }} servidores
 * @param {Componentes} componentes
 * @returns {void}
 */
function abrirPortas({ aplicacaoWeb, servidorPrincipal, tempoReal }, componentes) {
  const { ambiente, logger } = componentes;
  servidorPrincipal.listen(ambiente.porta, ambiente.host, () => {
    const protocolo = ambiente.tlsProprio ? 'https' : 'http';
    const enderecos = listarIpsDaMaquina().map(({ ip }) => `${protocolo}://${ip}:${ambiente.porta}/painel`);
    logger.info('servidor_no_ar', { versao: ambiente.versao, porta: ambiente.porta, enderecos });
  });
  abrirPortaHttpsDaClinica(aplicacaoWeb, tempoReal, componentes);
  abrirPortasDedicadas(componentes);
}

module.exports = { abrirPortas, criarServidorPrincipal };
