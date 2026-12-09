/** @import { UsuarioDoPainel } from '../tipos-do-painel' */
import { chamarApi, tokenDaSessao } from '../../shared/cliente-da-api.js';
import { ErroApi } from '../../shared/erro-api.js';
import { elemento } from '../nucleo/elementos-da-pagina.js';

/**
 * Desbloquear é um novo login do mesmo usuário; a auditoria registra "desbloqueou a tela".
 * @param {HTMLFormElement} formulario
 * @param {(usuario: UsuarioDoPainel) => void} aoLiberar
 * @returns {Promise<void>}
 */
export async function desbloquearComSenha(formulario, aoLiberar) {
  const botao = /** @type {HTMLButtonElement} */ (elemento('button[type=submit]', formulario));
  const campoDaSenha = /** @type {HTMLInputElement} */ (formulario.elements.namedItem('senha'));
  const usuario = /** @type {HTMLInputElement} */ (formulario.elements.namedItem('usuario')).value;
  botao.disabled = true;
  elemento('#bloqueio-erro').textContent = '';
  try {
    /** @type {{ token: string, usuario: UsuarioDoPainel }} */
    const resposta = await chamarApi('/auth/login', { metodo: 'POST', corpo: { usuario, senha: campoDaSenha.value, desbloqueio: true } });
    tokenDaSessao.guardar(resposta.token);
    campoDaSenha.value = '';
    aoLiberar(resposta.usuario);
  } catch (erro) {
    const senhaErrada = erro instanceof ErroApi && erro.status === 401;
    elemento('#bloqueio-erro').textContent = senhaErrada ? 'Senha incorreta.' : (erro instanceof Error && erro.message) || 'Não foi possível desbloquear.';
    campoDaSenha.select();
  } finally {
    botao.disabled = false;
  }
}
