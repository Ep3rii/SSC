/** @import { AcaoDeClique } from '../../tipos-do-painel' */
import { estadoDoPainel } from '../../nucleo/estado-do-painel.js';

/** @returns {string} indicador de conexão com o servidor, no subtítulo das telas ao vivo */
export function indicadorDeConexao() {
  const { conectado } = estadoDoPainel;
  return `<span class="conexao-tv ${conectado ? '' : 'off'}" id="conexao-header"><i class="ponto"></i>${conectado ? 'Conectado' : 'Sem conexão'}</span>`;
}

/** @returns {void} */
export function atualizarIndicadorDeConexao() {
  const indicador = document.getElementById('conexao-header');
  if (indicador) indicador.outerHTML = indicadorDeConexao();
}

const MENSAGEM_SEM_CONEXAO = 'Sem conexão com o servidor. Os botões do atendimento voltam sozinhos quando a conexão voltar.';

/**
 * Sem conexão, o painel avisa no alto da tela e as ações do atendimento ficam paradas: antes, os botões continuavam
 * clicáveis e falhavam um a um. A faixa fica fora da área redesenhada, para não sumir a cada atualização.
 * @returns {void}
 */
export function mostrarSituacaoDaConexao() {
  const online = estadoDoPainel.conectado;
  document.body.classList.toggle('sem-conexao', !online);
  const faixa = document.getElementById('faixa-sem-conexao');
  if (online) {
    faixa?.remove();
    return;
  }
  if (faixa) return;
  document.body.insertAdjacentHTML('afterbegin', `<div id="faixa-sem-conexao" class="faixa-sem-conexao" role="alert">${MENSAGEM_SEM_CONEXAO}</div>`);
}

/**
 * As ações do atendimento só agem com conexão (a faixa no alto já diz por quê).
 * @param {AcaoDeClique} acao @returns {AcaoDeClique}
 */
export const comConexao = (acao) => (dados, alvo) => (estadoDoPainel.conectado ? acao(dados, alvo) : undefined);
