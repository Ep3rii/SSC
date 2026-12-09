// Tela sem dados: diz o que falta e leva direto ao próximo passo. O botão só aparece para quem
// pode fazer o cadastro; os demais veem a quem pedir.
/** @import { Perfil } from '../tipos-do-painel' */
import { escaparHtml } from '../../shared/escapar-html.js';
import { usuarioTemPerfil } from './estado-do-painel.js';

/**
 * @typedef {{ rotulo: string, perfil: Perfil, tela?: string, acao?: string }} PassoDoEstadoVazio
 * tela: abre outra tela do menu; acao: dispara uma ação desta tela (data-acao)
 */

/** @param {PassoDoEstadoVazio} passo @returns {string} */
function botaoDoPasso({ rotulo, tela, acao }) {
  const destino = tela ? `data-acao="aba" data-id="${escaparHtml(tela)}"` : `data-acao="${escaparHtml(acao ?? '')}"`;
  return `<button class="btn" type="button" ${destino}>${escaparHtml(rotulo)}</button>`;
}

/**
 * @param {{ titulo: string, texto: string, passo?: PassoDoEstadoVazio }} conteudo
 * @returns {string}
 */
export function estadoVazio({ titulo, texto, passo }) {
  const podeFazer = passo && usuarioTemPerfil(passo.perfil);
  const quemFaz = passo?.perfil === 'admin' ? 'um administrador' : 'um gerente ou administrador';
  const rodape = passo && !podeFazer ? `<p class="dica">Peça a ${quemFaz} para fazer este cadastro.</p>` : '';
  return `<div class="estado-vazio" role="status">
      <strong>${escaparHtml(titulo)}</strong>
      <p>${escaparHtml(texto)}</p>
      ${podeFazer ? botaoDoPasso(passo) : rodape}
    </div>`;
}
