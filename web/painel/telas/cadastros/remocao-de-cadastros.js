// Cadastros inativos: sem histórico, "Excluir" (sai de vez); com histórico, "Arquivar" (sai das listas e dos filtros,
// mas fica nos relatórios e na auditoria antigos, e pode voltar). Vale para profissionais, guichês e consultórios,
// tipos de senha, usuários e TVs; a regra e as proteções ficam no servidor (server/cadastros/remocao-de-cadastros.js).
import { confirmar } from '../../nucleo/confirmacao.js';
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { mostrarAviso } from '../../../shared/avisos-na-tela.js';
import { escaparHtml } from '../../../shared/escapar-html.js';
import { comPlural } from '../../../shared/plural.js';
import { registrarAcoes } from '../../nucleo/acoes-de-clique.js';
import { carregarLocais, carregarProfissionais, carregarTiposDeSenha } from '../../nucleo/cadastros-carregados.js';
import { renderizar } from '../../nucleo/renderizacao.js';
import { executarComTratamento } from '../../nucleo/tratamento-de-erros.js';

/** @typedef {'profissionais' | 'locais' | 'tipos-de-senha' | 'usuarios' | 'tvs'} CadastroRemovivel */
/** @typedef {{ historico: Record<string, number>, arquivados: { id: number, nome: string, historico: number }[] }} SituacaoDaRemocao */

/** @type {Partial<Record<CadastroRemovivel, SituacaoDaRemocao>>} */
const situacoes = {};

/**
 * O histórico dos inativos e os arquivados (quem não pode remover recebe 403 e fica sem os botões).
 * @param {CadastroRemovivel} cadastro @returns {Promise<void>}
 */
export async function carregarRemocao(cadastro) {
  const [historico, arquivados] = await Promise.all([
    /** @type {Promise<Record<string, number>>} */ (chamarApi(`/cadastros/${cadastro}/historico`)).catch(() => ({})),
    /** @type {Promise<SituacaoDaRemocao['arquivados']>} */ (chamarApi(`/cadastros/${cadastro}/arquivados`)).catch(() => []),
  ]);
  situacoes[cadastro] = { historico, arquivados };
}

/** @param {CadastroRemovivel} cadastro @param {{ id: number, nome: string, ativo?: number }} item @returns {string} vazio se ativo */
export function botaoDeRemocao(cadastro, { id, nome, ativo }) {
  const historico = situacoes[cadastro]?.historico[String(id)];
  if (ativo || historico === undefined) return '';
  const dados = `data-cadastro="${cadastro}" data-id="${id}" data-nome="${escaparHtml(nome)}"`;
  if (!historico) return `<button class="btn pequeno link perigo-texto" data-acao="excluirCadastro" ${dados} aria-label="Excluir ${escaparHtml(nome)}">Excluir</button>`;
  return `<button class="btn pequeno secundario" data-acao="arquivarCadastro" ${dados}
    title="Tem ${comPlural(historico, 'registro', 'registros')} no histórico: sai das listas, mas continua nos relatórios" aria-label="Arquivar ${escaparHtml(nome)}">Arquivar</button>`;
}

/** @param {CadastroRemovivel} cadastro @returns {string} vazio sem arquivados */
export function secaoDeArquivados(cadastro) {
  const arquivados = situacoes[cadastro]?.arquivados ?? [];
  if (!arquivados.length) return '';
  const itens = arquivados.map(({ id, nome, historico }) => `
          <li><span><strong>${escaparHtml(nome)}</strong> <span class="dica">${comPlural(historico, 'registro', 'registros')} no histórico</span></span>
            <button class="btn pequeno secundario" data-acao="desarquivarCadastro" data-cadastro="${cadastro}" data-id="${id}" data-nome="${escaparHtml(nome)}">Desarquivar</button></li>`).join('');
  return `
      <details class="cadastros-arquivados">
        <summary>Arquivados (${arquivados.length})</summary>
        <p class="dica">Saíram das listas e dos filtros, mas continuam nos relatórios e na auditoria antigos. Desarquivados, voltam como inativos.</p>
        <ul>${itens}</ul>
      </details>`;
}

/** Os cadastros guardados no painel (seletores de toda parte) também mudam. @returns {Promise<void>} */
async function recarregarCadastros() {
  await Promise.all([carregarLocais(), carregarProfissionais(), carregarTiposDeSenha()].map((carga) => carga.catch(() => {})));
  renderizar();
}

/**
 * @param {{ titulo: string, mensagem: string, ok: string, perigo: boolean }} pergunta @param {() => Promise<unknown>} pedido @param {string} aviso
 * @returns {Promise<void>}
 */
async function confirmarEFazer(pergunta, pedido, aviso) {
  if (!(await confirmar(pergunta))) return;
  await pedido();
  mostrarAviso(aviso, 'ok');
  await recarregarCadastros();
}

/** @returns {void} */
export function registrarAcoesDeRemocao() {
  registrarAcoes({
    excluirCadastro: ({ cadastro, id, nome }) => executarComTratamento(() => confirmarEFazer(
      { titulo: `Excluir "${nome}"?`, mensagem: 'Não tem histórico e sai do sistema de vez. Não dá para desfazer.', ok: 'Excluir', perigo: true },
      () => chamarApi(`/cadastros/${cadastro}/${id}`, { metodo: 'DELETE' }), `"${nome}" foi excluído.`,
    )),
    arquivarCadastro: ({ cadastro, id, nome }) => executarComTratamento(() => confirmarEFazer(
      {
        titulo: `Arquivar "${nome}"?`, ok: 'Arquivar', perigo: false,
        mensagem: 'Sai das listas e dos filtros, mas continua nos relatórios e na auditoria. Dá para desarquivar depois.',
      },
      () => chamarApi(`/cadastros/${cadastro}/${id}/arquivar`, { metodo: 'POST', corpo: { arquivado: true } }), `"${nome}" foi arquivado.`,
    )),
    desarquivarCadastro: ({ cadastro, id, nome }) => executarComTratamento(async () => {
      await chamarApi(`/cadastros/${cadastro}/${id}/arquivar`, { metodo: 'POST', corpo: { arquivado: false } });
      mostrarAviso(`"${nome}" voltou como inativo.`, 'ok');
      await recarregarCadastros();
    }),
  });
}
