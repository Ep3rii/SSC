// HTTPS automático da clínica (SSC_HTTPS=auto).
// Gera, na pasta de dados, uma autoridade certificadora (AC) própria da clínica e um certificado do
// servidor assinado por ela, com os IPs e o nome deste computador. Cada aparelho (PC, TV, totem,
// celular) confia na AC uma única vez — baixando-a em /certificado — e passa a acessar o SSC por
// HTTPS, o que permite instalar o PWA. Se o IP mudar ou o certificado estiver perto de vencer,
// um novo certificado do servidor é emitido pela mesma AC (os aparelhos não precisam fazer nada).
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const forge = require('node-forge');

const DIAS = 24 * 60 * 60 * 1000;
const VALIDADE_AC_ANOS = 10;
const VALIDADE_SERVIDOR_DIAS = 397; // limite aceito pelos navegadores
const RENOVAR_COM_DIAS = 30;

function novoParDeChaves() {
  const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs1', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
  const privada = forge.pki.privateKeyFromPem(privateKey);
  return { privada, publica: forge.pki.setRsaPublicKey(privada.n, privada.e), pem: privateKey };
}

const serial = () => `01${crypto.randomBytes(15).toString('hex')}`; // positivo e único

function enderecosLocais() {
  const ips = new Set(['127.0.0.1']);
  let interfaces = {};
  try { interfaces = os.networkInterfaces(); } catch { /* ambiente restrito: só localhost */ }
  for (const lista of Object.values(interfaces)) {
    for (const i of lista || []) if (i.family === 'IPv4' && !i.internal) ips.add(i.address);
  }
  const nome = os.hostname().toLowerCase();
  return { ips: [...ips], nomes: [...new Set(['localhost', nome, `${nome}.local`])] };
}

function criarAC(nomeClinica) {
  const { privada, publica, pem } = novoParDeChaves();
  const cert = forge.pki.createCertificate();
  cert.publicKey = publica;
  cert.serialNumber = serial();
  cert.validity.notBefore = new Date(Date.now() - DIAS);
  cert.validity.notAfter = new Date(Date.now() + VALIDADE_AC_ANOS * 365 * DIAS);
  const assunto = [
    { name: 'commonName', value: `SSC - Certificado da Clínica (${String(nomeClinica || 'SSC').slice(0, 40)})` },
    { name: 'organizationName', value: 'SSC - Sistema de Senhas' },
  ];
  cert.setSubject(assunto);
  cert.setIssuer(assunto);
  cert.setExtensions([
    { name: 'basicConstraints', cA: true, pathLenConstraint: 0, critical: true },
    { name: 'keyUsage', keyCertSign: true, cRLSign: true, critical: true },
    { name: 'subjectKeyIdentifier' },
  ]);
  cert.sign(privada, forge.md.sha256.create());
  return { certPem: forge.pki.certificateToPem(cert), chavePem: pem };
}

function criarCertificadoServidor(ac, { ips, nomes }) {
  const caCert = forge.pki.certificateFromPem(ac.certPem);
  const caChave = forge.pki.privateKeyFromPem(ac.chavePem);
  const { privada, publica, pem } = novoParDeChaves();
  const cert = forge.pki.createCertificate();
  cert.publicKey = publica;
  cert.serialNumber = serial();
  cert.validity.notBefore = new Date(Date.now() - DIAS);
  cert.validity.notAfter = new Date(Date.now() + VALIDADE_SERVIDOR_DIAS * DIAS);
  cert.setSubject([{ name: 'commonName', value: nomes[1] || 'SSC' }, { name: 'organizationName', value: 'SSC - Sistema de Senhas' }]);
  cert.setIssuer(caCert.subject.attributes);
  cert.setExtensions([
    { name: 'basicConstraints', cA: false },
    { name: 'keyUsage', digitalSignature: true, keyEncipherment: true, critical: true },
    { name: 'extKeyUsage', serverAuth: true },
    { name: 'subjectAltName', altNames: [...nomes.map((value) => ({ type: 2, value })), ...ips.map((ip) => ({ type: 7, ip }))] },
    { name: 'subjectKeyIdentifier' },
    { name: 'authorityKeyIdentifier', keyIdentifier: caCert.generateSubjectKeyIdentifier().getBytes() },
  ]);
  cert.sign(caChave, forge.md.sha256.create());
  return { certPem: forge.pki.certificateToPem(cert), chavePem: pem };
}

/** O certificado do servidor ainda serve? (cobre os IPs e nomes atuais e não está perto de vencer) */
function servidorValido(certPem, { ips, nomes }) {
  try {
    const x = new crypto.X509Certificate(certPem);
    if (new Date(x.validTo).getTime() - Date.now() < RENOVAR_COM_DIAS * DIAS) return false;
    const san = x.subjectAltName || '';
    return ips.every((ip) => san.includes(`IP Address:${ip}`)) && nomes.every((n) => san.includes(`DNS:${n}`));
  } catch { return false; }
}

/**
 * Garante a AC e o certificado do servidor em <pasta>. Devolve as opções para https.createServer
 * e os dados mostrados na página do certificado.
 */
function garantirCertificados(pasta, nomeClinica) {
  fs.mkdirSync(pasta, { recursive: true, mode: 0o700 });
  const arq = (n) => path.join(pasta, n);
  const gravar = (n, conteudo, privado) => fs.writeFileSync(arq(n), conteudo, { mode: privado ? 0o600 : 0o644 });
  let ac;
  if (fs.existsSync(arq('ac.crt')) && fs.existsSync(arq('ac.key'))) {
    ac = { certPem: fs.readFileSync(arq('ac.crt'), 'utf8'), chavePem: fs.readFileSync(arq('ac.key'), 'utf8') };
  } else {
    ac = criarAC(nomeClinica);
    gravar('ac.key', ac.chavePem, true);
    gravar('ac.crt', ac.certPem);
    console.log('[SSC] HTTPS: certificado da clínica (autoridade certificadora) criado');
  }
  const locais = enderecosLocais();
  let servidor = fs.existsSync(arq('servidor.crt')) && fs.existsSync(arq('servidor.key'))
    ? { certPem: fs.readFileSync(arq('servidor.crt'), 'utf8'), chavePem: fs.readFileSync(arq('servidor.key'), 'utf8') }
    : null;
  let renovado = false;
  if (!servidor || !servidorValido(servidor.certPem, locais)) {
    servidor = criarCertificadoServidor(ac, locais);
    gravar('servidor.key', servidor.chavePem, true);
    gravar('servidor.crt', servidor.certPem);
    renovado = true;
    console.log(`[SSC] HTTPS: certificado do servidor emitido para ${[...locais.nomes, ...locais.ips].join(', ')}`);
  }
  const x = new crypto.X509Certificate(ac.certPem);
  return {
    tls: { key: servidor.chavePem, cert: `${servidor.certPem}${ac.certPem}` },
    acPem: ac.certPem,
    acDer: x.raw,
    impressaoDigital: x.fingerprint256,
    validadeAc: x.validTo,
    renovado,
  };
}

module.exports = { garantirCertificados, enderecosLocais };
