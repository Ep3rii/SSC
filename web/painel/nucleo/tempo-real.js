import { elemento } from './elementos-da-pagina.js';
import { estadoDoPainel } from './estado-do-painel.js';

/** @typedef {{ aoAtualizarFila: (fila?: string) => void, aoMudarRede: () => void, aoMudarConfiguracao: () => void, aoMudarConexao: () => void }} Reacoes */

let conectado = false;

/** @param {boolean} online @param {() => void} aoMudarConexao @returns {void} */
function marcarConexao(online, aoMudarConexao) {
  estadoDoPainel.conectado = online;
  const indicador = elemento('#status-conexao');
  indicador.classList.toggle('off', !online);
  indicador.title = online ? 'Conectado ao servidor' : 'Sem conexão com o servidor';
  aoMudarConexao();
}

/** Avisos do servidor por Socket.IO: só sinalizam o que mudou; os dados vêm pela API. @param {Reacoes} reacoes @returns {void} */
export function conectarTempoReal({ aoAtualizarFila, aoMudarRede, aoMudarConfiguracao, aoMudarConexao }) {
  if (conectado) return;
  conectado = true;
  const canal = io();
  canal.on('connect', () => marcarConexao(true, aoMudarConexao));
  canal.on('disconnect', () => marcarConexao(false, aoMudarConexao));
  canal.on('atualizacao', (/** @type {{ fila?: string } | undefined} */ dados) => aoAtualizarFila(dados?.fila));
  canal.on('rede', () => aoMudarRede());
  canal.on('config', () => aoMudarConfiguracao());
}
