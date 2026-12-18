/** @import { Request } from 'express' */
/** @import { RepositorioDeUsuarios } from '../usuarios/repositorio-de-usuarios' */
/** @import { TrilhaDeAuditoria } from '../auditoria/trilha-de-auditoria' */
/** @import { LimiteDeTentativas } from './limite-de-tentativas' */
const { ErroHttp } = require('../comum/erro-http');
const { comPlural } = require('../comum/plural');
const { senhaConfere } = require('./hash-de-senha');

/**
 * Ações que podem parar a clínica ou dar acesso a ela (mudar a rede, restaurar um backup, atualizar, criar usuário,
 * definir senha) pedem de novo a senha de quem está no painel: um computador esquecido aberto não basta. A tentativa
 * errada fica na auditoria e conta no limite de tentativas, como no login (quem pegou uma sessão não testa senhas à vontade).
 * @param {Request} requisicao
 * @param {unknown} senha a digitada na confirmação
 * @param {{ usuarios: RepositorioDeUsuarios, auditoria: TrilhaDeAuditoria, limiteDeTentativas: LimiteDeTentativas,
 *   acaoNegada: string, mensagem: string }} contexto
 * @returns {void}
 */
function exigirSenhaConfirmada(requisicao, senha, { usuarios, auditoria, limiteDeTentativas, acaoNegada, mensagem }) {
  const usuario = usuarios.exigirPorId(requisicao.usuario.id);
  const ip = requisicao.ip ?? '';
  const segundos = limiteDeTentativas.segundosBloqueado(ip, usuario.usuario);
  if (segundos > 0) throw new ErroHttp(429, `Muitas tentativas. Aguarde ${comPlural(Math.ceil(segundos / 60), 'minuto', 'minutos')}.`);
  if (senhaConfere(String(senha || '').slice(0, 200), usuario.senha_hash)) return;
  limiteDeTentativas.registrarFalha(ip, usuario.usuario);
  auditoria.registrarDaRequisicao(requisicao, acaoNegada);
  throw new ErroHttp(403, `${senha ? 'Senha incorreta. ' : ''}${mensagem}`);
}

module.exports = { exigirSenhaConfirmada };
