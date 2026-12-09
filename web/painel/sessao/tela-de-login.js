/** @import { ConfiguracaoPublica, UsuarioDoPainel } from '../tipos-do-painel' */
import { aplicarMarcaDaClinica } from '../../shared/marca-da-clinica.js';
import { chamarApi, tokenDaSessao } from '../../shared/cliente-da-api.js';
import { elemento } from '../nucleo/elementos-da-pagina.js';
import { estadoDoPainel } from '../nucleo/estado-do-painel.js';
import { executarComTratamento } from '../nucleo/tratamento-de-erros.js';
import { entrarNoPainel } from './entrada-no-painel.js';

/** @returns {HTMLFormElement} */
const formularioDeLogin = () => /** @type {HTMLFormElement} */ (elemento('#form-login'));

/** Primeira instalação: explica como entrar; a senha inicial em si nunca passa pela rede. @returns {void} */
function mostrarPrimeiroAcesso() {
  elemento('#primeiro-acesso').classList.remove('oculto');
  /** @type {HTMLInputElement} */ (elemento('[name=usuario]', formularioDeLogin())).value = 'admin';
  /** @type {HTMLInputElement} */ (elemento('[name=senha]', formularioDeLogin())).focus();
}

/** Sessão ainda aberta nesta janela do navegador entra direto. @returns {Promise<boolean>} */
async function retomarSessao() {
  if (!tokenDaSessao.ler()) return false;
  try {
    estadoDoPainel.usuario = await chamarApi('/auth/me');
    entrarNoPainel();
    return true;
  } catch {
    tokenDaSessao.apagar();
    return false;
  }
}

/** @param {SubmitEvent} evento @returns {void} */
function entrarComUsuarioESenha(evento) {
  evento.preventDefault();
  executarComTratamento(async () => {
    const formulario = formularioDeLogin();
    const dados = Object.fromEntries(new FormData(formulario));
    /** @type {{ token: string, usuario: UsuarioDoPainel }} */
    const resposta = await chamarApi('/auth/login', { metodo: 'POST', corpo: dados });
    tokenDaSessao.guardar(resposta.token);
    estadoDoPainel.usuario = resposta.usuario;
    formulario.reset();
    entrarNoPainel();
  });
}

/** @returns {Promise<void>} */
export async function iniciarTelaDeLogin() {
  formularioDeLogin().addEventListener('submit', (evento) => entrarComUsuarioESenha(/** @type {SubmitEvent} */ (evento)));
  /** @type {ConfiguracaoPublica} */
  const configuracao = await /** @type {Promise<ConfiguracaoPublica>} */ (chamarApi('/config')).catch(() => ({}));
  estadoDoPainel.configuracao = configuracao;
  if (configuracao.nome_clinica) elemento('#login-clinica').textContent = configuracao.nome_clinica;
  aplicarMarcaDaClinica(configuracao);
  if (configuracao.primeiro_acesso) mostrarPrimeiroAcesso();
  if (await retomarSessao()) return;
  elemento('#tela-login').classList.remove('oculto');
}
