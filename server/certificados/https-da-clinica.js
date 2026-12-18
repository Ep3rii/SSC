/** @import { Server as ServidorHttps } from 'node:https' */
/** @import { TrilhaDeAuditoria } from '../auditoria/trilha-de-auditoria' */
/** @import { RepositorioDeConfiguracoes } from '../configuracoes/repositorio-de-configuracoes' */
/** @import { EnderecosDoServidor, Logger, ParPem, ParTls, Relogio } from '../tipos' */
/** @import { CofreDeCertificados } from './cofre-de-certificados' */
const crypto = require('node:crypto');
const { emitirAutoridadeDaClinica, emitirCertificadoDoServidor } = require('./emitir-certificado');

const RENOVAR_FALTANDO_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * HTTPS automático: uma autoridade certificadora própria da clínica assina o certificado do servidor.
 * Cada aparelho confia nela uma única vez (/certificado); trocas de IP e renovações não exigem nada dos aparelhos.
 */
class HttpsDaClinica {
  /**
   * @param {{ ativo: boolean, portaHttps: number, cofre: () => CofreDeCertificados, configuracoes: RepositorioDeConfiguracoes,
   *   enderecos: () => EnderecosDoServidor, auditoria: TrilhaDeAuditoria, relogio: Relogio, logger: Logger }} dependencias
   */
  constructor(dependencias) {
    this.dependencias = dependencias;
    /** @type {{ autoridade: ParPem, servidor: ParPem } | null} */
    this.certificados = null;
    /** @type {ServidorHttps | null} */
    this.servidorHttps = null;
  }

  /** Sem certificado o SSC continua no ar por HTTP. @returns {void} */
  atualizar() {
    if (!this.dependencias.ativo) return;
    try {
      this.garantirCertificados();
    } catch (erro) {
      this.dependencias.logger.erro('https_certificado_falhou', erro);
    }
  }

  /**
   * Um backup restaurado trouxe a autoridade da clínica: lê de novo e emite o certificado do servidor por ela (os
   * aparelhos que confiavam nela continuam confiando).
   * @returns {void}
   */
  recarregar() {
    this.certificados = null;
    this.atualizar();
  }

  /** @returns {void} */
  garantirCertificados() {
    const { cofre: abrirCofre, configuracoes, enderecos, relogio } = this.dependencias;
    const cofre = abrirCofre();
    const autoridade = cofre.ler('ac') ?? cofre.guardar('ac', emitirAutoridadeDaClinica(configuracoes.ler().nome_clinica, relogio()));
    const atual = cofre.ler('servidor');
    if (atual && this.aindaServe(atual, enderecos())) {
      this.certificados = { autoridade, servidor: atual };
      return;
    }
    this.certificados = { autoridade, servidor: cofre.guardar('servidor', emitirCertificadoDoServidor(autoridade, enderecos(), relogio())) };
    this.publicarNovoCertificado(enderecos());
  }

  /** @param {EnderecosDoServidor} enderecos @returns {void} */
  publicarNovoCertificado({ ips, nomes }) {
    const { auditoria, logger } = this.dependencias;
    this.servidorHttps?.setSecureContext(this.parTls());
    auditoria.registrar({ acao: 'certificado_emitido', detalhe: 'certificado HTTPS do servidor emitido' });
    logger.info('https_certificado_emitido', { ips, nomes });
  }

  /** @param {ParPem} par @param {EnderecosDoServidor} enderecos @returns {boolean} */
  aindaServe({ certificado }, { ips, nomes }) {
    const { subjectAltName: cobertos = '', validTo } = new crypto.X509Certificate(certificado);
    const pertoDeVencer = new Date(validTo).getTime() - this.dependencias.relogio().getTime() < RENOVAR_FALTANDO_MS;
    const enderecosExigidos = [...ips.map((ip) => `IP Address:${ip}`), ...nomes.map((nome) => `DNS:${nome}`)];
    return !pertoDeVencer && enderecosExigidos.every((endereco) => cobertos.split(', ').includes(endereco));
  }

  /** Trocar o certificado não derruba as conexões abertas. @param {ServidorHttps} servidorHttps @returns {void} */
  vincular(servidorHttps) {
    this.servidorHttps = servidorHttps;
  }

  /** @returns {ParTls} */
  parTls() {
    const { autoridade, servidor } = this.exigirCertificados();
    return { key: servidor.chave, cert: servidor.certificado + autoridade.certificado };
  }

  /** @returns {number | null} null quando o HTTPS automático está desligado */
  porta() {
    return this.certificados && this.dependencias.portaHttps;
  }

  /** @returns {{ pem: string, der: Buffer, impressaoDigital: string, validade: string } | null} */
  autoridade() {
    if (!this.certificados) return null;
    const { certificado } = this.certificados.autoridade;
    const { raw, fingerprint256, validTo } = new crypto.X509Certificate(certificado);
    return { pem: certificado, der: raw, impressaoDigital: fingerprint256, validade: validTo };
  }

  /** Para o diagnóstico: até quando vale e para quais endereços. @returns {{ validade: string, enderecos: string[] } | null} */
  certificadoDoServidor() {
    if (!this.certificados) return null;
    const { subjectAltName = '', validTo } = new crypto.X509Certificate(this.certificados.servidor.certificado);
    return { validade: validTo, enderecos: subjectAltName.split(', ').filter(Boolean) };
  }

  /** @returns {{ autoridade: ParPem, servidor: ParPem }} */
  exigirCertificados() {
    if (!this.certificados) throw new Error('HTTPS da clínica sem certificado: chame atualizar() antes e confira porta().');
    return this.certificados;
  }
}

module.exports = { HttpsDaClinica };
