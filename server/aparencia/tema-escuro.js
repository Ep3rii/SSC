// Modo escuro a partir das três cores da paleta: fundo, superfície e bordas são quase pretos puxando para a
// primária; textos e as cores de destaque usadas como texto são clareados até a leitura ficar garantida.
const { BRANCO, ajustarAteContraste, contraste, misturar } = require('./cores-acessiveis');

// WCAG 2.1: texto comum 4,5:1, títulos 7:1 (AAA, conforto em tela escura), contornos de campos 3:1
const TEXTO = 4.5;
/** Texto pequeno e em negrito sobre o tom de um selo: mais folga que o mínimo, para ler de longe. */
const TEXTO_NO_SELO = 6;
const TITULO = 7;
const CONTORNO = 3;
/** Cores de estado (erro e alerta) iguais às do base.css. */
const PERIGO = '#C62828';
const ALERTA = '#B45309';
/** Quanto do fundo escuro entra no tom "claro" de cada cor (selos, seleções, faixas). */
const PESO_DO_TOM = 0.78;

/** @param {string} cor @param {string} superficie @returns {{ tom: string, texto: string }} fundo de selo escuro e o texto legível sobre ele */
function tomETexto(cor, superficie) {
  const tom = misturar(cor, superficie, PESO_DO_TOM);
  return { tom, texto: ajustarAteContraste(cor, tom, TEXTO_NO_SELO, 'clarear') };
}

/**
 * @param {{ principal: string, destaque: string, terciaria: string }} cores já legíveis no modo claro
 * @returns {Record<string, string>} variáveis do modo escuro
 */
function gerarTonsEscuros({ principal, destaque, terciaria }) {
  const nevoa = misturar(principal, '#0D0F12', 0.85);
  const superficie = misturar(principal, '#181B20', 0.82);
  const [verde, azul, perigo, alerta] = [destaque, terciaria, PERIGO, ALERTA].map((cor) => tomETexto(cor, superficie));
  // o texto secundário aparece também sobre os tons de seleção (a próxima da fila, a opção escolhida): vale o mais claro
  const tomMaisClaro = [verde.tom, azul.tom, perigo.tom, alerta.tom, superficie]
    .reduce((claro, tom) => (contraste(tom, BRANCO) < contraste(claro, BRANCO) ? tom : claro));
  return {
    '--nevoa': nevoa,
    '--superficie': superficie,
    '--borda': misturar(principal, '#30343B', 0.75),
    '--borda-campo': ajustarAteContraste(misturar(principal, '#5C626B', 0.75), superficie, CONTORNO, 'clarear'),
    '--texto-forte': ajustarAteContraste(misturar(principal, BRANCO, 0.9), nevoa, TITULO, 'clarear'),
    '--cinza': ajustarAteContraste(misturar(principal, '#A3A9B1', 0.8), tomMaisClaro, TEXTO, 'clarear'),
    // o anel de foco do teclado e os marcadores na primária: sem isso, o azul do modo claro ficava em 2,9:1 e a primária some
    '--foco': ajustarAteContraste(terciaria, superficie, CONTORNO, 'clarear'),
    '--marinho-na-tela': ajustarAteContraste(principal, superficie, CONTORNO, 'clarear'),
    '--verde-claro': verde.tom,
    '--verde-texto-claro': verde.texto,
    '--verde-na-tela': ajustarAteContraste(destaque, superficie, TEXTO, 'clarear'),
    '--azul-claro': azul.tom,
    '--azul-na-tela': azul.texto,
    '--perigo-claro': perigo.tom,
    '--perigo-na-tela': perigo.texto,
    '--alerta-claro': alerta.tom,
    '--alerta-na-tela': alerta.texto,
    '--grafico-recepcao': ajustarAteContraste(misturar(principal, BRANCO, 0.55), superficie, CONTORNO, 'clarear'),
    '--sombra': '0 1px 2px rgba(0, 0, 0, .35), 0 6px 20px rgba(0, 0, 0, .3)',
  };
}

module.exports = { gerarTonsEscuros };
