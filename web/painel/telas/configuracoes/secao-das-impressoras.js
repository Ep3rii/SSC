// Configurações › Impressoras do totem: as térmicas de rede e as impressoras dos computadores do totem (pelo programa
// de impressão), a busca na rede local, o teste, a situação da última impressão e os atalhos do modo quiosque.
/** @import { ImpressoraDoTotem, ImpressoraEncontrada, ProgramaDeImpressao } from '../../tipos-do-painel' */
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { mostrarAviso } from '../../../shared/avisos-na-tela.js';
import { escaparHtml } from '../../../shared/escapar-html.js';
import { dataBrasileira, dataIsoLocal, horaMinutoLocal } from '../../../shared/formatos-de-data.js';
import { baixarArquivoDaApi } from '../../nucleo/baixar-arquivo.js';
import { abrirJanela } from '../../nucleo/janela-modal.js';
import { executarComTratamento } from '../../nucleo/tratamento-de-erros.js';
import { acaoNoComputador, listaDosComputadores } from './computadores-do-totem.js';
import { abrirCadastroDaImpressora } from './janela-da-impressora.js';
import { abrirImpressoraDoComputador } from './janela-da-impressora-do-computador.js';

/** @type {ImpressoraDoTotem[]} */
let impressorasNaTela = [];
/** @type {ProgramaDeImpressao[]} */
let programasNaTela = [];

/** @returns {string} a seção vazia; a lista chega por carregarImpressoras */
export const secaoDasImpressoras = () => `
    <section id="secao-impressoras" class="cartao secao-impressoras">
      <div class="topo-da-secao">
        <h2>Impressoras do totem</h2>
        <div class="acoes-da-secao">
          <button type="button" class="btn secundario" data-impressora="procurar">Procurar na rede</button>
          <button type="button" class="btn" data-impressora="nova">+ Adicionar</button>
        </div>
      </div>
      <p class="dica">O SSC imprime a senha sem janela de impressão em dois casos: numa térmica de rede (cabo ou Wi-Fi), em qualquer totem,
        inclusive tablet; numa impressora ligada no computador do totem (USB), pelo programa "SSC Impressão do Totem" instalado nele; ou
        numa impressora Bluetooth, USB ou de rede do tablet Android, pelo app "SSC Totem".
        Escolha "Pelo SSC" no campo "Impressão da senha", acima, em Totem.</p>
      <div class="conteudo-das-impressoras"><p class="dica">Lendo as impressoras…</p></div>
      <div class="bloco-dos-computadores">
        <h3>Computadores e tablets do totem</h3>
        <div class="lista-dos-computadores"></div>
      </div>
      <div class="modo-quiosque">
        <h3>Modo quiosque (impressora ligada no computador do totem)</h3>
        <p class="dica">O atalho abre o totem em tela cheia e imprime direto na impressora padrão daquele computador, sem a janela de impressão.
          No computador do totem, deixe a térmica como impressora padrão e abra o atalho. Para abrir sozinho ao ligar, no Windows:
          <kbd>Win</kbd>+<kbd>R</kbd>, <code>shell:startup</code>, e copie o atalho para a pasta que abrir.</p>
        <div class="acoes">
          <button type="button" class="btn secundario pequeno" data-impressora="atalho" data-sistema="windows">Baixar atalho para Windows</button>
          <button type="button" class="btn secundario pequeno" data-impressora="atalho" data-sistema="linux">Baixar atalho para Linux</button>
        </div>
      </div>
    </section>`;

/** @type {Record<string, string>} */
const NOME_DA_SITUACAO = { ok: 'Imprimindo', pouco_papel: 'Papel acabando' };

/** @param {ImpressoraDoTotem} impressora @returns {string} */
function situacaoDaImpressora({ ultima_situacao: situacao, ultimo_erro: erro, ultima_em: em }) {
  if (!situacao || !em) return '<span class="dica">Ainda não imprimiu</span>';
  const quando = `${dataBrasileira(dataIsoLocal(new Date(em)))} às ${horaMinutoLocal(new Date(em))}`;
  if (situacao === 'erro') return `<span class="selo cancelado">Falhou</span> <span class="dica">${escaparHtml(erro ?? '')} (${quando})</span>`;
  return `<span class="selo ${situacao === 'ok' ? 'no-ar' : 'ausente'}">${NOME_DA_SITUACAO[situacao] ?? situacao}</span> <span class="dica">${quando}</span>`;
}

