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

/** @returns {Record<string, string>} */
function cabecalhosDaSessao() {
  const token = tokenDaSessao.ler();
  if (!token) return {};
  // o tempo sem uso é lido antes de o envio ser registrado
  const cabecalhos = { Authorization: `Bearer ${token}`, 'X-SSC-Ocioso': String(sinaisDeUso.segundosSemUso()) };
  sinaisDeUso.aoEnviarPedido();
  return cabecalhos;
}

/** @param {unknown} corpo @param {Blob | undefined} arquivo @returns {{ tipo?: string, conteudo?: BodyInit }} */
function conteudoDoPedido(corpo, arquivo) {
  if (arquivo) return { tipo: arquivo.type || 'application/octet-stream', conteudo: arquivo };
  return corpo === undefined ? {} : { tipo: 'application/json', conteudo: JSON.stringify(corpo) };
}

/**
 * @template [T=unknown]
 * @param {string} caminho sem o prefixo /api
 * @param {{ metodo?: string, corpo?: unknown, arquivo?: Blob, cabecalhos?: Record<string, string>, prazoMs?: number }} [opcoes]
 *   arquivo: enviado como está (ex.: o logo da clínica); cabecalhos: o que vai junto de um arquivo (ex.: a senha de uma cópia);
 *   prazoMs: desiste depois disso, como sem conexão (o totem não pode ficar preso esperando)
 * @returns {Promise<T>}
 */
export async function chamarApi(caminho, { metodo = 'GET', corpo, arquivo, cabecalhos: extras = {}, prazoMs } = {}) {
  const { tipo, conteudo: enviado } = conteudoDoPedido(corpo, arquivo);
  const cabecalhos = { ...cabecalhosDaSessao(), ...(tipo ? { 'Content-Type': tipo } : {}), ...extras };
  const signal = prazoMs ? AbortSignal.timeout(prazoMs) : undefined;
  const resposta = await fetch(`/api${caminho}`, { method: metodo, headers: cabecalhos, body: enviado, signal })
    .catch(() => { throw new ErroApi(0, 'Sem conexão com o servidor.'); });
  const conteudo = await resposta.json().catch(() => ({}));
  if (!resposta.ok) throw new ErroApi(resposta.status, conteudo.erro || `O servidor não respondeu como esperado (erro ${resposta.status}). Tente de novo.`, conteudo.codigo);
  return conteudo;
}
