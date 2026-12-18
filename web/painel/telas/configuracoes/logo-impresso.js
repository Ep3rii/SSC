// O logo da senha impressa pelo programa do computador, pelo app do tablet e pela térmica de rede: só o navegador lê
// todos os formatos de logo (PNG, JPEG, WebP e SVG), então o painel o desenha em pontos pretos e brancos e manda ao
// servidor (server/aparencia/logo-impresso.js). Roda ao abrir as Configurações e quando um logo muda; se já está pronto,
// não faz nada.
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { registrarErroNoConsole } from '../../../shared/erros-no-console.js';

/** @typedef {{ fonte: string, pronto: boolean, larguraMaxima: number, alturaMaxima: number }} SituacaoDoLogoImpresso */

/** Abaixo disso é papel: a margem em branco do logo é recortada. */
const QUASE_BRANCO = 235;
/** Um pouco mais de contraste, como a senha impressa pelo navegador (totem.css: contrast(1.2)). */
const CONTRASTE = 1.2;

/** @param {string} endereco @returns {Promise<HTMLImageElement>} */
async function carregarImagem(endereco) {
  const imagem = new Image();
  imagem.src = endereco;
  await imagem.decode();
  return imagem;
}

/** @param {number} largura @param {number} altura @returns {CanvasRenderingContext2D} uma tela branca */
function telaBranca(largura, altura) {
  const tela = Object.assign(document.createElement('canvas'), { width: largura, height: altura });
  const contexto = /** @type {CanvasRenderingContext2D} */ (tela.getContext('2d', { willReadFrequently: true }));
  contexto.fillStyle = '#fff';
  contexto.fillRect(0, 0, largura, altura);
  return contexto;
}

/** @param {Uint8ClampedArray} rgba @returns {Float32Array} o cinza de cada ponto (0 preto, 255 branco), já com o contraste */
function cinzas(rgba) {
  const saida = new Float32Array(rgba.length / 4);
  for (let ponto = 0; ponto < saida.length; ponto += 1) {
    const luz = rgba[ponto * 4] * 0.299 + rgba[ponto * 4 + 1] * 0.587 + rgba[ponto * 4 + 2] * 0.114;
    saida[ponto] = Math.min(255, Math.max(0, (luz - 128) * CONTRASTE + 128));
  }
  return saida;
}

/**
 * Onde o logo está de verdade, sem a margem em branco (muitos logos vêm com sobra em volta).
 * @param {Float32Array} cinza @param {number} largura @returns {{ x: number, y: number, largura: number, altura: number } | null}
 */
function areaDoLogo(cinza, largura) {
  let [esquerda, topo, direita, base] = [Infinity, Infinity, -1, -1];
  cinza.forEach((valor, ponto) => {
    if (valor >= QUASE_BRANCO) return;
    const [x, y] = [ponto % largura, Math.floor(ponto / largura)];
    [esquerda, topo, direita, base] = [Math.min(esquerda, x), Math.min(topo, y), Math.max(direita, x), Math.max(base, y)];
  });
  return direita < 0 ? null : { x: esquerda, y: topo, largura: direita - esquerda + 1, altura: base - topo + 1 };
}

/**
 * Preto ou branco por pontilhado (Floyd-Steinberg): os tons de um logo colorido viram pontos, como na impressão pelo
 * navegador, e nada some. @param {Float32Array} cinza @param {number} largura @param {number} altura @returns {Uint8Array} 1 = preto
 */
function pontilhar(cinza, largura, altura) {
  const pretos = new Uint8Array(largura * altura);
  /** @param {number} x @param {number} y @param {number} parte */
  const espalhar = (x, y, parte) => { if (x >= 0 && x < largura && y < altura) cinza[y * largura + x] += parte; };
  for (let ponto = 0; ponto < pretos.length; ponto += 1) {
    const [x, y] = [ponto % largura, Math.floor(ponto / largura)];
    const preto = cinza[ponto] < 128;
    pretos[ponto] = preto ? 1 : 0;
    const erro = cinza[ponto] - (preto ? 0 : 255);
    espalhar(x + 1, y, (erro * 7) / 16);
    espalhar(x - 1, y + 1, (erro * 3) / 16);
    espalhar(x, y + 1, (erro * 5) / 16);
    espalhar(x + 1, y + 1, erro / 16);
  }
  return pretos;
}

/** @param {Uint8Array} pretos @param {number} largura @param {number} altura @returns {string} base64, 8 pontos por byte, o primeiro no bit mais alto */
function empacotar(pretos, largura, altura) {
  const bytesPorLinha = Math.ceil(largura / 8);
  const bytes = new Uint8Array(bytesPorLinha * altura);
  pretos.forEach((preto, ponto) => {
    if (preto) bytes[Math.floor(ponto / largura) * bytesPorLinha + ((ponto % largura) >> 3)] |= 0x80 >> (ponto % largura & 7);
  });
  return btoa(String.fromCharCode(...bytes));
}

/**
 * Desenha grande, recorta a margem e reduz para a caixa da senha impressa (largura e altura máximas, em pontos).
 * @param {HTMLImageElement} imagem @param {SituacaoDoLogoImpresso} situacao
 * @returns {{ largura: number, altura: number, pontos: string } | null} null se o logo for todo branco
 */
function pontosDoLogo(imagem, situacao) {
  const [naturalX, naturalY] = [imagem.naturalWidth || 300, imagem.naturalHeight || 100];
  const escalaGrande = Math.min(4000 / naturalX, 800 / naturalY);
  const [grandeX, grandeY] = [Math.max(1, Math.round(naturalX * escalaGrande)), Math.max(1, Math.round(naturalY * escalaGrande))];
  const grande = telaBranca(grandeX, grandeY);
  grande.drawImage(imagem, 0, 0, grandeX, grandeY);
  const area = areaDoLogo(cinzas(grande.getImageData(0, 0, grandeX, grandeY).data), grandeX);
  if (!area) return null;
  const escala = Math.min(situacao.larguraMaxima / area.largura, situacao.alturaMaxima / area.altura);
  const [largura, altura] = [Math.max(1, Math.round(area.largura * escala)), Math.max(1, Math.round(area.altura * escala))];
  const final = telaBranca(largura, altura);
  final.drawImage(grande.canvas, area.x, area.y, area.largura, area.altura, 0, 0, largura, altura);
  return { largura, altura, pontos: empacotar(pontilhar(cinzas(final.getImageData(0, 0, largura, altura).data), largura, altura), largura, altura) };
}

/** @returns {Promise<void>} */
async function preparar() {
  /** @type {SituacaoDoLogoImpresso} */
  const situacao = await chamarApi('/admin/aparencia/logo-impresso');
  if (situacao.pronto) return;
  const pontos = pontosDoLogo(await carregarImagem(situacao.fonte), situacao);
  if (pontos) await chamarApi('/admin/aparencia/logo-impresso', { metodo: 'PUT', corpo: { fonte: situacao.fonte, ...pontos } });
}

/** Uma falha aqui não atrapalha as Configurações: a senha só sai sem o logo. @returns {void} */
export function prepararLogoImpresso() {
  preparar().catch((erro) => registrarErroNoConsole('logo_impresso_falhou', erro));
}
