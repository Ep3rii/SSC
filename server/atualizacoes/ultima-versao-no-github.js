/** @import { ArquivoDaVersao, UltimaVersaoPublicada } from '../tipos' */

/** Uma consulta sem login: o GitHub permite 60 por hora por IP, e o SSC faz uma a cada 12 horas. */
const TEMPO_LIMITE_MS = 10_000;
/** As notas vão para o painel: o bastante para a lista de novidades, sem textos gigantes. */
const TAMANHO_MAXIMO_DAS_NOVIDADES = 4000;

/** @typedef {{ name?: string, browser_download_url?: string, size?: number, digest?: string | null }} AnexoDoGitHub */

/** @param {AnexoDoGitHub} anexo @returns {ArquivoDaVersao} */
const arquivoDoAnexo = ({ name, browser_download_url: endereco, size, digest }) => ({
  nome: String(name), endereco: String(endereco), tamanho: Number.isInteger(size) ? Number(size) : null,
  // o GitHub informa "sha256:<hex>" nos anexos; sem ele, a conferência fica só pelo tamanho
  sha256: /^sha256:([0-9a-f]+)$/i.exec(String(digest ?? ''))?.[1].toLowerCase() ?? null,
});

/**
 * @param {{ tag_name?: string, html_url?: string, published_at?: string, body?: string, assets?: AnexoDoGitHub[] }} release resposta de /releases/latest
 * @returns {UltimaVersaoPublicada}
 */
function lerUltimaVersaoDoGitHub(release) {
  if (!release?.tag_name || !release.html_url) throw new Error('Resposta do GitHub sem a versão (tag_name) ou o endereço (html_url).');
  return {
    versao: release.tag_name.replace(/^v/, ''),
    pagina: release.html_url,
    publicadaEm: release.published_at ?? null,
    novidades: String(release.body ?? '').slice(0, TAMANHO_MAXIMO_DAS_NOVIDADES),
    arquivos: (release.assets ?? []).filter(({ name, browser_download_url: endereco }) => name && endereco).map(arquivoDoAnexo),
  };
}

/**
 * Nada da clínica vai junto: só um GET anônimo, com um identificador genérico do programa.
 * @param {string} endereco ex.: https://api.github.com/repos/Ep3rii/SSC/releases/latest
 * @param {typeof fetch} buscar
 * @returns {() => Promise<UltimaVersaoPublicada>}
 */
function criarConsultaAoGitHub(endereco, buscar) {
  return async () => {
    const resposta = await buscar(endereco, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'SSC-verificador-de-atualizacao' }, signal: AbortSignal.timeout(TEMPO_LIMITE_MS),
    });
    if (!resposta.ok) throw new Error(`O GitHub respondeu ${resposta.status} ao consultar a última versão.`);
    return lerUltimaVersaoDoGitHub(await resposta.json());
  };
}

module.exports = { criarConsultaAoGitHub, lerUltimaVersaoDoGitHub };
