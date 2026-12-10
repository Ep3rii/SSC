/** @import { Request } from 'express' */
/** @import { RepositorioDeUsuarios } from '../usuarios/repositorio-de-usuarios' */
/** @import { TrilhaDeAuditoria } from '../auditoria/trilha-de-auditoria' */
const { ErroHttp } = require('../comum/erro-http');
const { senhaConfere } = require('./hash-de-senha');

/**
 * Ações que podem parar a clínica (mudar a rede, restaurar um backup) pedem de novo a senha de quem está
 * no painel: um computador esquecido aberto não basta. A tentativa errada fica na auditoria.
 * @param {Request} requisicao
 * @param {unknown} senha a digitada na confirmação
 * @param {{ usuarios: RepositorioDeUsuarios, auditoria: TrilhaDeAuditoria, acaoNegada: string, mensagem: string }} contexto
 * @returns {void}
 */
function exigirSenhaConfirmada(requisicao, senha, { usuarios, auditoria, acaoNegada, mensagem }) {
  const usuario = usuarios.exigirPorId(requisicao.usuario.id);
  if (senhaConfere(String(senha || '').slice(0, 200), usuario.senha_hash)) return;
  auditoria.registrarDaRequisicao(requisicao, acaoNegada);
  throw new ErroHttp(403, `Senha incorreta. ${mensagem}`);
}

module.exports = { exigirSenhaConfirmada };
