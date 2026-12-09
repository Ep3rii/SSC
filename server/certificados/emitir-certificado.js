/** @import { EnderecosDoServidor, ParPem } from '../tipos' */
const crypto = require('node:crypto');
const forge = require('node-forge');

const DIA_MS = 24 * 60 * 60 * 1000;
const VALIDADE_DA_AUTORIDADE_DIAS = 10 * 365;
/** Limite aceito pelos navegadores. */
const VALIDADE_DO_SERVIDOR_DIAS = 397;
const ORGANIZACAO = { name: 'organizationName', value: 'SSC - Sistema de Senhas' };

/** O Node gera o par RSA bem mais rápido que o node-forge. @returns {{ privada: forge.pki.rsa.PrivateKey, pem: string }} */
function gerarChavePrivada() {
  const { privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048, privateKeyEncoding: { type: 'pkcs1', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' },
  });
  return { privada: forge.pki.privateKeyFromPem(privateKey), pem: privateKey };
}

/** @param {forge.pki.rsa.PrivateKey} chave @param {number} validadeEmDias @param {Date} agora @returns {forge.pki.Certificate} */
function criarCertificadoBase(chave, validadeEmDias, agora) {
  const certificado = forge.pki.createCertificate();
  certificado.publicKey = forge.pki.setRsaPublicKey(chave.n, chave.e);
  // o prefixo 01 mantém o número de série positivo
  certificado.serialNumber = `01${crypto.randomBytes(15).toString('hex')}`;
  // um dia antes, para aparelhos com o relógio atrasado
  certificado.validity.notBefore = new Date(agora.getTime() - DIA_MS);
  certificado.validity.notAfter = new Date(agora.getTime() + validadeEmDias * DIA_MS);
  return certificado;
}

/** @param {string} nomeDaClinica @param {Date} agora @returns {ParPem} */
function emitirAutoridadeDaClinica(nomeDaClinica, agora) {
  const { privada, pem } = gerarChavePrivada();
  const certificado = criarCertificadoBase(privada, VALIDADE_DA_AUTORIDADE_DIAS, agora);
  // o desinstalador do Windows procura por "SSC - Certificado da Cl" para remover a confiança
  const titular = [{ name: 'commonName', value: `SSC - Certificado da Clínica (${nomeDaClinica.slice(0, 40)})` }, ORGANIZACAO];
  certificado.setSubject(titular);
  certificado.setIssuer(titular);
  certificado.setExtensions([
    { name: 'basicConstraints', cA: true, pathLenConstraint: 0, critical: true },
    { name: 'keyUsage', keyCertSign: true, cRLSign: true, critical: true },
    { name: 'subjectKeyIdentifier' },
  ]);
  certificado.sign(privada, forge.md.sha256.create());
  return { certificado: forge.pki.certificateToPem(certificado), chave: pem };
}

/** @param {ParPem} autoridade @param {EnderecosDoServidor} enderecos @param {Date} agora @returns {ParPem} */
function emitirCertificadoDoServidor(autoridade, { ips, nomes }, agora) {
  const emissor = forge.pki.certificateFromPem(autoridade.certificado);
  const { privada, pem } = gerarChavePrivada();
  const certificado = criarCertificadoBase(privada, VALIDADE_DO_SERVIDOR_DIAS, agora);
  certificado.setSubject([{ name: 'commonName', value: nomes[1] || 'SSC' }, ORGANIZACAO]);
  certificado.setIssuer(emissor.subject.attributes);
  certificado.setExtensions([
    { name: 'basicConstraints', cA: false },
    { name: 'keyUsage', digitalSignature: true, keyEncipherment: true, critical: true },
    { name: 'extKeyUsage', serverAuth: true },
    { name: 'subjectAltName', altNames: [...nomes.map((value) => ({ type: 2, value })), ...ips.map((ip) => ({ type: 7, ip }))] },
    { name: 'subjectKeyIdentifier' },
    { name: 'authorityKeyIdentifier', keyIdentifier: emissor.generateSubjectKeyIdentifier().getBytes() },
  ]);
  certificado.sign(forge.pki.privateKeyFromPem(autoridade.chave), forge.md.sha256.create());
  return { certificado: forge.pki.certificateToPem(certificado), chave: pem };
}

module.exports = { emitirAutoridadeDaClinica, emitirCertificadoDoServidor };
