import { escaparHtml } from '../shared/escapar-html.js';
import { pessoasAFrente, tipoDoAtendimento } from './textos-do-totem.js';
import { svgSeguro } from './qr-da-senha.js';
import { elementoDoTotem } from './tela-do-totem.js';

/** @import { AcompanhamentoDaSenha } from './qr-da-senha.js' */

/** @param {AcompanhamentoDaSenha | null | undefined} acompanhar @returns {string} */
function qrImpresso(acompanhar) {
  const svg = acompanhar ? svgSeguro(acompanhar.qr_svg) : '';
  if (!svg) return '';
  return `
    <div class="i-qr">${svg}</div>
    <div class="i-qr-texto">Acompanhe a fila pelo celular</div>
    ${acompanhar?.wifi ? `<div class="i-qr-texto">Wi-Fi: ${escaparHtml(acompanhar.wifi)}</div>` : ''}`;
}

/** Milímetros por pixel CSS (1 px = 1/96 polegada). */
const MM_POR_PIXEL = 25.4 / 96;
/** Folga no fim da folha, para o arredondamento da medida não empurrar a última linha para outra página. */
const FOLGA_MM = 2;

/**
 * Pede ao navegador uma folha do tamanho exato da senha. Sem isso ele usa a folha padrão do driver, que pode ser menor
 * (etiqueta) ou maior (A4), e no modo quiosque não há janela para ajustar a escala.
 * @returns {Promise<void>}
 */
async function ajustarFolhaDaSenha() {
  const senha = /** @type {HTMLElement} */ (document.querySelector('.impressao'));
  await Promise.all([...senha.querySelectorAll('img')].map((imagem) => imagem.decode().catch(() => undefined)));
  senha.classList.add('medindo');
  const { height } = senha.getBoundingClientRect();
  senha.classList.remove('medindo');
  const largura = document.body.classList.contains('papel-58') ? 58 : 80;
  const altura = Math.ceil(height * MM_POR_PIXEL) + FOLGA_MM;
  let folha = document.getElementById('folha-da-senha');
  if (!folha) {
    folha = document.createElement('style');
    folha.id = 'folha-da-senha';
    document.head.append(folha);
  }
  folha.textContent = `@page { size: ${largura}mm ${altura}mm; margin: 0; }`;
}

/**
 * Comprovante para impressora térmica de 80 mm, só em preto (o logo já está carregado no HTML).
 * @param {{ codigo: string, prioridade: number, tipo_nome?: string | null, a_frente: number, acompanhar?: AcompanhamentoDaSenha | null }} senha
 * @param {string} nomeDaClinica
 * @returns {Promise<void>}
 */
export async function imprimirSenha(senha, nomeDaClinica) {
  const agora = new Date();
  const quando = `${agora.toLocaleDateString('pt-BR')} · ${agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
  elementoDoTotem('#impressao').innerHTML = `
    <div class="i-clinica">${escaparHtml(nomeDaClinica)}</div>
    <div class="i-rotulo">SUA SENHA</div>
    <div class="i-codigo${senha.codigo.length > 4 ? ' longo' : ''}">${escaparHtml(senha.codigo)}</div>
    <div class="i-tipo">${escaparHtml(tipoDoAtendimento(senha))}</div>
    <div class="i-frente">${pessoasAFrente(senha.a_frente)}</div>
    ${qrImpresso(senha.acompanhar)}
    <div class="i-corte"></div>
    <div class="i-rodape">Acompanhe a chamada na TV.</div>
    <div class="i-data">${quando}</div>`;
  // a Lexend do código precisa estar carregada antes de medir a altura do papel e imprimir
  await document.fonts.load('700 1em Lexend').catch(() => []);
  await ajustarFolhaDaSenha();
  window.print();
}
