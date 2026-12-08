/** @import { Usuario } from '../tipos' */
const { ErroHttp } = require('../comum/erro-http');

const TAMANHO_MINIMO = 8;
const TAMANHO_MAXIMO = 128;
const TAMANHO_MINIMO_DO_NOME = 4;
const SENHAS_FRACAS = new Set([
  'admin123', '12345678', '123456789', '1234567890', 'senha123', 'senha1234', 'password', 'password1',
  'qwerty123', 'abc12345', '11111111', '00000000', 'clinica123', 'mudar123', 'ssc12345',
]);

/** @param {string} senha @param {Pick<Usuario, 'usuario' | 'nome'>} dono @returns {string | null} */
function problemaNaSenha(senha, { usuario, nome }) {
  if (senha.length < TAMANHO_MINIMO) return `A senha deve ter ao menos ${TAMANHO_MINIMO} caracteres.`;
  if (senha.length > TAMANHO_MAXIMO) return `A senha deve ter no máximo ${TAMANHO_MAXIMO} caracteres.`;
  const minuscula = senha.toLowerCase();
  if (SENHAS_FRACAS.has(minuscula) || /^(.)\1+$/.test(senha)) return 'Esta senha é muito fácil de adivinhar. Escolha outra.';
  if (minuscula.includes(usuario.toLowerCase())) return 'A senha não pode conter o nome de usuário.';
  // nomes curtos ("Ana") aparecem por acaso dentro de outras palavras
  const primeiroNome = nome.trim().split(/\s+/)[0].toLowerCase();
  if (primeiroNome.length >= TAMANHO_MINIMO_DO_NOME && minuscula.includes(primeiroNome)) return 'A senha não pode conter o seu nome.';
  return /[a-z]/i.test(senha) && /\d/.test(senha) ? null : 'A senha deve ter letras e números.';
}

/**
 * A mensagem nunca inclui a senha recebida.
 * @param {unknown} senha
 * @param {Pick<Usuario, 'usuario' | 'nome'>} dono
 * @returns {string}
 */
function exigirSenhaForte(senha, dono) {
  const texto = String(senha || '');
  const problema = problemaNaSenha(texto, dono);
  if (problema) throw new ErroHttp(400, problema);
  return texto;
}

module.exports = { exigirSenhaForte, problemaNaSenha };
