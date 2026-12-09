// Página do certificado da clínica: impressão digital, passo a passo por sistema e endereços HTTPS.
import { escaparHtml } from '../shared/escapar-html.js';

/** @typedef {{ ativo?: boolean, automatico?: boolean, porta?: number, impressao_digital?: string }} SituacaoDoHttps */

const TELAS = [['Painel', '/painel/'], ['TV de chamadas', '/tv/'], ['Totem', '/totem/']];

/** @param {string} seletor @returns {HTMLElement} */
const elemento = (seletor) => /** @type {HTMLElement} */ (document.querySelector(seletor));

/** O aparelho provável já abre na aba certa (Android, iPhone/Mac, Linux ou Windows). @param {string} navegador @returns {string} */
function sistemaDoAparelho(navegador) {
  if (/Android/i.test(navegador)) return 'android';
  if (/iPhone|iPad|Macintosh/i.test(navegador)) return 'apple';
  return /Linux/i.test(navegador) ? 'linux' : 'windows';
}

/** @param {string} aba @returns {void} */
function mostrarAba(aba) {
  document.querySelectorAll('[role=tab]').forEach((botao) => botao.setAttribute('aria-selected', String(/** @type {HTMLElement} */ (botao).dataset.aba === aba)));
  document.querySelectorAll('[data-painel]').forEach((painel) => painel.classList.toggle('oculto', /** @type {HTMLElement} */ (painel).dataset.painel !== aba));
}

/** Quebra de linha só entre os pares ("A9:21:" e não "A9:2"), para conferir sem confusão no celular. @param {string} impressao @returns {void} */
function mostrarImpressaoDigital(impressao) {
  const campo = elemento('#impressao');
  campo.replaceChildren(...impressao.split(':').flatMap((par, posicao, pares) => (posicao < pares.length - 1 ? [`${par}:`, document.createElement('wbr')] : [par])));
}

/** @param {SituacaoDoHttps} situacao @returns {void} */
function mostrarCertificado({ impressao_digital: impressao, porta }) {
  elemento('#conteudo').classList.remove('oculto');
  mostrarImpressaoDigital(impressao ?? '');
  const base = escaparHtml(`https://${location.hostname}:${porta}`);
  elemento('#enderecos').innerHTML = TELAS.map(([nome, caminho]) => `<li><strong>${nome}:</strong> <a href="${base}${caminho}">${base}${caminho}</a></li>`).join('');
}

/** @type {SituacaoDoHttps} */
const situacao = await fetch('/api/https').then((resposta) => resposta.json()).catch(() => ({}));
if (situacao.ativo && situacao.automatico) mostrarCertificado(situacao);
else elemento('#indisponivel').classList.remove('oculto');
document.querySelectorAll('[role=tab]').forEach((botao) => botao.addEventListener('click', () => mostrarAba(/** @type {HTMLElement} */ (botao).dataset.aba ?? 'windows')));
mostrarAba(sistemaDoAparelho(navigator.userAgent));
