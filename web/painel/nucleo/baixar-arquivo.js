import { tokenDaSessao } from '../../shared/cliente-da-api.js';

/**
 * Arquivos da API vêm com o token no cabeçalho: um link comum não levaria o login. Baixa e entrega ao navegador.
 * @param {string} caminho com o prefixo /api
 * @param {string} nomeDoArquivo
 * @returns {Promise<void>}
 */
export async function baixarArquivoDaApi(caminho, nomeDoArquivo) {
  const resposta = await fetch(caminho, { headers: { Authorization: `Bearer ${tokenDaSessao.ler()}` } });
  if (!resposta.ok) throw new Error(`Não foi possível baixar ${nomeDoArquivo} (erro ${resposta.status}).`);
  const endereco = URL.createObjectURL(await resposta.blob());
  const link = Object.assign(document.createElement('a'), { href: endereco, download: nomeDoArquivo });
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(endereco), 60_000);
}
