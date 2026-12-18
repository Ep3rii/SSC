// Os Termos de Licença de Uso da versão, publicados à parte (SSC-<versão>-TERMOS-DE-LICENCA.md): o manifesto assinado
// os lista, e o "Atualizar agora" das clínicas os baixa, confere e mostra para aceite antes de instalar.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const { nomeDosTermos } = createRequire(import.meta.url)('../../server/atualizacoes/assinatura-das-versoes.js');

/** @typedef {import('./tipos-do-empacotamento.mjs').ContextoDoEmpacotamento} ContextoDoEmpacotamento */

/** @param {Pick<ContextoDoEmpacotamento, 'raiz' | 'dist' | 'versao' | 'registrar'>} contexto @returns {void} */
export function publicarTermosDaVersao({ raiz, dist, versao, registrar }) {
  const nome = nomeDosTermos(versao);
  fs.copyFileSync(path.join(raiz, 'TERMOS-DE-LICENCA.md'), path.join(dist, nome));
  registrar('termos_publicados', { arquivo: `dist/${nome}` });
}
