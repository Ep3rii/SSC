import { chamarApi } from '../../../shared/cliente-da-api.js';
import { mostrarAviso } from '../../../shared/avisos-na-tela.js';
import { registrarAcoes } from '../../nucleo/acoes-de-clique.js';
import { confirmar } from '../../nucleo/confirmacao.js';
import { estadoDoPainel } from '../../nucleo/estado-do-painel.js';
import { renderizar } from '../../nucleo/renderizacao.js';
import { executarComTratamento } from '../../nucleo/tratamento-de-erros.js';
import { atendimentoNaTela } from './estado-do-atendimento.js';
import { comConexao } from './conexao-na-tela.js';
import { abrirEncaminhamento } from './janela-encaminhar.js';
import { liberarRechamar, travarRechamar } from './trava-do-rechamar.js';

/** @typedef {import('../../tipos-do-painel').Senha} Senha */

/**
 * Chamar outra senha finaliza a atual. Se a atual ainda está só "chamada", pergunta antes: no guichê, ela ainda não
 * foi encaminhada ao consultório; no consultório, o atendimento nem começou, e ela contaria como atendida.
 * @param {string | undefined} proximoCodigo
 * @returns {Promise<boolean>}
 */
async function confirmarTrocaDaSenhaAtual(proximoCodigo) {
  const { atual, fila } = atendimentoNaTela;
  if (!atual || atual.status !== 'chamada') return true;
  const proxima = proximoCodigo || 'a próxima';
  if (fila === 'recepcao') {
    return confirmar({
      titulo: `${atual.codigo} ainda não foi encaminhada`, ok: `Finalizar ${atual.codigo} e chamar ${proxima}`,
      mensagem: `A senha ${atual.codigo} ainda não foi encaminhada ao consultório. Chamar ${proxima} finaliza a ${atual.codigo}.`,
    });
  }
  return confirmar({
    titulo: `O atendimento de ${atual.codigo} não começou`, ok: `Registrar ${atual.codigo} como atendida e chamar ${proxima}`,
    mensagem: `A senha ${atual.codigo} foi chamada, mas o atendimento não foi iniciado. Se o paciente não veio, volte e use Ausente.`,
  });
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

/** @param {string} id @returns {string} o código da senha na tela ("esta senha" se não estiver mais) */
function codigoNaTela(id) {
  const { atual, aguardando } = atendimentoNaTela;
  return [atual, ...aguardando].find((senha) => senha?.id === Number(id))?.codigo ?? 'esta senha';
}

/** @param {string} id @param {string} anterior @param {string} codigo @returns {void} */
function desfazerFinalizacao(id, anterior, codigo) {
  executarComTratamento(async () => {
    await chamarApi(`/senhas/${id}/desfazer-finalizacao`, { metodo: 'POST', corpo: { anterior } });
    mostrarAviso(`${codigo} voltou a ficar com você.`, 'ok');
    renderizar();
  });
}

/** @param {string} id @param {string} codigo @returns {void} o aviso do Finalizar, com Desfazer (uma tecla F esbarrada) */
function avisarFinalizada(id, codigo) {
  const anterior = atendimentoNaTela.atual?.id === Number(id) ? atendimentoNaTela.atual.status : null;
  if (!anterior || !['chamada', 'em_atendimento'].includes(anterior)) return;
  mostrarAviso(`${codigo} finalizada.`, 'ok', { rotulo: 'Desfazer', aoClicar: () => desfazerFinalizacao(id, anterior, codigo) });
}

/** @param {string} status @param {string} codigo @returns {Promise<boolean>} só o cancelar pergunta antes */
async function confirmarMudanca(status, codigo) {
  if (status !== 'cancelada') return true;
  return confirmar({
    titulo: `Cancelar a senha ${codigo}?`, ok: `Cancelar a senha ${codigo}`, cancelar: 'Manter na fila', perigo: true,
    mensagem: 'Ela sai da fila e da TV. Logo depois, dá para desfazer pelo aviso; mais tarde, em Senhas do dia.',
  });
}

/** Finalizar, ausente e cancelada podem ser desfeitas pelo aviso, no próprio Atendimento. @param {string} id @param {string} status @returns {Promise<void>} */
async function mudarStatusDaSenha(id, status) {
  const naTela = codigoNaTela(id);
  const emAtendimento = estadoDoPainel.telaAtual === 'atendimento';
  // a situação de antes é lida agora: o redesenho depois do pedido já mostra a próxima
  const avisarDepois = status === 'finalizada' && emAtendimento ? () => avisarFinalizada(id, naTela) : () => {};
  if (!(await confirmarMudanca(status, naTela))) return;
  /** @type {Senha} */
  const senha = await chamarApi(`/senhas/${id}/status`, { metodo: 'POST', corpo: { status } });
  avisarDepois();
  renderizar();
  if (!['ausente', 'cancelada'].includes(status) || !emAtendimento) return;
  const codigo = senha?.codigo || 'Senha';
  mostrarAviso(`${codigo} ${status === 'ausente' ? 'marcada como ausente' : 'cancelada'}.`, 'ok', { rotulo: 'Desfazer', aoClicar: () => oferecerDesfazer(id, codigo) });
}

/** @returns {void} */
export function registrarAcoesDoAtendimento() {
  registrarAcoes({
    proxima: comConexao(() => executarComTratamento(async () => {
      if (await confirmarTrocaDaSenhaAtual(atendimentoNaTela.proxima?.codigo)) await chamarSenha('/senhas/proxima', 'Chamando {codigo}', { novaChamada: true });
    })),
    chamar: comConexao(({ id }) => executarComTratamento(async () => {
      const alvo = atendimentoNaTela.aguardando.find((senha) => senha.id === Number(id));
      if (await confirmarTrocaDaSenhaAtual(alvo?.codigo)) await chamarSenha(`/senhas/${id}/chamar`, 'Chamando {codigo}', { novaChamada: true });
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
