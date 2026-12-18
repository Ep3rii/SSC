// O código da senha impressa na Lexend, a mesma letra da TV: na letra da impressora o 1 parece I e o zero é o O.
// O servidor desenha o código em pontos pretos e brancos a partir dos contornos da fonte (contornos-da-lexend.json,
// gerado por scripts/fontes/gerar-contornos-da-lexend.mjs), e a impressão o leva como imagem, igual ao logo.
/** @type {{ unidadesPorEm: number, glifos: Record<string, { avanco: number, contornos: number[][] }> }} */
const CONTORNOS = require('./contornos-da-lexend.json');

/** Curvas viram retas: 8 trechos por curva bastam para letras de até ~20 mm a 12 pontos por mm. */
const TRECHOS_POR_CURVA = 8;
const MM_POR_PONTO_TIPOGRAFICO = 25.4 / 72;
/** O código na senha impressa (web/totem/totem.css: .i-codigo): curto (N001) e com prefixo de 2 letras (MM001), em pt. */
const PT_DO_CODIGO = { 80: { curto: 50, longo: 42 }, 58: { curto: 36, longo: 29 } };
/** Até onde o código pode ir: a área que a cabeça imprime (72 mm no papel de 80, 48 mm no de 58), com folga. */
const LARGURA_MAXIMA_DO_CODIGO_MM = { 80: 68, 58: 46 };

/** @typedef {{ x: number, y: number }} Ponto */
/** @typedef {{ largura: number, altura: number, pontos: string, larguraMm: number, alturaMm: number }} CodigoEmPontos */

/** @param {number} valor @returns {number} com duas casas */
const duasCasas = (valor) => Math.round(valor * 100) / 100;

/**
 * Um contorno TrueType (x, y, naCurva em lista plana) como polígono: entre dois pontos de controle seguidos há um
 * ponto na curva implícito, no meio deles; cada curva quadrática vira TRECHOS_POR_CURVA retas.
 * @param {number[]} plano @returns {Ponto[]}
 */
function poligonoDoContorno(plano) {
  /** @type {{ x: number, y: number, naCurva: boolean }[]} */
  const pontos = [];
  for (let p = 0; p < plano.length; p += 3) pontos.push({ x: plano[p], y: plano[p + 1], naCurva: plano[p + 2] === 1 });
  const completos = pontos.flatMap((ponto, p) => {
    const proximo = pontos[(p + 1) % pontos.length];
    return !ponto.naCurva && !proximo.naCurva ? [ponto, { x: (ponto.x + proximo.x) / 2, y: (ponto.y + proximo.y) / 2, naCurva: true }] : [ponto];
  });
  const inicio = completos.findIndex((ponto) => ponto.naCurva);
  const emOrdem = [...completos.slice(inicio), ...completos.slice(0, inicio)];
  /** @type {Ponto[]} */
  const poligono = [emOrdem[0]];
  for (let p = 1; p <= emOrdem.length; p += 1) {
    const atual = emOrdem[p % emOrdem.length];
    if (atual.naCurva) { poligono.push(atual); continue; }
    const [de, ate] = [/** @type {Ponto} */ (poligono.at(-1)), emOrdem[(p + 1) % emOrdem.length]];
    for (let t = 1; t <= TRECHOS_POR_CURVA; t += 1) {
      const u = t / TRECHOS_POR_CURVA;
      /** @param {'x' | 'y'} eixo */
      const naCurva = (eixo) => (1 - u) ** 2 * de[eixo] + 2 * (1 - u) * u * atual[eixo] + u ** 2 * ate[eixo];
      poligono.push({ x: naCurva('x'), y: naCurva('y') });
    }
    p += 1;
  }
  return poligono;
}

/**
 * Os polígonos do texto, já na escala dos pontos e com o y para baixo, encostados em (0, 0).
 * @param {string} codigo @param {number} escala pontos por unidade da fonte @returns {{ poligonos: Ponto[][], largura: number, altura: number }}
 */
function poligonosDoTexto(codigo, escala) {
  /** @type {Ponto[][]} */
  const poligonos = [];
  let avanco = 0;
  for (const caractere of codigo) {
    const glifo = CONTORNOS.glifos[caractere];
    for (const plano of glifo.contornos) poligonos.push(poligonoDoContorno(plano).map(({ x, y }) => ({ x: (avanco + x) * escala, y: -y * escala })));
    avanco += glifo.avanco;
  }
  const todos = poligonos.flat();
  const [menorX, menorY] = [Math.min(...todos.map(({ x }) => x)), Math.min(...todos.map(({ y }) => y))];
  const deslocados = poligonos.map((poligono) => poligono.map(({ x, y }) => ({ x: x - menorX, y: y - menorY })));
  const [maiorX, maiorY] = [Math.max(...todos.map(({ x }) => x)), Math.max(...todos.map(({ y }) => y))];
  return { poligonos: deslocados, largura: Math.ceil(maiorX - menorX), altura: Math.ceil(maiorY - menorY) };
}

