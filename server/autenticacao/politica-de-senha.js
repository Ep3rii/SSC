/** @import { Usuario } from '../tipos' */
const { ErroHttp } = require('../comum/erro-http');

const TAMANHO_MINIMO = 8;
const TAMANHO_MAXIMO = 128;
const TAMANHO_MINIMO_DO_NOME = 4;
const SENHAS_FRACAS = new Set([
  'admin123', '12345678', '123456789', '1234567890', 'senha123', 'senha1234', 'password', 'password1',
  'qwerty123', 'abc12345', '11111111', '00000000', 'clinica123', 'mudar123', 'ssc12345',
]);
/**
 * Palavras que, seguidas só de números e símbolos ("Clinica2025", "Recepcao2026!"), são as primeiras que alguém
 * tentaria numa clínica: ficam de fora mesmo tendo letras e números.
 */
const PALAVRAS_OBVIAS = new Set([
  'senha', 'admin', 'administrador', 'clinica', 'consultorio', 'recepcao', 'recepcionista', 'atendimento', 'ssc', 'mudar',
  'password', 'qwerty', 'abc', 'saude', 'medico', 'doutor', 'paciente', 'hospital', 'teste', 'acesso',
]);

/** @param {string} minuscula @returns {boolean} se é uma palavra óbvia seguida só de números e símbolos */
function palavraObviaComNumeros(minuscula) {
  const [, palavra, resto] = /^([a-zà-ÿ]+)([^a-zà-ÿ]+)$/.exec(minuscula) ?? [];
  return Boolean(resto) && PALAVRAS_OBVIAS.has(palavra.normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
}

/** @param {string} senha @param {string} minuscula @returns {boolean} */
const facilDeAdivinhar = (senha, minuscula) => SENHAS_FRACAS.has(minuscula) || /^(.)\1+$/.test(senha) || palavraObviaComNumeros(minuscula);

/** @param {string} senha @param {Pick<Usuario, 'usuario' | 'nome'>} dono @returns {string | null} */
function problemaNaSenha(senha, { usuario, nome }) {
  if (senha.length < TAMANHO_MINIMO) return `A senha deve ter ao menos ${TAMANHO_MINIMO} caracteres.`;
  if (senha.length > TAMANHO_MAXIMO) return `A senha deve ter no máximo ${TAMANHO_MAXIMO} caracteres.`;
  const minuscula = senha.toLowerCase();
  if (facilDeAdivinhar(senha, minuscula)) return 'Esta senha é muito fácil de adivinhar. Escolha outra.';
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
