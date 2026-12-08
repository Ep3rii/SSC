/** @import { CorpoDaRequisicao, Perfil, Usuario, UsuarioDaSessao } from '../tipos' */
const { exigirPreenchido, situacaoAtivo, textoOuNulo } = require('../comum/campos-da-requisicao');
const { ErroHttp } = require('../comum/erro-http');
const { exigirSenhaForte } = require('../autenticacao/politica-de-senha');

/** @type {Perfil[]} */
const PERFIS = ['admin', 'gerente', 'atendente'];
const FORMATO_DO_LOGIN = /^[\p{L}\p{N}._-]{3,40}$/u;

/** @param {unknown} valor @param {Perfil} padrao @returns {Perfil} */
function perfilOuPadrao(valor, padrao) {
  return PERFIS.find((perfil) => perfil === valor) ?? padrao;
}

/** Gerente só gerencia atendentes. @param {UsuarioDaSessao} autor @param {Perfil} perfilDoAlvo @returns {boolean} */
function podeGerenciar({ perfil }, perfilDoAlvo) {
  return perfil === 'admin' || (perfil === 'gerente' && perfilDoAlvo === 'atendente');
}

/** @param {CorpoDaRequisicao} corpo @param {UsuarioDaSessao} autor @returns {{ nome: string, usuario: string, senha: string, perfil: Perfil }} */
function validarNovoUsuario(corpo, autor) {
  const perfil = perfilOuPadrao(corpo.perfil, 'atendente');
  if (!podeGerenciar(autor, perfil)) throw new ErroHttp(403, `Você só pode cadastrar atendentes (pedido: ${perfil}).`);
  const nome = exigirPreenchido(textoOuNulo(corpo.nome, 80), 'o nome');
  const usuario = exigirPreenchido(textoOuNulo(corpo.usuario, 40), 'o usuário');
  if (!FORMATO_DO_LOGIN.test(usuario)) {
    throw new ErroHttp(400, `Usuário "${usuario}" inválido: use de 3 a 40 letras, números, ponto, hífen ou sublinhado, sem espaços.`);
  }
  return { nome, usuario, perfil, senha: exigirSenhaForte(corpo.senha, { usuario, nome }) };
}

/**
 * @param {CorpoDaRequisicao} corpo
 * @param {UsuarioDaSessao} autor
 * @param {Usuario} alvo
 * @returns {{ nome: string, perfil: Perfil, ativo: number, senha: string | null }}
 */
function validarAlteracaoDeUsuario(corpo, autor, alvo) {
  const perfil = perfilOuPadrao(corpo.perfil, alvo.perfil);
  const permitido = podeGerenciar(autor, alvo.perfil) && podeGerenciar(autor, perfil);
  if (!permitido) throw new ErroHttp(403, `Sem permissão para alterar o usuário ${alvo.usuario}.`);
  const ativo = situacaoAtivo(corpo.ativo);
  const perdeOProprioAcesso = alvo.id === autor.id && (!ativo || perfil !== alvo.perfil);
  if (perdeOProprioAcesso) throw new ErroHttp(400, 'Você não pode desativar ou alterar o perfil do próprio usuário.');
  const nome = exigirPreenchido(textoOuNulo(corpo.nome, 80), 'o nome');
  const senha = corpo.senha ? exigirSenhaForte(corpo.senha, { usuario: alvo.usuario, nome }) : null;
  return { nome, perfil, ativo, senha };
}

module.exports = { validarNovoUsuario, validarAlteracaoDeUsuario };
