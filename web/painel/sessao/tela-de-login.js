/** @import { ConfiguracaoPublica, UsuarioDoPainel } from '../tipos-do-painel' */
import { aplicarMarcaDaClinica } from '../../shared/marca-da-clinica.js';
import { chamarApi, tokenDaSessao } from '../../shared/cliente-da-api.js';
import { ErroApi } from '../../shared/erro-api.js';
import { comecarNoDiaDasSenhas } from '../nucleo/dia-das-senhas.js';
import { elemento } from '../nucleo/elementos-da-pagina.js';
import { estadoDoPainel } from '../nucleo/estado-do-painel.js';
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

/**
 * O erro fica dentro do cartão, perto do campo: o tratamento geral entende 401 como "sessão expirada"
 * e não mostraria nada aqui. A senha é limpa para a próxima tentativa.
 * @param {unknown} erro
 * @returns {void}
 */
function mostrarErroDoLogin(erro) {
  const campoSenha = /** @type {HTMLInputElement} */ (elemento('[name=senha]', formularioDeLogin()));
  const senhaErrada = erro instanceof ErroApi && erro.status === 401;
  elemento('#login-erro').textContent = senhaErrada ? 'Usuário ou senha incorretos.' : (erro instanceof Error && erro.message) || 'Não foi possível entrar.';
  campoSenha.value = '';
  campoSenha.focus();
}

/** @param {SubmitEvent} evento @returns {Promise<void>} */
async function entrarComUsuarioESenha(evento) {
  evento.preventDefault();
  const formulario = formularioDeLogin();
  elemento('#login-erro').textContent = '';
  try {
    /** @type {{ token: string, usuario: UsuarioDoPainel }} */
    const resposta = await chamarApi('/auth/login', { metodo: 'POST', corpo: Object.fromEntries(new FormData(formulario)) });
    tokenDaSessao.guardar(resposta.token);
    estadoDoPainel.usuario = resposta.usuario;
    formulario.reset();
    entrarNoPainel();
  } catch (erro) {
    mostrarErroDoLogin(erro);
  }
}

/** @returns {Promise<void>} */
export async function iniciarTelaDeLogin() {
  formularioDeLogin().addEventListener('submit', (evento) => entrarComUsuarioESenha(/** @type {SubmitEvent} */ (evento)));
  formularioDeLogin().addEventListener('input', () => { elemento('#login-erro').textContent = ''; });
  /** @type {ConfiguracaoPublica} */
  const configuracao = await /** @type {Promise<ConfiguracaoPublica>} */ (chamarApi('/config')).catch(() => ({}));
  estadoDoPainel.configuracao = configuracao;
  comecarNoDiaDasSenhas();
  elemento('#login-clinica').textContent = configuracao.nomes?.painel ?? configuracao.nome_clinica ?? '';
  aplicarMarcaDaClinica(configuracao, { tela: 'painel' });
  if (configuracao.primeiro_acesso) mostrarPrimeiroAcesso();
  if (await retomarSessao()) return;
  elemento('#tela-login').classList.remove('oculto');
}
