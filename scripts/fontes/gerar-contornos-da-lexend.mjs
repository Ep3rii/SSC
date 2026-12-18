// Gera server/impressoras/contornos-da-lexend.json: o contorno das letras A-Z e dos números da Lexend 700, que o
// servidor usa para desenhar o código da senha impressa na mesma letra da TV (codigo-em-lexend.js). Rodar só se a
// fonte mudar: node scripts/fontes/gerar-contornos-da-lexend.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { glifoDoCaractere, lerGlifo, medidasDaFonte, tabelasDoWoff } from './tabelas-da-fonte.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const FONTE = path.join(RAIZ, 'scripts', 'fontes', 'lexend-700.woff');
const SAIDA = path.join(RAIZ, 'server', 'impressoras', 'contornos-da-lexend.json');
/** Os códigos das senhas: prefixo de 1 ou 2 letras de A a Z e o número (e "TESTE", da impressão de teste). */
const CARACTERES = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

/** @returns {void} */
function principal() {
  const tabelas = tabelasDoWoff(fs.readFileSync(FONTE));
  /** @type {Record<string, { avanco: number, contornos: number[][] }>} */
  const glifos = {};
  for (const caractere of CARACTERES) {
    const glifo = glifoDoCaractere(tabelas, caractere.charCodeAt(0));
    if (glifo === 0) throw new Error(`A fonte não tem "${caractere}": esperadas todas as letras de A a Z e os números.`);
    const { avanco, contornos } = lerGlifo(tabelas, glifo);
    // cada contorno numa lista plana x, y, naCurva (1/0): o JSON fica pequeno
    glifos[caractere] = { avanco, contornos: contornos.map((pontos) => pontos.flatMap(({ x, y, naCurva }) => [x, y, naCurva ? 1 : 0])) };
  }
  const conteudo = { fonte: 'Lexend 700 (SIL Open Font License 1.1, web/shared/fontes/OFL-lexend.txt)', ...medidasDaFonte(tabelas), glifos };
  fs.writeFileSync(SAIDA, `${JSON.stringify(conteudo)}\n`);
  process.stdout.write(`contornos_gerados ${JSON.stringify({ arquivo: path.relative(RAIZ, SAIDA), caracteres: CARACTERES.length, bytes: fs.statSync(SAIDA).size })}\n`);
}

principal();
