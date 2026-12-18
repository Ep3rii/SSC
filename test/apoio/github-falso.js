// Um "GitHub" local para os testes do "Atualizar agora": a última versão, os instaladores dela e o manifesto com o
// SHA-256 de cada um, assinado por uma chave de teste (a de verdade fica com o titular). O teste nunca sai para a internet.
const crypto = require('node:crypto');
const http = require('node:http');

/** Instaladores das duas edições, para Windows e Linux x64 (os sistemas dos testes). */
const nomesDosInstaladores = (versao) => ['SSC-Instalador-Windows', 'SSC-Linux-x64'].flatMap((base) => ['AT', 'MN']
  .map((edicao) => `${base}-${versao}-${edicao}.${base.includes('Windows') ? 'exe' : 'run'}`));

/**
 * @param {{ porta: number, versao: string, instalador: Buffer }} opcoes versao sem o "v" (ex.: 99.0.0)
 * @returns {{ endereco: string, chavePublica: string, estado: { versao: string, assinada: boolean },
 *   iniciar: () => Promise<void>, parar: () => Promise<void> }}
 *   estado: o teste muda a versão publicada ou tira a assinatura
 */
function criarGithubFalso({ porta, versao, instalador }) {
  const endereco = `http://127.0.0.1:${porta}`;
  const chaves = crypto.generateKeyPairSync('ed25519');
  const estado = { versao, assinada: true };
  /** @returns {Record<string, Buffer>} nome → conteúdo dos anexos da versão publicada */
  const anexos = () => {
    const nomes = nomesDosInstaladores(estado.versao);
    const sha256 = crypto.createHash('sha256').update(instalador).digest('hex');
    const manifesto = Buffer.from(nomes.map((nome) => `${sha256}  ${nome}\n`).join(''));
    const assinados = estado.assinada ? {
      [`SSC-${estado.versao}-SHA256SUMS.txt`]: manifesto,
      [`SSC-${estado.versao}-SHA256SUMS.txt.sig`]: Buffer.from(crypto.sign(null, manifesto, chaves.privateKey).toString('base64')),
    } : {};
    return { ...Object.fromEntries(nomes.map((nome) => [nome, instalador])), ...assinados };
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
