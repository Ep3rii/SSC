// Um "GitHub" local para os testes do "Atualizar agora": a última versão, os instaladores dela e o manifesto com o
// SHA-256 de cada um, assinado por uma chave de teste (a de verdade fica com o titular). O teste nunca sai para a internet.
const crypto = require('node:crypto');
const http = require('node:http');

/** Os Termos da versão publicada, como o TERMOS-DE-LICENCA.md: a linha da versão é a que o SSC lê. */
const TERMOS_DE_TESTE = '# Termos de Licença de Uso do SSC\n\nVersão dos termos: 9.9, de dezembro de 2026\n\n## 1. Definições\n\nTexto dos termos de teste.\n';

/** Instaladores das duas edições, para Windows e Linux x64 (os sistemas dos testes). */
const nomesDosInstaladores = (versao) => ['SSC-Instalador-Windows', 'SSC-Linux-x64'].flatMap((base) => ['AT', 'MN']
  .map((edicao) => `${base}-${versao}-${edicao}.${base.includes('Windows') ? 'exe' : 'run'}`));

/**
 * @param {{ porta: number, versao: string, instalador: Buffer }} opcoes versao sem o "v" (ex.: 99.0.0)
 * @returns {{ endereco: string, chavePublica: string, estado: { versao: string, assinada: boolean, termos: string | null, termosAdulterados: boolean },
 *   iniciar: () => Promise<void>, parar: () => Promise<void> }}
 *   estado: o teste muda a versão publicada, tira a assinatura, muda os Termos da versão (null: versão sem Termos publicados)
 *   ou serve Termos diferentes dos assinados
 */
function criarGithubFalso({ porta, versao, instalador }) {
  const endereco = `http://127.0.0.1:${porta}`;
  const chaves = crypto.generateKeyPairSync('ed25519');
  const estado = { versao, assinada: true, termos: /** @type {string | null} */ (TERMOS_DE_TESTE), termosAdulterados: false };
  /** @returns {Record<string, Buffer>} nome → conteúdo dos anexos da versão publicada */
  const anexos = () => {
    const nomes = nomesDosInstaladores(estado.versao);
    const sha256 = crypto.createHash('sha256').update(instalador).digest('hex');
    const termos = estado.termos === null ? {} : { [`SSC-${estado.versao}-TERMOS-DE-LICENCA.md`]: Buffer.from(estado.termos) };
    const linhasDosTermos = Object.entries(termos).map(([nome, conteudo]) => `${crypto.createHash('sha256').update(conteudo).digest('hex')}  ${nome}\n`);
    const manifesto = Buffer.from([...nomes.map((nome) => `${sha256}  ${nome}\n`), ...linhasDosTermos].join(''));
    // depois de assinar, o conteúdo servido muda: simula Termos trocados no caminho
    const servidos = estado.termosAdulterados ? Object.fromEntries(Object.keys(termos).map((nome) => [nome, Buffer.from('Versão dos termos: 0.1, trocados')])) : termos;
    const assinados = estado.assinada ? {
      [`SSC-${estado.versao}-SHA256SUMS.txt`]: manifesto,
      [`SSC-${estado.versao}-SHA256SUMS.txt.sig`]: Buffer.from(crypto.sign(null, manifesto, chaves.privateKey).toString('base64')),
    } : {};
    return { ...Object.fromEntries(nomes.map((nome) => [nome, instalador])), ...servidos, ...assinados };
  };
  const servidor = http.createServer((pedido, resposta) => {
    if (pedido.url?.startsWith('/download/')) {
      const conteudo = anexos()[pedido.url.slice('/download/'.length)];
      resposta.statusCode = conteudo ? 200 : 404;
      resposta.end(conteudo);
      return;
    }
    resposta.setHeader('Content-Type', 'application/json');
    resposta.end(JSON.stringify({
      tag_name: `v${estado.versao}`, html_url: `https://github.com/Ep3rii/SSC/releases/tag/v${estado.versao}`, published_at: '2026-12-20T15:00:00Z',
      body: `## Novidades\n- Item da ${estado.versao}`,
      assets: Object.entries(anexos()).map(([name, conteudo]) => ({ name, browser_download_url: `${endereco}/download/${name}`, size: conteudo.length })),
    }));
  });
  return {
    endereco, estado, chavePublica: chaves.publicKey.export({ type: 'spki', format: 'pem' }).toString(),
    iniciar: () => new Promise((pronto) => { servidor.listen(porta, '127.0.0.1', () => pronto()); }),
    parar: () => new Promise((pronto) => { servidor.close(() => pronto()); }),
  };
}

module.exports = { criarGithubFalso };
