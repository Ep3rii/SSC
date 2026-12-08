const crypto = require('node:crypto');

const BYTES_DO_HASH = 64;

/** @param {string} senha @returns {string} "salt:hash" em hexadecimal */
function gerarHashDeSenha(senha) {
  const salt = crypto.randomBytes(16).toString('hex');
  return `${salt}:${crypto.scryptSync(senha, salt, BYTES_DO_HASH).toString('hex')}`;
}

/** @param {string} senha @param {string} hashArmazenado @returns {boolean} */
function senhaConfere(senha, hashArmazenado) {
  const [salt, hash] = hashArmazenado.split(':');
  if (!salt || !hash) return false;
  const esperado = Buffer.from(hash, 'hex');
  const calculado = crypto.scryptSync(senha, salt, BYTES_DO_HASH);
  return esperado.length === calculado.length && crypto.timingSafeEqual(esperado, calculado);
}

module.exports = { gerarHashDeSenha, senhaConfere };
