const DURACAO_DO_AVISO_MS = 3500;
const DURACAO_COM_ACAO_MS = 8000;
/** @type {ReturnType<typeof setTimeout> | undefined} */
let temporizadorDoAviso;

/**
 * Um aviso por vez, no canto da tela. Com ação (ex.: "Desfazer"), fica mais tempo.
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
  document.body.appendChild(aviso);
  temporizadorDoAviso = setTimeout(() => aviso.remove(), acao ? DURACAO_COM_ACAO_MS : DURACAO_DO_AVISO_MS);
}

/** @param {HTMLElement} aviso @param {{ rotulo: string, aoClicar: () => void }} acao @returns {HTMLButtonElement} */
function criarBotaoDoAviso(aviso, { rotulo, aoClicar }) {
  const botao = document.createElement('button');
  botao.type = 'button';
  botao.className = 'aviso-acao';
  botao.textContent = rotulo;
  botao.addEventListener('click', () => {
    aviso.remove();
    clearTimeout(temporizadorDoAviso);
    aoClicar();
  });
  return botao;
}
