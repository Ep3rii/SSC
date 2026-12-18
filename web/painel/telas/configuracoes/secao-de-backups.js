// Configurações › Backups: cópias do banco (automáticas, manuais, de segurança e enviadas), baixar para
// guardar fora do servidor e restaurar. Restaurar troca todos os dados: pede a senha e desconecta todos.
/** @import { ItemDeBackup, SituacaoDaCopiaDoBackup } from '../../tipos-do-painel' */
/** @typedef {{ pasta: string, dias: number, itens: ItemDeBackup[], copia: SituacaoDaCopiaDoBackup }} BackupsDoServidor */
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { mostrarAviso } from '../../../shared/avisos-na-tela.js';
import { escaparHtml } from '../../../shared/escapar-html.js';
import { dataIsoLocal, dataBrasileira, horaMinutoLocal } from '../../../shared/formatos-de-data.js';
import { baixarArquivoDaApi } from '../../nucleo/baixar-arquivo.js';
import { abrirJanela } from '../../nucleo/janela-modal.js';
import { executarComTratamento } from '../../nucleo/tratamento-de-erros.js';
import { sairDoPainel } from '../../sessao/entrada-no-painel.js';
import { abrirSenhaDaCopia, agirNaCopia, blocoDaCopia } from './copia-do-backup.js';
import { enviarArquivoDeBackup } from './envio-de-backup.js';

const NOME_DO_TIPO = { automatico: 'Automático', manual: 'Manual', seguranca: 'Antes da restauração', atualizacao: 'Antes da atualização', enviado: 'Enviado' };

