// A assinatura própria das versões do SSC. Cada versão publicada traz um manifesto (o SHA-256 de cada pacote, no
// formato do sha256sum) assinado com a chave Ed25519 do titular, guardada fora do GitHub (scripts/empacotamento/
// manifesto-assinado.mjs). O "Atualizar agora" só instala o que confere com esta chave pública: quem tomasse a conta
// do GitHub não conseguiria mandar um instalador às clínicas.
const crypto = require('node:crypto');

/** A metade pública da chave das versões; a privada fica com o titular (~/.ssc/versoes, com cópia de segurança). */
const CHAVE_PUBLICA_DAS_VERSOES = `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAjMqLSKNp2NcsmYei1hDoSd8UrTmShhrZpXSJqsXF4oQ=
-----END PUBLIC KEY-----
`;

/** @param {string} versao ex.: 2.40.0 @returns {{ manifesto: string, assinatura: string }} os nomes dos dois anexos da versão */
const nomesDoManifesto = (versao) => ({ manifesto: `SSC-${versao}-SHA256SUMS.txt`, assinatura: `SSC-${versao}-SHA256SUMS.txt.sig` });

/**
 * Os Termos de Licença de Uso da versão, publicados à parte e listados no manifesto (desde a 2.53): o "Atualizar agora"
 * os mostra para aceite antes de baixar o instalador.
 * @param {string} versao ex.: 2.53.0 @returns {string}
 */
const nomeDosTermos = (versao) => `SSC-${versao}-TERMOS-DE-LICENCA.md`;

/**
 * @param {Buffer} manifesto o arquivo como foi baixado @param {string} assinatura em base64 @param {string} chavePublica PEM (SPKI)
 * @returns {boolean} se a assinatura é desta chave e o manifesto não mudou
 */
function assinaturaConfere(manifesto, assinatura, chavePublica) {
  const bytes = Buffer.from(assinatura.trim(), 'base64');
  // Ed25519: a assinatura tem sempre 64 bytes; base64 inválido vira menos que isso
  if (bytes.length !== 64) return false;
  try {
    return crypto.verify(null, manifesto, crypto.createPublicKey(chavePublica), bytes);
  } catch {
    return false;
  }
}

/** @param {string} texto o manifesto @param {string} nome do arquivo @returns {string | null} o SHA-256 em hexadecimal */
function sha256NoManifesto(texto, nome) {
  for (const linha of texto.split(/\r?\n/)) {
    const [, sha256, arquivo] = /^([0-9a-f]{64}) [ *](.+)$/.exec(linha.trim()) ?? [];
    if (arquivo === nome) return sha256;
  }
  return null;
}

module.exports = { CHAVE_PUBLICA_DAS_VERSOES, assinaturaConfere, nomeDosTermos, nomesDoManifesto, sha256NoManifesto };
