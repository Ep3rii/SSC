// Botões do totem: um por tipo de senha ativo, cadastrado no painel (Cadastros › Tipos de senha).
import { estiloDaCorDoTipo } from '../shared/cor-do-tipo.js';
import { escaparHtml } from '../shared/escapar-html.js';
import { elementoDoTotem } from './tela-do-totem.js';

/** @typedef {{ id: number, nome: string, letra: string, descricao: string | null, preferencial: boolean, cor?: string | null }} TipoNoTotem */

/** Com mais de três tipos, os botões ficam em duas colunas para caber de pé, sem rolar. */
const OPCOES_EM_UMA_COLUNA = 3;

/** @param {TipoNoTotem} tipo @returns {string} */
const botaoDoTipo = ({ id, nome, letra, descricao, preferencial, cor }) => `
        <button class="opcao ${preferencial ? 'preferencial' : 'normal'}"${estiloDaCorDoTipo(cor)} data-tipo-id="${id}" data-letra="${escaparHtml(letra)}"
          data-prioridade="${preferencial ? 'preferencial' : 'normal'}">
          <span class="titulo">${escaparHtml(nome)}</span>
          ${descricao ? `<span class="descricao">${escaparHtml(descricao)}</span>` : ''}
        </button>`;

/** Sem tipos (servidor antigo ou falha), ficam os botões Normal e Preferencial do HTML. @param {TipoNoTotem[] | undefined} tipos @returns {void} */
export function desenharOpcoesDoTotem(tipos) {
  if (!tipos?.length) return;
  const opcoes = elementoDoTotem('.opcoes');
  opcoes.innerHTML = tipos.map(botaoDoTipo).join('');
  opcoes.classList.toggle('em-duas-colunas', tipos.length > OPCOES_EM_UMA_COLUNA);
  // em paisagem, as colunas dependem da quantidade (totem.css): 4 botões viram 2x2, e não 3 + 1
  opcoes.dataset.quantidade = String(tipos.length);
}

/** O que o totem envia ao servidor para o botão tocado. @param {HTMLElement} botao @returns {{ tipo_id: number } | { prioridade: string }} */
export function pedidoDoBotao(botao) {
  const tipoId = Number(botao.dataset.tipoId);
  return tipoId ? { tipo_id: tipoId } : { prioridade: botao.dataset.prioridade ?? 'normal' };
}
