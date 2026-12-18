// Aparência da clínica: logo, paleta de cores (primária, secundária e terciária) e cores personalizadas.
// As paletas prontas vêm do servidor (_paletas em /api/admin/config), que recusa outras.
/** @import { ConfiguracoesSalvas, PaletaPronta } from './campos-das-configuracoes.js' */
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { mostrarAviso } from '../../../shared/avisos-na-tela.js';
import { escaparHtml } from '../../../shared/escapar-html.js';
import { executarComTratamento } from '../../nucleo/tratamento-de-erros.js';
import { atualizarLogosDasTelas, blocoDosLogosDasTelas, ligarLogosDasTelas } from './logos-das-telas.js';

/** Sem a lista do servidor (versão antiga), a personalizada começa nas cores do SSC. */
const CORES_DO_SSC = { principal: '#0B2A4A', destaque: '#0FA08A', terciaria: '#1F5FD6' };
/** [campo, rótulo, onde a cor aparece] */
const CAMPOS_DE_COR = [
  ['cor_principal', 'Primária', 'títulos, textos, menu e fundo da TV'],
  ['cor_destaque', 'Secundária', 'botões, seleções e senha preferencial'],
  ['cor_terciaria', 'Terciária', 'chamadas, senha normal e links'],
];
export const CAMPOS_DA_APARENCIA = ['paleta', ...CAMPOS_DE_COR.map(([campo]) => campo)];

/** @param {string} id @param {string} nome @param {string[]} cores @param {string} atual @returns {string} */
const opcaoDePaleta = (id, nome, cores, atual) => `
          <label class="opcao-paleta">
            <input type="radio" name="paleta" value="${id}" ${id === atual ? 'checked' : ''}>
            <span class="amostras">${cores.map((cor) => `<i style="background:${escaparHtml(cor)}"></i>`).join('')}</span>
            <span>${nome}</span>
          </label>`;

/** @param {string | null | undefined} endereco @returns {string} */
const previaDoLogo = (endereco) => (endereco
  ? `<img src="${escaparHtml(endereco)}" alt="Logo da clínica">`
  : '<span class="dica">Sem logo: as telas mostram o do SSC.</span>');

/** @param {ConfiguracoesSalvas} salvas @param {string | null | undefined} logo endereço do logo atual @returns {string} */
export function secaoDaAparencia(salvas, logo) {
  const atual = salvas.paleta || 'ssc';
  const ajustes = salvas._tema?.ajustes ?? [];
  /** @type {PaletaPronta[]} */
  const paletas = salvas._paletas ?? [];
  const personalizadas = [
    salvas.cor_principal || CORES_DO_SSC.principal, salvas.cor_destaque || CORES_DO_SSC.destaque, salvas.cor_terciaria || CORES_DO_SSC.terciaria,
  ];
  return `
      <fieldset class="secao-larga secao-aparencia">
        <legend>Aparência</legend>
        <div class="duas-colunas">
        <div>
          <span class="rotulo-campo">Logo geral <span class="dica">PNG, JPEG, WebP ou SVG, até 1 MB. Vale para todas as telas que não tiverem um logo próprio (abaixo).
            Enviar ou remover um logo vale na hora, sem "Salvar configurações".</span></span>
          <div class="logo-atual" id="logo-atual">${previaDoLogo(logo)}</div>
          <div class="acoes-logo">
            <label class="btn secundario pequeno">Enviar logo<input type="file" id="arquivo-logo" accept="image/png,image/jpeg,image/webp,image/svg+xml,.svg" class="campo-de-arquivo"></label>
            <button type="button" class="btn secundario pequeno" id="remover-logo" ${logo ? '' : 'hidden'}>Remover logo</button>
          </div>
        </div>
        <div>
          <span class="rotulo-campo">Paleta de cores</span>
          <div class="paletas">${paletas.map(({ id, nome, principal, destaque, terciaria }) => opcaoDePaleta(id, nome, [principal, destaque, terciaria], atual)).join('')}
            ${opcaoDePaleta('personalizada', 'Personalizada', personalizadas, atual)}
          </div>
          <div class="cores-personalizadas" ${atual === 'personalizada' ? '' : 'hidden'}>
            ${CAMPOS_DE_COR.map(([campo, rotulo, uso], posicao) => `
            <label>${rotulo} <input type="color" name="${campo}" value="${escaparHtml(personalizadas[posicao])}"><span class="dica">${uso}</span></label>`).join('')}
          </div>
          ${ajustes.map((ajuste) => `<p class="aviso-tema" role="note">${escaparHtml(ajuste)}</p>`).join('')}
        </div>
        </div>
        ${blocoDosLogosDasTelas(salvas._logos)}
      </fieldset>`;
}

/** @param {HTMLFormElement} formulario @returns {Record<string, string>} */
export function lerAparencia(formulario) {
  const paleta = /** @type {HTMLInputElement | null} */ (formulario.querySelector('[name=paleta]:checked'))?.value ?? 'ssc';
  /** @param {string} nome */
  const cor = (nome) => /** @type {HTMLInputElement} */ (formulario.elements.namedItem(nome)).value.toUpperCase();
  return { paleta, ...Object.fromEntries(CAMPOS_DE_COR.map(([campo]) => [campo, cor(campo)])) };
}

/** @param {string | null} endereco @returns {void} */
function mostrarLogo(endereco) {
  /** @type {HTMLElement} */ (document.getElementById('logo-atual')).innerHTML = previaDoLogo(endereco);
  /** @type {HTMLElement} */ (document.getElementById('remover-logo')).hidden = !endereco;
  // as telas sem logo próprio mostram o geral na prévia
  atualizarLogosDasTelas({ geral: endereco });
}

/** @param {HTMLFormElement} formulario @returns {void} */
export function ligarSecaoDaAparencia(formulario) {
  const personalizadas = /** @type {HTMLElement} */ (formulario.querySelector('.cores-personalizadas'));
  formulario.querySelectorAll('[name=paleta]').forEach((opcao) => opcao.addEventListener('change', () => {
    personalizadas.hidden = /** @type {HTMLInputElement} */ (opcao).value !== 'personalizada';
  }));
  const arquivo = /** @type {HTMLInputElement} */ (document.getElementById('arquivo-logo'));
  arquivo.addEventListener('change', () => executarComTratamento(async () => {
    const escolhido = arquivo.files?.[0];
    if (!escolhido) return;
    /** @type {{ logo_da_clinica: string }} */
    const enviado = await chamarApi('/admin/aparencia/logo', { metodo: 'POST', arquivo: escolhido });
    mostrarLogo(enviado.logo_da_clinica);
    mostrarAviso('Logo enviado. As telas já mostram o novo logo.', 'ok');
    arquivo.value = '';
  }));
  ligarLogosDasTelas();
  document.getElementById('remover-logo')?.addEventListener('click', () => executarComTratamento(async () => {
    await chamarApi('/admin/aparencia/logo', { metodo: 'DELETE' });
    mostrarLogo(null);
    mostrarAviso('Logo geral removido. As telas sem logo próprio voltam a mostrar o do SSC.', 'ok');
  }));
}
