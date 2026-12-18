/** @import { Express } from 'express' */
/** @import { Server as ServidorHttp } from 'node:http' */
/** @import { Server as ServidorDeTempoReal } from 'socket.io' */
/** @import { Server as ServidorNet } from 'node:net' */
/** @import { Ambiente, Logger } from '../tipos' */
/** @import { Componentes } from './compor-componentes' */
const http = require('node:http');
const https = require('node:https');
const { listarIpsDaMaquina } = require('../rede/enderecos-do-servidor');

/**
 * Porta que outro programa já ocupa (EADDRINUSE) ou que o sistema recusa: sem ouvinte, o erro derrubaria o SSC inteiro.
 * A porta principal é essencial (sem ela ninguém é atendido: sai, e o serviço do sistema tenta de novo); as outras
 * (HTTPS e portas por tela) só ficam fora do ar, com o motivo no log.
 * @param {ServidorNet} servidor @param {{ logger: Logger, evento: string, porta: number, essencial: boolean }} opcoes
 * @returns {void}
 */
function avisarSeAPortaFalhar(servidor, { logger, evento, porta, essencial }) {
  servidor.on('error', (erro) => {
    logger.erro(evento, erro, { porta, codigo: /** @type {NodeJS.ErrnoException} */ (erro).code ?? null });
    if (essencial) process.exit(1);
  });
}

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
  avisarSeAPortaFalhar(servidorHttps, { logger, evento: 'porta_https_ocupada', porta, essencial: false });
  servidorHttps.listen(porta, ambiente.host, () => logger.info('https_no_ar', { porta, paginaDoCertificado: '/certificado' }));
}

/** Uma porta por tela (ex.: PORTA_TV=8082 faz http://ip:8082 abrir a TV). @param {Componentes} componentes @returns {void} */
function abrirPortasDedicadas({ ambiente, logger }) {
  const protocolo = ambiente.tlsProprio ? 'https' : 'http';
  for (const { tela, porta } of ambiente.portasDedicadas) {
    const servidor = http.createServer((requisicao, resposta) => {
      const host = (requisicao.headers.host ?? 'localhost').replace(/:\d+$/, '');
      const { search } = new URL(requisicao.url ?? '/', 'http://localhost');
      resposta.writeHead(302, { Location: `${protocolo}://${host}:${ambiente.porta}/${tela}${search}` }).end();
    });
    avisarSeAPortaFalhar(servidor, { logger, evento: 'porta_dedicada_ocupada', porta, essencial: false });
    servidor.listen(porta, ambiente.host, () => logger.info('porta_dedicada_no_ar', { tela, porta }));
  }
}

/**
 * @param {{ aplicacaoWeb: Express, servidorPrincipal: ServidorHttp, tempoReal: ServidorDeTempoReal }} servidores
 * @param {Componentes} componentes
 * @returns {void}
 */
function abrirPortas({ aplicacaoWeb, servidorPrincipal, tempoReal }, componentes) {
  const { ambiente, logger } = componentes;
  avisarSeAPortaFalhar(servidorPrincipal, { logger, evento: 'porta_principal_ocupada', porta: ambiente.porta, essencial: true });
  servidorPrincipal.listen(ambiente.porta, ambiente.host, () => {
    const protocolo = ambiente.tlsProprio ? 'https' : 'http';
    const enderecos = listarIpsDaMaquina().map(({ ip }) => `${protocolo}://${ip}:${ambiente.porta}/painel`);
    logger.info('servidor_no_ar', { versao: ambiente.versao, porta: ambiente.porta, enderecos });
  });
  abrirPortaHttpsDaClinica(aplicacaoWeb, tempoReal, componentes);
  abrirPortasDedicadas(componentes);
}

module.exports = { abrirPortas, criarServidorPrincipal };
