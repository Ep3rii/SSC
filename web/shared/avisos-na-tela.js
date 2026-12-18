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
  aviso.setAttribute('role', tipo === 'erro' ? 'alert' : 'status');
  const texto = document.createElement('span');
  texto.textContent = mensagem;
  aviso.appendChild(texto);
  if (acao) aviso.appendChild(criarBotaoDoAviso(aviso, acao));
  if (tipo === 'erro') aviso.appendChild(criarBotaoDoAviso(aviso, { rotulo: '✕', aoClicar: () => {}, classe: 'aviso-fechar', descricao: 'Fechar o aviso' }));
  document.body.appendChild(aviso);
  if (tipo !== 'erro') temporizadorDoAviso = setTimeout(() => aviso.remove(), acao ? DURACAO_COM_ACAO_MS : DURACAO_DO_AVISO_MS);
}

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
