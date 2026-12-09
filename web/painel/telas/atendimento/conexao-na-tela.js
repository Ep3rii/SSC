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