/** Onde fica: o IP da térmica de rede, ou o computador do totem e o nome da impressora nele. @param {ImpressoraDoTotem} impressora @returns {string} */
function ondeFica(impressora) {
  if (!impressora.programa_id) return `${escaparHtml(impressora.endereco)}:${impressora.porta}`;
  const computador = programasNaTela.find(({ id }) => id === impressora.programa_id)?.computador ?? 'computador do totem';
  return `${escaparHtml(computador)} · ${escaparHtml(impressora.impressora_local ?? '')}`;
}

/** @param {ImpressoraDoTotem} impressora @returns {string} */
const linhaDaImpressora = (impressora) => `
          <tr>
            <td data-rotulo="Impressora"><strong>${escaparHtml(impressora.nome)}</strong>${impressora.padrao ? ' <span class="selo">Padrão</span>' : ''}
              <div class="dica">${ondeFica(impressora)} · papel de ${impressora.largura} mm</div>
              ${impressora.padrao ? '' : `<div class="dica">Totem com esta impressora: <code>/totem/?impressora=${impressora.id}</code></div>`}</td>
            <td data-rotulo="Situação">${situacaoDaImpressora(impressora)}</td>
            <td><div class="acoes">
              <button type="button" class="btn pequeno secundario" data-impressora="teste" data-id="${impressora.id}">Imprimir teste</button>
              <button type="button" class="btn pequeno secundario" data-impressora="editar" data-id="${impressora.id}">Editar</button>
              <button type="button" class="btn pequeno secundario" data-impressora="excluir" data-id="${impressora.id}">Excluir</button>
            </div></td>
          </tr>`;

/** @returns {Promise<void>} */
async function carregarImpressoras() {
  const [impressoras, programas] = await Promise.all([chamarApi('/admin/impressoras'), chamarApi('/admin/programas-de-impressao')]);
  impressorasNaTela = /** @type {ImpressoraDoTotem[]} */ (impressoras);
  programasNaTela = /** @type {ProgramaDeImpressao[]} */ (programas);
  const conteudo = document.querySelector('#secao-impressoras .conteudo-das-impressoras');
  const computadores = document.querySelector('#secao-impressoras .lista-dos-computadores');
  if (!conteudo || !computadores) return;
  computadores.innerHTML = listaDosComputadores(programasNaTela);
  conteudo.innerHTML = impressorasNaTela.length
    ? `<table class="tabela"><thead><tr><th>Impressora</th><th>Situação</th><th></th></tr></thead><tbody>${impressorasNaTela.map(linhaDaImpressora).join('')}</tbody></table>`
    : `<p class="dica">Nenhuma impressora. Para uma térmica de rede, use "Procurar na rede" com ela ligada e no mesmo roteador do servidor.
      Para uma impressora no computador ou no tablet do totem, aprove-o abaixo.</p>`;
}

/** @param {ImpressoraEncontrada[]} encontradas @returns {string} */
const listaDasEncontradas = (encontradas) => (encontradas.length ? `
      <ul class="impressoras-encontradas">${encontradas.map((achada, posicao) => `
        <li><span><strong>${escaparHtml(achada.modelo ?? 'Impressora térmica')}</strong> <span class="dica">${escaparHtml(achada.endereco)}:${achada.porta}</span></span>
          ${achada.cadastrada ? '<span class="selo">Já cadastrada</span>' : `<button type="button" class="btn pequeno" data-encontrada="${posicao}">Adicionar</button>`}</li>`).join('')}
      </ul>`
  : `<p>Nenhuma impressora respondeu na porta 9100.</p>
      <p class="dica">Confira se ela está ligada, no mesmo roteador do servidor, e com a rede configurada (o IP sai no autoteste:
        segure o botão de avanço do papel ao ligar). Você também pode adicionar pelo IP.</p>`);

