// Configurações › Impressoras do totem › Modo quiosque: o atalho que abre o totem, a TV ou os dois no navegador, em
// tela cheia, cada um no monitor escolhido (TV e totem no mesmo computador, com dois monitores). Os campos não têm
// "name": ficam fora do formulário das configurações.
/** @import { TvCadastrada } from '../../tipos-do-painel' */
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { escaparHtml } from '../../../shared/escapar-html.js';

/** As telas que cada escolha abre, e o nome do arquivo (o mesmo que o servidor dá, em atalhos-do-quiosque.js). */
const ESCOLHAS = {
  totem: { telas: ['totem'], nome: 'SSC-Totem' },
  tv: { telas: ['tv'], nome: 'SSC-TV' },
  'tv-e-totem': { telas: ['tv', 'totem'], nome: 'SSC-TV-e-Totem' },
};

/** @param {string} id @param {string} rotulo @param {'principal' | 'segunda'} padrao @returns {string} */
const escolhaDoMonitor = (id, rotulo, padrao) => `
          <label id="${id}-campo">${rotulo}
            <select id="${id}">
              <option value="principal" ${padrao === 'principal' ? 'selected' : ''}>tela principal</option>
              <option value="segunda" ${padrao === 'segunda' ? 'selected' : ''}>segunda tela</option>
            </select>
          </label>`;

/** @returns {string} */
export const blocoDoModoQuiosque = () => `
      <div class="modo-quiosque">
        <h3>Modo quiosque (totem e TV no navegador)</h3>
        <p class="dica">O atalho abre o totem, a TV ou os dois em tela cheia, cada um no monitor escolhido. O totem imprime direto na impressora
          padrão daquele computador, sem a janela de impressão (deixe a térmica como padrão); a TV toca a chamada sem precisar de um toque.
          Para abrir sozinho ao ligar, no Windows: <kbd>Win</kbd>+<kbd>R</kbd>, <code>shell:startup</code>, e copie o atalho para a pasta que abrir.
          Com monitor de toque no totem, indique a tela de toque em Painel de Controle › Configurações do Tablet PC › Configurar.</p>
        <div class="campos-do-atalho">
          <label>Abrir
            <select id="atalho-telas">
              <option value="totem">Só o totem</option>
              <option value="tv">Só a TV</option>
              <option value="tv-e-totem">A TV e o totem</option>
            </select>
          </label>
          ${escolhaDoMonitor('atalho-totem-em', 'Totem na', 'principal')}
          ${escolhaDoMonitor('atalho-tv-em', 'TV na', 'segunda')}
          <label id="atalho-tv-campo">Qual TV
            <select id="atalho-tv"><option value="">Todas as chamadas</option></select>
          </label>
        </div>
        <div class="acoes">
          <button type="button" class="btn secundario pequeno" data-impressora="atalho" data-sistema="windows">Baixar atalho para Windows</button>
          <button type="button" class="btn secundario pequeno" data-impressora="atalho" data-sistema="linux">Baixar atalho para Linux</button>
        </div>
      </div>`;

/** @param {HTMLElement} raiz @param {string} id @returns {string} */
const valorDe = (raiz, id) => /** @type {HTMLSelectElement | null} */ (raiz.querySelector(`#${id}`))?.value ?? '';

/** @param {HTMLElement} raiz @returns {keyof typeof ESCOLHAS} */
function escolhaAtual(raiz) {
  const valor = valorDe(raiz, 'atalho-telas');
  return valor === 'tv' || valor === 'tv-e-totem' ? valor : 'totem';
}

/** Só aparecem os monitores das telas que o atalho abre. @param {HTMLElement} raiz @returns {void} */
function mostrarMonitores(raiz) {
  const { telas } = ESCOLHAS[escolhaAtual(raiz)];
  raiz.querySelector('#atalho-totem-em-campo')?.classList.toggle('oculto', !telas.includes('totem'));
  raiz.querySelector('#atalho-tv-em-campo')?.classList.toggle('oculto', !telas.includes('tv'));
  raiz.querySelector('#atalho-tv-campo')?.classList.toggle('oculto', !telas.includes('tv'));
}

/**
 * As TVs cadastradas (Gestão › TVs), para o atalho abrir a TV com os locais e o estilo dela. Sem conseguir a lista,
 * fica só "Todas as chamadas", que é o que o atalho abria antes.
 * @param {HTMLElement} raiz @returns {Promise<void>}
 */
async function preencherTvsCadastradas(raiz) {
  const lista = raiz.querySelector('#atalho-tv');
  if (!lista) return;
  const cadastradas = /** @type {TvCadastrada[]} */ (await chamarApi('/tvs').catch(() => []));
  const opcoes = cadastradas.filter(({ ativa }) => ativa).map(({ id, nome }) => `<option value="${id}">${escaparHtml(nome)}</option>`);
  lista.innerHTML = `<option value="">Todas as chamadas</option>${opcoes.join('')}`;
}

/** @param {HTMLElement} raiz a seção das impressoras @returns {void} */
export function ligarEscolhaDoAtalho(raiz) {
  mostrarMonitores(raiz);
  raiz.querySelector('#atalho-telas')?.addEventListener('change', () => mostrarMonitores(raiz));
  preencherTvsCadastradas(raiz);
}

/**
 * @param {HTMLElement} raiz @param {string} sistema windows ou linux
 * @returns {{ caminho: string, arquivo: string }} o endereço na API e o nome do arquivo baixado
 */
export function atalhoEscolhido(raiz, sistema) {
  const escolha = escolhaAtual(raiz);
  const consulta = new URLSearchParams({ sistema, telas: escolha, totem_em: valorDe(raiz, 'atalho-totem-em'), tv_em: valorDe(raiz, 'atalho-tv-em') });
  const tv = valorDe(raiz, 'atalho-tv');
  if (tv && escolha !== 'totem') consulta.set('tv', tv);
  const { nome } = ESCOLHAS[escolha];
  return { caminho: `/api/admin/totem/atalho?${consulta}`, arquivo: sistema === 'windows' ? `${nome}.bat` : `${nome.toLowerCase()}.sh` };
}