/**
 * Preenche pelo centro de cada ponto, linha a linha, com a regra do giro diferente de zero (a do TrueType): os furos
 * do O, do 0 e do 8 ficam brancos porque o contorno de dentro gira ao contrário.
 * @param {Ponto[][]} poligonos @param {number} largura @param {number} altura
 * @returns {Buffer} linha a linha, 8 pontos por byte, o primeiro no bit mais alto, 1 = preto
 */
function preencher(poligonos, largura, altura) {
  const bytesPorLinha = Math.ceil(largura / 8);
  const saida = Buffer.alloc(bytesPorLinha * altura);
  const arestas = poligonos.flatMap((poligono) => poligono.map((de, p) => [de, poligono[(p + 1) % poligono.length]]));
  for (let linha = 0; linha < altura; linha += 1) {
    const y = linha + 0.5;
    const cruzamentos = arestas
      .filter(([de, ate]) => (de.y <= y && ate.y > y) || (ate.y <= y && de.y > y))
      .map(([de, ate]) => ({ x: de.x + ((y - de.y) * (ate.x - de.x)) / (ate.y - de.y), giro: ate.y > de.y ? 1 : -1 }))
      .sort((a, b) => a.x - b.x);
    let giro = 0;
    cruzamentos.forEach((cruzamento, c) => {
      giro += cruzamento.giro;
      if (giro === 0 || c + 1 >= cruzamentos.length) return;
      const ate = Math.min(largura, Math.ceil(cruzamentos[c + 1].x - 0.5));
      for (let x = Math.max(0, Math.ceil(cruzamento.x - 0.5)); x < ate; x += 1) saida[linha * bytesPorLinha + (x >> 3)] |= 0x80 >> (x & 7);
    });
  }
  return saida;
}

/**
 * O código desenhado na Lexend negrito, do tamanho que teria em texto (pt), sem sobras em volta.
 * @param {string} codigo ex.: N017 @param {{ pt: number, pontosPorMm: number, larguraMaximaMm: number }} medidas
 *   larguraMaximaMm: o código diminui até caber
 * @returns {CodigoEmPontos | null} null se algum caractere não estiver na fonte (aí a impressão usa o texto)
 */
function codigoEmLexend(codigo, { pt, pontosPorMm, larguraMaximaMm }) {
  if (!codigo || ![...codigo].every((caractere) => Object.hasOwn(CONTORNOS.glifos, caractere))) return null;
  let escala = (pt * MM_POR_PONTO_TIPOGRAFICO * pontosPorMm) / CONTORNOS.unidadesPorEm;
  const larguraNatural = poligonosDoTexto(codigo, escala).largura;
  if (larguraNatural > larguraMaximaMm * pontosPorMm) escala *= (larguraMaximaMm * pontosPorMm) / larguraNatural;
  const { poligonos, largura, altura } = poligonosDoTexto(codigo, escala);
  return {
    largura, altura, pontos: preencher(poligonos, largura, altura).toString('base64'),
    larguraMm: duasCasas(largura / pontosPorMm), alturaMm: duasCasas(altura / pontosPorMm),
  };
}

/** @param {string} codigo @param {58 | 80} largura do papel @returns {number} o tamanho do código em pt */
const ptDoCodigo = (codigo, largura) => PT_DO_CODIGO[largura][codigo.length > 4 ? 'longo' : 'curto'];

/**
 * O espaço acima e abaixo da imagem para ela ocupar o lugar do texto (a altura da linha nos programas: 1,2 vez a letra).
 * @param {number} pt @param {number} alturaMm da imagem @returns {number} em mm
 */
const folgaDoCodigoMm = (pt, alturaMm) => Math.max(1, Math.round(((pt * MM_POR_PONTO_TIPOGRAFICO * 1.2 - alturaMm) / 2) * 10) / 10);

module.exports = { LARGURA_MAXIMA_DO_CODIGO_MM, codigoEmLexend, folgaDoCodigoMm, ptDoCodigo };