/** A busca leva alguns segundos (testa os vizinhos do servidor na rede). @returns {Promise<void>} */
async function procurarNaRede() {
  mostrarAviso('Procurando impressoras na rede…', 'ok');
  /** @type {ImpressoraEncontrada[]} */
  const encontradas = await chamarApi('/admin/impressoras/procurar', { metodo: 'POST' });
  abrirJanela({
    titulo: 'Impressoras encontradas', ok: 'Fechar', semCancelar: true, corpo: listaDasEncontradas(encontradas), aoConfirmar: async () => {},
  });
  document.querySelector('.impressoras-encontradas')?.addEventListener('click', (evento) => {
    const posicao = /** @type {HTMLElement} */ (evento.target).closest('[data-encontrada]')?.getAttribute('data-encontrada');
    const achada = posicao === null || posicao === undefined ? null : encontradas[Number(posicao)];
    if (achada) abrirCadastroDaImpressora({ nome: achada.modelo ?? '', endereco: achada.endereco, porta: achada.porta }, carregarImpressoras);
  });
}

/** @param {ImpressoraDoTotem} impressora @returns {void} */
function confirmarExclusao(impressora) {
  abrirJanela({
    titulo: 'Excluir esta impressora?', ok: 'Excluir',
    corpo: `<p>"${escaparHtml(impressora.nome)}" sai da lista. Os totens que usavam esta impressora passam a usar a padrão.</p>`,
    aoConfirmar: async () => {
      await chamarApi(`/admin/impressoras/${impressora.id}`, { metodo: 'DELETE' });
      mostrarAviso('Impressora excluída.', 'ok');
      await carregarImpressoras();
    },
  });
}

/** @param {ImpressoraDoTotem} impressora @returns {Promise<void>} */
async function imprimirTeste(impressora) {
  /** @type {{ ok: boolean, erro: string | null }} */
  const resultado = await chamarApi(`/admin/impressoras/${impressora.id}/teste`, { metodo: 'POST' });
  mostrarAviso(resultado.ok ? `Teste enviado para "${impressora.nome}".` : `Não imprimiu: ${resultado.erro}`, resultado.ok ? 'ok' : 'erro');
  await carregarImpressoras();
}

/** @param {ImpressoraDoTotem} impressora @returns {void} */
function editarImpressora(impressora) {
  const programa = programasNaTela.find(({ id }) => id === impressora.programa_id);
  if (programa) abrirImpressoraDoComputador(programa, impressora, carregarImpressoras);
  else abrirCadastroDaImpressora(impressora, carregarImpressoras);
}

/** @param {HTMLElement} botao @returns {Promise<void> | void} */
function aoClicar(botao) {
  if (botao.dataset.computador) return acaoNoComputador(botao, programasNaTela, carregarImpressoras);
  const { impressora: acao, id, sistema } = botao.dataset;
  if (acao === 'procurar') return procurarNaRede();
  if (acao === 'nova') return abrirCadastroDaImpressora({}, carregarImpressoras);
  if (acao === 'atalho') return baixarArquivoDaApi(`/api/admin/totem/atalho?sistema=${sistema}`, sistema === 'windows' ? 'SSC-Totem.bat' : 'ssc-totem.sh');
  const impressora = impressorasNaTela.find((existente) => existente.id === Number(id));
  if (!impressora) return undefined;
  if (acao === 'teste') return imprimirTeste(impressora);
  if (acao === 'editar') return editarImpressora(impressora);
  if (acao === 'excluir') confirmarExclusao(impressora);
  return undefined;
}

/** @returns {void} */
export function ligarSecaoDasImpressoras() {
  document.getElementById('secao-impressoras')?.addEventListener('click', (evento) => {
    const botao = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (evento.target).closest('[data-impressora], [data-computador]'));
    if (botao) executarComTratamento(async () => aoClicar(botao));
  });
  executarComTratamento(carregarImpressoras);
}
