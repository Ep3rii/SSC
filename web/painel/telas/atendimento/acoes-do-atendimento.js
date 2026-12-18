import { chamarApi } from '../../../shared/cliente-da-api.js';
import { mostrarAviso } from '../../../shared/avisos-na-tela.js';
import { registrarAcoes } from '../../nucleo/acoes-de-clique.js';
import { estadoDoPainel } from '../../nucleo/estado-do-painel.js';
import { renderizar } from '../../nucleo/renderizacao.js';
import { executarComTratamento } from '../../nucleo/tratamento-de-erros.js';
import { atendimentoNaTela } from './estado-do-atendimento.js';
import { comConexao } from './conexao-na-tela.js';
import { abrirEncaminhamento } from './janela-encaminhar.js';
import { liberarRechamar, travarRechamar } from './trava-do-rechamar.js';

/** @typedef {import('../../tipos-do-painel').Senha} Senha */

/**
 * Chamar outra senha finaliza a atual. No guichê, avisa se a atual ainda não foi encaminhada ao consultório.
 * @param {string | undefined} proximoCodigo
 * @returns {boolean}
 */
function confirmarTrocaDaSenhaAtual(proximoCodigo) {
  const { atual, fila } = atendimentoNaTela;
  if (!atual || fila !== 'recepcao' || atual.status !== 'chamada') return true;
  return window.confirm(`${atual.codigo} ainda não foi encaminhada ao consultório.\nFinalizar ${atual.codigo} e chamar ${proximoCodigo || 'a próxima'}?`);
}

/**
 * Chamar uma senha nova manda a atual do local como a tela a vê (atual_id): se ela já mudou (clique duplo, outra
 * aba), o servidor recusa em vez de encerrar um paciente sem atendimento, e a tela é atualizada. Rechamar não confere.
 * @param {string} caminho @param {string} mensagem @param {{ novaChamada: boolean }} opcoes @returns {Promise<void>}
 */
async function chamarSenha(caminho, mensagem, { novaChamada }) {
  const corpo = { local_id: estadoDoPainel.localId, ...(novaChamada ? { atual_id: atendimentoNaTela.atual?.id ?? null } : {}) };
  try {
    /** @type {Senha} */
    const chamada = await chamarApi(caminho, { metodo: 'POST', corpo });
    mostrarAviso(mensagem.replace('{codigo}', chamada.codigo), 'ok');
  } finally {
    renderizar();
  }
}

/** @param {string} id @param {string} codigo @returns {void} */
function oferecerDesfazer(id, codigo) {
  executarComTratamento(async () => {
    await chamarApi(`/senhas/${id}/status`, { metodo: 'POST', corpo: { status: 'aguardando' } });
    mostrarAviso(`${codigo} voltou para a fila.`, 'ok');
    renderizar();
  });
}

/** Ausente e cancelada podem ser desfeitas pelo aviso, no próprio Atendimento. @param {string} id @param {string} status @returns {Promise<void>} */
async function mudarStatusDaSenha(id, status) {
  if (status === 'cancelada' && !window.confirm('Cancelar esta senha?')) return;
  /** @type {Senha} */
  const senha = await chamarApi(`/senhas/${id}/status`, { metodo: 'POST', corpo: { status } });
  renderizar();
  if (!['ausente', 'cancelada'].includes(status) || estadoDoPainel.telaAtual !== 'atendimento') return;
  const codigo = senha?.codigo || 'Senha';
  mostrarAviso(`${codigo} ${status === 'ausente' ? 'marcada como ausente' : 'cancelada'}.`, 'ok', { rotulo: 'Desfazer', aoClicar: () => oferecerDesfazer(id, codigo) });
}

/** @returns {void} */
export function registrarAcoesDoAtendimento() {
  registrarAcoes({
    proxima: comConexao(() => executarComTratamento(async () => {
      if (confirmarTrocaDaSenhaAtual(atendimentoNaTela.proxima?.codigo)) await chamarSenha('/senhas/proxima', 'Chamando {codigo}', { novaChamada: true });
    })),
    chamar: comConexao(({ id }) => executarComTratamento(async () => {
      const alvo = atendimentoNaTela.aguardando.find((senha) => senha.id === Number(id));
      if (confirmarTrocaDaSenhaAtual(alvo?.codigo)) await chamarSenha(`/senhas/${id}/chamar`, 'Chamando {codigo}', { novaChamada: true });
    })),
    rechamar: comConexao(({ id }) => executarComTratamento(async () => {
      travarRechamar(Number(id), renderizar);
      await chamarSenha(`/senhas/${id}/chamar`, 'Chamada repetida na TV.', { novaChamada: false }).catch((erro) => {
        liberarRechamar();
        renderizar();
        throw erro;
      });
    })),
    status: comConexao(({ id, status }) => executarComTratamento(() => mudarStatusDaSenha(id ?? '', status ?? ''))),
    escolherLocal: ({ id }) => {
      estadoDoPainel.localId = Number(id) || null;
      localStorage.setItem('ssc_local', String(estadoDoPainel.localId || ''));
      renderizar();
    },
    encaminhar: comConexao(({ id }) => executarComTratamento(() => abrirEncaminhamento(Number(id)))),
  });
}
