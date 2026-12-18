import { mostrarAviso } from '../../shared/avisos-na-tela.js';
import { ErroApi } from '../../shared/erro-api.js';

/** O que fazer em cada situação vem de fora, para este módulo não depender da sessão. */
const reacoes = {
  /** @type {() => void} */
  aoExpirarPorInatividade: () => {},
  /** @type {() => boolean} */
  telaBloqueada: () => false,
  /** @type {() => void} */
  aoPerderSessao: () => {},
  /** @type {() => void} */
  aoExigirTrocaDeSenha: () => {},
};

/** @param {typeof reacoes} novasReacoes @returns {void} */
export function configurarTratamentoDeErros(novasReacoes) {
  Object.assign(reacoes, novasReacoes);
}

/** @param {unknown} erro @returns {void} */
export function tratarErro(erro) {
  const { status, codigo } = erro instanceof ErroApi ? erro : { status: 0, codigo: undefined };
  const mensagem = erro instanceof Error ? erro.message : '';
  if (codigo === 'INATIVIDADE') return reacoes.aoExpirarPorInatividade();
  // resposta de uma atualização que chegou depois do bloqueio da tela
  if (status === 401 && reacoes.telaBloqueada()) return undefined;
  if (status === 401) {
    reacoes.aoPerderSessao();
    return mostrarAviso(mensagem, 'erro');
  }
  if (codigo === 'TROCAR_SENHA') return reacoes.aoExigirTrocaDeSenha();
  return mostrarAviso(mensagem || 'Não foi possível concluir. Tente de novo; se continuar, recarregue a página.', 'erro');
}

/** @param {() => unknown} tarefa @returns {Promise<void>} */
export async function executarComTratamento(tarefa) {
  try {
    await tarefa();
  } catch (erro) {
    tratarErro(erro);
  }
}
