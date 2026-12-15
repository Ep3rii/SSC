/** @import { Router as TipoRouter } from 'express' */
/** @import { Componentes } from '../aplicacao/compor-componentes' */
const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const { escaparHtml } = require('../comum/escapar-html');
const { textoEmHtml } = require('./texto-em-html');

const TITULAR = 'Euzébio Pereira da Silva Filho';
/** @type {Record<string, string>} */
const NOME_DO_SISTEMA = { win32: 'Windows', linux: 'Linux', darwin: 'macOS' };

/** Páginas do "Sobre o SSC": o arquivo de cada uma, na pasta do aplicativo. */
const DOCUMENTOS = {
  termos: { titulo: 'Termos de Licença de Uso', arquivo: 'TERMOS-DE-LICENCA.md' },
  privacidade: { titulo: 'Privacidade e LGPD', arquivo: path.join('docs', 'PRIVACIDADE-LGPD.md') },
};
/** Gerado pelo empacotamento: só existe nos pacotes de instalação. */
const ARQUIVO_DE_TERCEIROS = 'THIRD-PARTY-NOTICES.txt';

/** @param {string} titulo @param {string} conteudo HTML já seguro @returns {string} */
const paginaDoDocumento = (titulo, conteudo) => `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escaparHtml(titulo)} · SSC</title>
  <link rel="icon" href="/shared/marca/ssc-simbolo-cor.svg">
  <link rel="stylesheet" href="/shared/base.css">
  <link rel="stylesheet" href="/aparencia.css">
  <link rel="stylesheet" href="/shared/documento.css">
  <script type="module" src="/shared/documento.js"></script>
</head>
<body class="documento">
  <header class="topo-do-documento"><img src="/shared/marca/ssc-logo-horizontal-cor.svg" alt="SSC" class="logo-do-documento"></header>
  <main class="texto-do-documento">
${conteudo}
  </main>
  <footer class="rodape-do-documento">SSC — Sistema de Senhas de Consultórios/Clínicas · © 2026 ${TITULAR}. Todos os direitos reservados.</footer>
</body>
</html>`;

/** @param {string} pasta @param {string} arquivo @returns {string | null} */
function lerSeExistir(pasta, arquivo) {
  const caminho = path.join(pasta, arquivo);
  return fs.existsSync(caminho) ? fs.readFileSync(caminho, 'utf8') : null;
}

/** @param {Componentes} componentes @returns {TipoRouter} */
function criarRotasDoSobre({ ambiente, controleDeAcesso }) {
  const rotas = express.Router();
  /** @param {import('express').Response} resposta @param {string} titulo @param {string} conteudo */
  const responder = (resposta, titulo, conteudo) => resposta.type('html').set('Cache-Control', 'no-cache').send(paginaDoDocumento(titulo, conteudo));

  // públicas: a clínica deve poder ler os Termos e a política de privacidade sem entrar no painel
  for (const [pagina, { titulo, arquivo }] of Object.entries(DOCUMENTOS)) {
    rotas.get(`/sobre/${pagina}`, (requisicao, resposta) => {
      const texto = lerSeExistir(ambiente.pastaDoAplicativo, arquivo);
      responder(resposta, titulo, texto === null ? `<h1>${escaparHtml(titulo)}</h1><p>Documento não encontrado nesta instalação.</p>` : textoEmHtml(texto));
    });
  }

  rotas.get('/sobre/terceiros', (requisicao, resposta) => {
    const texto = lerSeExistir(ambiente.pastaDoAplicativo, ARQUIVO_DE_TERCEIROS);
    const conteudo = texto === null
      ? '<p>A lista dos componentes de código aberto e das suas licenças acompanha os instaladores do SSC.</p>'
      : `<pre class="texto-corrido">${escaparHtml(texto)}</pre>`;
    responder(resposta, 'Componentes de terceiros', `<h1>Componentes de terceiros</h1>\n${conteudo}`);
  });

  rotas.get('/api/sobre', controleDeAcesso.exigirPerfil(), (requisicao, resposta) => {
    resposta.json({ versao: ambiente.versao, edicao: ambiente.edicao, sistema: NOME_DO_SISTEMA[ambiente.sistema] ?? ambiente.sistema, titular: TITULAR });
  });

  return rotas;
}

module.exports = { criarRotasDoSobre };
