// Aparência da clínica: logo, paleta de cores e cores personalizadas.
// As paletas são as mesmas de server/aparencia/paletas-prontas.js (o servidor recusa outras).
/** @import { ConfiguracoesSalvas } from './campos-das-configuracoes.js' */
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { mostrarAviso } from '../../../shared/avisos-na-tela.js';
import { escaparHtml } from '../../../shared/escapar-html.js';
import { executarComTratamento } from '../../nucleo/tratamento-de-erros.js';

/** [id, nome, principal, destaque] */
const PALETAS = [
  ['ssc', 'SSC (padrão)', '#0B2A4A', '#0FA08A'], ['oceano', 'Oceano', '#0B3A44', '#0E7C86'], ['verde', 'Verde saúde', '#0E3B2E', '#2E8B57'],
  ['vinho', 'Vinho', '#4A0B1F', '#B0264F'], ['grafite', 'Grafite', '#1F2933', '#3E6E8E'], ['violeta', 'Violeta', '#2E1A4A', '#6B3FA0'],
  ['terracota', 'Terracota', '#3B2317', '#B5552B'],
];
export const CAMPOS_DA_APARENCIA = ['paleta', 'cor_principal', 'cor_destaque'];

/** @param {string} id @param {string} nome @param {string[]} cores @param {string} atual @returns {string} */
const opcaoDePaleta = (id, nome, cores, atual) => `
          <label class="opcao-paleta">
            <input type="radio" name="paleta" value="${id}" ${id === atual ? 'checked' : ''}>
            <span class="amostras">${cores.map((cor) => `<i style="background:${cor}"></i>`).join('')}</span>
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
  const principal = salvas.cor_principal || '#0B2A4A';
  const destaque = salvas.cor_destaque || '#0FA08A';
  return `
      <fieldset class="secao-larga secao-aparencia">
        <legend>Aparência</legend>
        <div class="duas-colunas">
        <div>
          <span class="rotulo-campo">Logo da clínica <span class="dica">PNG, JPEG, WebP ou SVG, até 1 MB. Aparece no painel, na TV, no totem e na senha impressa.</span></span>
          <div class="logo-atual" id="logo-atual">${previaDoLogo(logo)}</div>
          <div class="acoes-logo">
            <label class="btn secundario pequeno">Enviar logo<input type="file" id="arquivo-logo" accept="image/png,image/jpeg,image/webp,image/svg+xml,.svg" hidden></label>
            <button type="button" class="btn secundario pequeno" id="remover-logo" ${logo ? '' : 'hidden'}>Remover logo</button>
          </div>
        </div>
        <div>
          <span class="rotulo-campo">Paleta de cores</span>
          <div class="paletas">${PALETAS.map(([id, nome, ...cores]) => opcaoDePaleta(id, nome, cores, atual)).join('')}
            ${opcaoDePaleta('personalizada', 'Personalizada', [principal, destaque], atual)}
          </div>
          <div class="cores-personalizadas" ${atual === 'personalizada' ? '' : 'hidden'}>
            <label>Cor principal <input type="color" name="cor_principal" value="${escaparHtml(principal)}"></label>
            <label>Cor de destaque <input type="color" name="cor_destaque" value="${escaparHtml(destaque)}"></label>
          </div>
          ${ajustes.map((ajuste) => `<p class="aviso-tema" role="note">${escaparHtml(ajuste)}</p>`).join('')}
        </div>
        </div>
      </fieldset>`;
}

/** @param {HTMLFormElement} formulario @returns {Record<string, string>} */
export function lerAparencia(formulario) {
  const paleta = /** @type {HTMLInputElement | null} */ (formulario.querySelector('[name=paleta]:checked'))?.value ?? 'ssc';
  /** @param {string} nome */
  const cor = (nome) => /** @type {HTMLInputElement} */ (formulario.elements.namedItem(nome)).value.toUpperCase();
  return { paleta, cor_principal: cor('cor_principal'), cor_destaque: cor('cor_destaque') };
}

/** @param {string | null} endereco @returns {void} */
function mostrarLogo(endereco) {
  /** @type {HTMLElement} */ (document.getElementById('logo-atual')).innerHTML = previaDoLogo(endereco);
  /** @type {HTMLElement} */ (document.getElementById('remover-logo')).hidden = !endereco;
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
  document.getElementById('remover-logo')?.addEventListener('click', () => executarComTratamento(async () => {
    await chamarApi('/admin/aparencia/logo', { metodo: 'DELETE' });
    mostrarLogo(null);
    mostrarAviso('Logo removido.', 'ok');
  }));
}