/** @param {number} bytes @returns {string} */
const tamanhoLegivel = (bytes) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`);

/** @param {string} iso @returns {string} 09/12/2026 21:05 */
function dataHoraDoBackup(iso) {
  const instante = new Date(iso);
  return `${dataBrasileira(dataIsoLocal(instante))} ${horaMinutoLocal(instante)}`;
}

/** @returns {string} a seção vazia; a lista chega por carregarSecaoDeBackups */
export const secaoDeBackups = () => `
    <section id="secao-backups" class="cartao secao-backups">
      <div class="topo-da-secao">
        <h2>Backups</h2>
        <div class="acoes-da-secao">
          <button type="button" class="btn" data-backup="fazer">Fazer backup agora</button>
          <label class="btn secundario">Enviar um backup<input type="file" id="arquivo-de-backup" accept=".db,.cifrado" class="campo-de-arquivo"></label>
        </div>
      </div>
      <div class="conteudo-dos-backups"><p class="dica">Lendo os backups…</p></div>
    </section>`;

/** Onde o arquivo está e quem fez. @param {ItemDeBackup} item @param {string} destino a pasta da cópia @returns {string} */
function origemDoBackup({ locais, autor, tipo }, destino) {
  const onde = locais.includes('servidor') ? (locais.includes('copia') ? 'Servidor e cópia' : 'Servidor') : 'Só na cópia';
  const quem = autor ? `por ${escaparHtml(autor)}` : (tipo === 'automatico' ? 'pelo sistema' : 'autor não registrado');
  const pasta = locais.includes('copia') && destino ? ` title="Cópia em ${escaparHtml(destino)}"` : '';
  return `<span${pasta}>${onde}</span><div class="dica">${quem}</div>`;
}

/** No servidor: Baixar e Restaurar. Só na cópia: Baixar e Trazer para o servidor (vira "Enviado", conferido). @param {ItemDeBackup} item @returns {string} */
function acoesDoBackup({ nome, criadoEm, locais }) {
  const nomeSeguro = escaparHtml(nome);
  if (!locais.includes('servidor')) {
    return `<button type="button" class="btn secundario pequeno" data-backup="baixar" data-local="copia" data-nome="${nomeSeguro}">Baixar</button>
              <button type="button" class="btn secundario pequeno" data-backup="trazer" data-nome="${nomeSeguro}">Trazer para o servidor</button>`;
  }
  return `<button type="button" class="btn secundario pequeno" data-backup="baixar" data-nome="${nomeSeguro}">Baixar</button>
              <button type="button" class="btn secundario pequeno" data-backup="restaurar" data-nome="${nomeSeguro}" data-quando="${escaparHtml(criadoEm)}">Restaurar</button>
              <button type="button" class="btn secundario pequeno perigo" data-backup="excluir" data-nome="${nomeSeguro}" data-quando="${escaparHtml(criadoEm)}">Excluir</button>`;
}

/** @param {string} destino @returns {(item: ItemDeBackup) => string} */
const linhaDoBackup = (destino) => (item) => `
          <tr>
            <td data-rotulo="Data"><strong>${dataHoraDoBackup(item.criadoEm)}</strong></td>
            <td data-rotulo="Tipo">${NOME_DO_TIPO[item.tipo]}</td>
            <td data-rotulo="Origem">${origemDoBackup(item, destino)}</td>
            <td data-rotulo="Tamanho">${tamanhoLegivel(item.tamanho)}</td>
            <td class="celula-acoes"><div class="acoes">${acoesDoBackup(item)}</div></td>
          </tr>`;

/** @param {BackupsDoServidor} backups @returns {string} */
function conteudoDosBackups({ pasta, dias, itens, copia }) {
  const tabela = itens.length ? `
      <div class="tabela-rolagem"><table class="tabela em-cartoes">
        <thead><tr><th>Data</th><th>Tipo</th><th>Origem</th><th>Tamanho</th><th><span class="sr-only">Ações</span></th></tr></thead>
        <tbody>${itens.map(linhaDoBackup(copia.destino)).join('')}</tbody>
      </table></div>` : '<p class="dica">Nenhum backup ainda. O primeiro automático sai hoje; use "Fazer backup agora" para não esperar.</p>';
  return `
      <p class="dica">Todo dia o SSC guarda uma cópia dos dados e mantém os últimos ${dias} dias, nesta pasta do servidor:</p>
      <code class="caminho-backup">${escaparHtml(pasta)}</code>
      ${blocoDaCopia(copia)}
      ${tabela}`;
}

/** @returns {Promise<void>} */
export async function carregarSecaoDeBackups() {
  const backups = await chamarApi('/admin/backups');
  const conteudo = document.querySelector('#secao-backups .conteudo-dos-backups');
  if (conteudo) conteudo.innerHTML = conteudoDosBackups(/** @type {BackupsDoServidor} */ (backups));
}

/** @param {string} nome @param {string} quando ISO @returns {void} */
function confirmarRestauracao(nome, quando) {
  abrirJanela({
    titulo: 'Restaurar este backup?',
    ok: 'Restaurar', perigo: true,
    corpo: `
      <p>Os dados voltam a ser os de <strong>${dataHoraDoBackup(quando)}</strong>. Tudo o que foi feito depois (senhas, consultas, cadastros e configurações) sai do sistema.
        Os backups a partir da versão 2.45 trazem também os logos, as imagens e vídeos da TV e o certificado da clínica.</p>
      <p class="dica">Antes, o SSC guarda os dados de agora como um backup "Antes da restauração", para desfazer se precisar. Depois, todos os computadores precisam entrar de novo. A sua senha continua a mesma; a dos outros usuários volta a ser a da época do backup.</p>
      <label>Confirme a sua senha de administrador <input name="senha" type="password" required autocomplete="current-password"></label>`,
    aoConfirmar: async ({ senha }) => {
      await chamarApi(`/admin/backups/${encodeURIComponent(nome)}/restaurar`, { metodo: 'POST', corpo: { senha } });
      // a restauração encerrou todas as sessões, inclusive esta
      sairDoPainel();
      mostrarAviso('Backup restaurado. Entre de novo para continuar.', 'ok');
    },
  });
}

/** @param {string} nome @param {string} quando ISO @returns {void} */
function confirmarExclusao(nome, quando) {
  abrirJanela({
    titulo: 'Excluir este backup?',
    ok: 'Excluir', perigo: true,
    corpo: `
      <p>O backup de <strong>${dataHoraDoBackup(quando)}</strong> sai do servidor e não pode ser recuperado. A cópia no pen drive ou na pasta da rede, se houver, continua lá.</p>
      <label>Confirme a sua senha de administrador <input name="senha" type="password" required autocomplete="current-password"></label>`,
    aoConfirmar: async ({ senha }) => {
      await chamarApi(`/admin/backups/${encodeURIComponent(nome)}`, { metodo: 'DELETE', corpo: { senha } });
      mostrarAviso('Backup excluído.', 'ok');
      await carregarSecaoDeBackups();
    },
  });
}

/** @param {HTMLElement} botao @returns {void} */
function aoClicar(botao) {
  const { backup: acao, nome = '', quando = '', local = '' } = botao.dataset;
  if (acao === 'restaurar') return confirmarRestauracao(nome, quando);
  if (acao === 'excluir') return confirmarExclusao(nome, quando);
  if (acao === 'senhaDaCopia') return abrirSenhaDaCopia(botao.dataset.cifrada === '1', carregarSecaoDeBackups);
  if (acao === 'salvarDestino' || acao === 'copiarAgora' || acao === 'desligarCopia') {
    executarComTratamento(async () => { await agirNaCopia(acao); await carregarSecaoDeBackups(); });
    return undefined;
  }
  executarComTratamento(async () => {
    if (acao === 'baixar') return baixarArquivoDaApi(`/api/admin/backups/${encodeURIComponent(nome)}${local ? `?local=${local}` : ''}`, nome);
    if (acao === 'trazer') {
      await chamarApi(`/admin/backups/${encodeURIComponent(nome)}/trazer`, { metodo: 'POST' });
      mostrarAviso('Backup trazido para o servidor e conferido. Ele aparece na lista como "Enviado"; para usá-lo, clique em Restaurar.', 'ok');
      return carregarSecaoDeBackups();
    }
    await chamarApi('/admin/backups', { metodo: 'POST' });
    mostrarAviso('Backup feito. Ele já está na lista abaixo.', 'ok');
    await carregarSecaoDeBackups();
  });
}

/** @returns {void} */
export function ligarSecaoDeBackups() {
  const secao = document.getElementById('secao-backups');
  secao?.addEventListener('click', (evento) => {
    const botao = /** @type {HTMLElement} */ (evento.target).closest('[data-backup]');
    if (botao) aoClicar(/** @type {HTMLElement} */ (botao));
  });
  const arquivo = /** @type {HTMLInputElement | null} */ (document.getElementById('arquivo-de-backup'));
  arquivo?.addEventListener('change', () => executarComTratamento(async () => {
    const escolhido = arquivo.files?.[0];
    if (!escolhido) return;
    arquivo.value = '';
    await enviarArquivoDeBackup(escolhido, carregarSecaoDeBackups);
  }));
  executarComTratamento(carregarSecaoDeBackups);
}
