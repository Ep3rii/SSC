const DURACAO_DO_AVISO_MS = 3500;
const DURACAO_COM_ACAO_MS = 8000;
/** @type {ReturnType<typeof setTimeout> | undefined} */
let temporizadorDoAviso;

/**
 * Um aviso por vez, no canto da tela. Com ação (ex.: "Desfazer"), fica mais tempo. O de erro fica até ser fechado (ou
 * trocado por outro): em 3,5 s a recepção nem sempre conseguia ler o motivo.
 * @param {string} mensagem
 * @param {'' | 'ok' | 'erro'} [tipo]
 * @param {{ rotulo: string, aoClicar: () => void } | null} [acao]
 * @returns {void}
 */
export function mostrarAviso(mensagem, tipo = '', acao = null) {
  document.querySelector('.aviso')?.remove();
  clearTimeout(temporizadorDoAviso);
  const aviso = document.createElement('div');
  aviso.className = `aviso ${tipo}`;
  anunciar(mensagem, tipo === 'erro');
  const texto = document.createElement('span');
  texto.textContent = mensagem;
  aviso.appendChild(texto);
  if (acao) aviso.appendChild(criarBotaoDoAviso(aviso, acao));
  if (tipo === 'erro') aviso.appendChild(criarBotaoDoAviso(aviso, { rotulo: '✕', aoClicar: () => {}, classe: 'aviso-fechar', descricao: 'Fechar o aviso' }));
  document.body.appendChild(aviso);
  if (tipo !== 'erro') manterEnquantoEmUso(aviso, acao ? DURACAO_COM_ACAO_MS : DURACAO_DO_AVISO_MS);
}

/**
 * O aviso some sozinho, mas não com o mouse ou o foco do teclado em cima: quem está indo ao "Desfazer" não o perde
 * no caminho (WCAG 2.2.1).
 * @param {HTMLElement} aviso @param {number} duracaoMs @returns {void}
 */
function manterEnquantoEmUso(aviso, duracaoMs) {
  const contar = () => {
    clearTimeout(temporizadorDoAviso);
    temporizadorDoAviso = setTimeout(() => aviso.remove(), duracaoMs);
  };
  const pausar = () => clearTimeout(temporizadorDoAviso);
  aviso.addEventListener('mouseenter', pausar);
  aviso.addEventListener('focusin', pausar);
  aviso.addEventListener('mouseleave', contar);
  aviso.addEventListener('focusout', contar);
  contar();
}

/**
 * Regiões vivas fixas e invisíveis: o leitor de tela anuncia o texto que muda dentro delas. Um aviso criado já com
 * o texto, como era antes, muitas vezes passava em silêncio.
 * @param {string} mensagem @param {boolean} urgente erro (assertive) ou informação (polite) @returns {void}
 */
function anunciar(mensagem, urgente) {
  const alvo = regiaoViva(urgente);
  // esvaziar e preencher em seguida: a mesma mensagem duas vezes também é anunciada
  alvo.textContent = '';
  setTimeout(() => { alvo.textContent = mensagem; }, 50);
}

/** @param {boolean} urgente @returns {HTMLElement} a região já na página (criada uma vez) */
function regiaoViva(urgente) {
  const id = urgente ? 'anuncio-urgente' : 'anuncio-educado';
  const existente = document.getElementById(id);
  if (existente) return existente;
  const regiao = Object.assign(document.createElement('div'), { id, className: 'sr-only' });
  regiao.setAttribute('aria-live', urgente ? 'assertive' : 'polite');
  regiao.setAttribute('aria-atomic', 'true');
  document.body.appendChild(regiao);
  return regiao;
}

// as regiões entram na página já no carregamento: uma região criada junto com o texto costuma não ser anunciada
if (globalThis.document?.body) [false, true].forEach(regiaoViva);

/**
 * @param {HTMLElement} aviso @param {{ rotulo: string, aoClicar: () => void, classe?: string, descricao?: string }} acao
 * @returns {HTMLButtonElement}
 */
function criarBotaoDoAviso(aviso, { rotulo, aoClicar, classe = 'aviso-acao', descricao }) {
  const botao = document.createElement('button');
  botao.type = 'button';
  botao.className = classe;
  botao.textContent = rotulo;
  if (descricao) botao.setAttribute('aria-label', descricao);
  botao.addEventListener('click', () => {
    aviso.remove();
    clearTimeout(temporizadorDoAviso);
    aoClicar();
  });
  return botao;
}
