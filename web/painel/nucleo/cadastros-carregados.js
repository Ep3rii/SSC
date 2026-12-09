import { chamarApi } from '../../shared/cliente-da-api.js';
import { estadoDoPainel, usuarioTemPerfil } from './estado-do-painel.js';

/** Gerentes veem também os inativos (para reativar). @returns {string} */
const incluirInativos = () => (usuarioTemPerfil('gerente') ? '?todos=1' : '');

/** @returns {Promise<void>} */
export async function carregarLocais() {
  estadoDoPainel.locais = await chamarApi(`/locais${incluirInativos()}`);
}

/** @returns {Promise<void>} */
export async function carregarTiposDeSenha() {
  estadoDoPainel.tiposDeSenha = await chamarApi(`/tipos-de-senha${incluirInativos()}`);
}

/** @returns {Promise<void>} */
export async function carregarProfissionais() {
  estadoDoPainel.profissionais = await chamarApi(`/profissionais${incluirInativos()}`);
}
