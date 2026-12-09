import { chamarApi } from '../../shared/cliente-da-api.js';
import { mostrarAviso } from '../../shared/avisos-na-tela.js';
import { escaparHtml } from '../../shared/escapar-html.js';
import { estadoDoPainel } from '../nucleo/estado-do-painel.js';
import { abrirJanela, fecharJanela, janelaObrigatoriaAberta } from '../nucleo/janela-modal.js';

export const REGRA_DA_SENHA = 'Mínimo de 8 caracteres, com letras e números. Não use seu nome, seu usuário nem senhas óbvias.';

/** O campo oculto de usuário ajuda gerenciadores de senha e leitores de tela. @returns {string} */
function camposDeNovaSenha() {
  return `
  <input type="text" name="_usuario" value="${escaparHtml(estadoDoPainel.usuario?.usuario || '')}" autocomplete="username" hidden>
  <label>Nova senha <input name="nova" type="password" minlength="8" maxlength="128" required autocomplete="new-password"></label>
  <label>Repita a nova senha <input name="confirmacao" type="password" minlength="8" maxlength="128" required autocomplete="new-password"></label>
  <p class="dica">${REGRA_DA_SENHA}</p>`;
}

/** @param {Record<string, string | boolean>} dados @returns {Promise<void>} */
async function salvarNovaSenha({ atual, nova, confirmacao }) {
  if (nova !== confirmacao) throw new Error('As duas senhas novas não são iguais.');
  await chamarApi('/auth/trocar-senha', { metodo: 'POST', corpo: { atual, nova } });
}

/**
 * Primeiro acesso, ou senha definida por outra pessoa: o painel só continua depois de criar a própria.
 * @param {() => void} continuar
 * @returns {void}
 */
export function exigirTrocaDeSenha(continuar) {
  if (janelaObrigatoriaAberta()) return;
  const motivo = estadoDoPainel.usuario?.usuario === 'admin' ? 'Este é o primeiro acesso com a senha inicial.' : 'A sua senha foi definida por outra pessoa.';
  abrirJanela({
    titulo: 'Crie a sua senha',
    ok: 'Salvar e continuar',
    obrigatoria: true,
    corpo: `
      <p>${motivo}
      Por segurança, crie agora uma senha que só você conheça.</p>
      <label>Senha atual <input name="atual" type="password" required autocomplete="current-password"></label>
      ${camposDeNovaSenha()}
      <button type="button" class="btn link" data-acao="sair">Sair sem trocar</button>`,
    aoConfirmar: async (dados) => {
      await salvarNovaSenha(dados);
      if (estadoDoPainel.usuario) estadoDoPainel.usuario.trocar_senha = false;
      fecharJanela({ forcar: true });
      mostrarAviso('Senha criada. Bem-vindo(a)!', 'ok');
      continuar();
    },
  });
}

/** @returns {void} */
export function abrirTrocaDeSenha() {
  abrirJanela({
    titulo: 'Trocar minha senha',
    corpo: `
      <label>Senha atual <input name="atual" type="password" required autocomplete="current-password"></label>
      ${camposDeNovaSenha()}
      <p class="dica">Os outros computadores em que você estiver conectado serão desconectados.</p>`,
    aoConfirmar: async (dados) => {
      await salvarNovaSenha(dados);
      mostrarAviso('Senha alterada.', 'ok');
    },
  });
}
