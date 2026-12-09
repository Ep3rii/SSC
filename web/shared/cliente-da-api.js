import { ErroApi } from './erro-api.js';

// O login vale só enquanto o navegador (ou o app) estiver aberto: fechou, pede a senha de novo.
const CHAVE_DO_TOKEN = 'ssc_token';

export const tokenDaSessao = {
  /** @returns {string | null} */
  ler: () => sessionStorage.getItem(CHAVE_DO_TOKEN),
  /** @param {string} token @returns {void} */
  guardar: (token) => sessionStorage.setItem(CHAVE_DO_TOKEN, token),
  /** @returns {void} */
  apagar: () => sessionStorage.removeItem(CHAVE_DO_TOKEN),
};

/** Até a v2.4 o login ficava guardado por 7 dias. @returns {void} */
export function apagarLoginGuardadoPorVersaoAntiga() {
  localStorage.removeItem(CHAVE_DO_TOKEN);
}

/**
 * O painel informa ao servidor há quanto tempo não há teclado, mouse ou toque:
 * atualizações automáticas da tela não contam como uso.
 */
export const sinaisDeUso = {
  /** @type {() => number} */
  segundosSemUso: () => 0,
  /** @type {() => void} */
  aoEnviarPedido: () => {},
};

/**
 * @template [T=unknown]
 * @param {string} caminho sem o prefixo /api
 * @param {{ metodo?: string, corpo?: unknown }} [opcoes]
 * @returns {Promise<T>}
 */
export async function chamarApi(caminho, { metodo = 'GET', corpo } = {}) {
  /** @type {Record<string, string>} */
  const cabecalhos = {};
  const token = tokenDaSessao.ler();
  if (token) {
    cabecalhos.Authorization = `Bearer ${token}`;
    cabecalhos['X-SSC-Ocioso'] = String(sinaisDeUso.segundosSemUso());
    sinaisDeUso.aoEnviarPedido();
  }
  if (corpo !== undefined) cabecalhos['Content-Type'] = 'application/json';
  const resposta = await fetch(`/api${caminho}`, { method: metodo, headers: cabecalhos, body: corpo === undefined ? undefined : JSON.stringify(corpo) })
    .catch(() => { throw new ErroApi(0, 'Sem conexão com o servidor.'); });
  const conteudo = await resposta.json().catch(() => ({}));
  if (!resposta.ok) throw new ErroApi(resposta.status, conteudo.erro || `Erro ${resposta.status}`, conteudo.codigo);
  return conteudo;
}
