// Configurações › Aparência › "Logo de cada tela": um logo próprio opcional por tela; sem ele, a tela usa o geral.
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { mostrarAviso } from '../../../shared/avisos-na-tela.js';
import { escaparHtml } from '../../../shared/escapar-html.js';
import { executarComTratamento } from '../../nucleo/tratamento-de-erros.js';
import { prepararLogoImpresso } from './logo-impresso.js';

/** [tela, nome, onde aparece] — as mesmas de server/aparencia/logo-da-clinica.js (TELAS_COM_LOGO) */
const TELAS = [
  ['painel', 'Painel', 'menu e tela de login'], ['tv', 'TV', 'topo da TV de chamadas'], ['totem', 'Totem', 'topo da tela do paciente'],
  ['inicio', 'Página inicial', 'escolha da tela do equipamento'], ['impressao', 'Senha impressa', 'papel do totem (sai em preto)'],
  ['celular', 'Senha no celular', 'página aberta pelo QR da senha'],
];
const FORMATOS = 'image/png,image/jpeg,image/webp,image/svg+xml,.svg';

/** @typedef {{ geral: string | null, telas: Record<string, string> }} LogosDaClinica */

/** @type {LogosDaClinica} */
let logos = { geral: null, telas: {} };

/** @param {string} endereco @param {string} classe @returns {string} */
const imagem = (endereco, classe = '') => `<img src="${escaparHtml(endereco)}" alt="" class="${classe}">`;

/** @param {string[]} dadosDaTela [tela, nome, onde] @returns {string} */
function celula([tela, nome, onde]) {
  const proprio = logos.telas[tela];
  const previa = proprio ? imagem(proprio)
    : `${logos.geral ? imagem(logos.geral, 'emprestado') : ''}<span class="dica">${logos.geral ? 'Usa o logo geral' : 'Usa o logo do SSC'}</span>`;
  return `
          <div class="logo-da-tela" data-tela="${tela}">
            <strong>${nome}</strong><span class="dica">${onde}</span>
            <div class="previa-da-tela">${previa}</div>
            <div class="acoes-logo">
              <label class="btn secundario pequeno">${proprio ? 'Trocar' : 'Enviar'}<input type="file" data-tela="${tela}" accept="${FORMATOS}" class="campo-de-arquivo"></label>
              ${proprio ? `<button type="button" class="btn link pequeno" data-usar-geral="${tela}">Usar o geral</button>` : ''}
            </div>
          </div>`;
}

/** @returns {string} */
const celulas = () => TELAS.map(celula).join('');

/** @param {LogosDaClinica | undefined} iniciais os de /api/admin/config (_logos) @returns {string} */
export function blocoDosLogosDasTelas(iniciais) {
  logos = { geral: iniciais?.geral ?? null, telas: iniciais?.telas ?? {} };
  return `
        <div class="bloco-logos-das-telas">
          <span class="rotulo-campo">Logo de cada tela <span class="dica">Opcional. Sem um logo próprio, a tela usa o logo geral.</span></span>
          <div class="logos-das-telas" id="logos-das-telas">${celulas()}</div>
        </div>`;
}

/** @param {Partial<LogosDaClinica>} novos @returns {void} */
export function atualizarLogosDasTelas(novos) {
  logos = { ...logos, ...novos };
  const grade = document.getElementById('logos-das-telas');
  if (grade) grade.innerHTML = celulas();
  // o logo da senha impressa pode ter mudado
  prepararLogoImpresso();
}

/** @param {{ logo_da_clinica: string | null, proprios: Record<string, string> }} resposta de envio ou remoção @returns {void} */
const aplicarResposta = (resposta) => atualizarLogosDasTelas({ geral: resposta.logo_da_clinica, telas: resposta.proprios });

/** @returns {void} */
export function ligarLogosDasTelas() {
  prepararLogoImpresso();
  const grade = document.getElementById('logos-das-telas');
  grade?.addEventListener('change', (evento) => {
    const campo = /** @type {HTMLInputElement} */ (evento.target);
    const escolhido = campo.files?.[0];
    if (!campo.dataset.tela || !escolhido) return;
    executarComTratamento(async () => {
      aplicarResposta(await chamarApi(`/admin/aparencia/logo?tela=${campo.dataset.tela}`, { metodo: 'POST', arquivo: escolhido }));
      mostrarAviso('Logo da tela enviado. A tela já mostra o novo logo.', 'ok');
    });
  });
  grade?.addEventListener('click', (evento) => {
    const tela = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (evento.target).closest('[data-usar-geral]'))?.dataset.usarGeral;
    if (!tela) return;
    executarComTratamento(async () => {
      aplicarResposta(await chamarApi(`/admin/aparencia/logo?tela=${tela}`, { metodo: 'DELETE' }));
      mostrarAviso('Pronto: a tela voltou a usar o logo geral.', 'ok');
    });
  });
}
