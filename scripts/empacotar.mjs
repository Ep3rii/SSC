// Gera os pacotes de instalação do SSC em dist/:
//   - SSC-Instalador-Windows-<versão>-<edição>.exe : instalador único para Windows (Node.js embutido, serviço, desinstalador)
//   - SSC-Linux-x64-<versão>-<edição>.run   : instalador offline único para Linux x64 (sudo sh <arquivo>)
//   - SSC-Linux-arm64-<versão>-<edição>.run : instalador offline único para Linux arm64
//   Edições (scripts/empacotamento/edicoes.mjs): AT, com atualização pelo painel; MN, manual.
//   - ssc-app.tar.gz      : aplicação com dependências (vai dentro dos .run)
//   - SSC-Impressao-do-Totem-Windows-<versão>.exe e SSC-Impressao-do-Totem-Linux-<arq>-<versão>.run: o programa de
//     impressão do computador do totem (programa-de-impressao/)
//   - SSC-Totem-Android-<versão>.apk: o app do totem para tablets Android (app-android/); precisa do SDK do Android
//   - SSC-<versão>-TERMOS-DE-LICENCA.md: os Termos da versão, que o "Atualizar agora" mostra para aceite
//   - SSC-<versão>-SHA256SUMS.txt e .sig: o SHA-256 de cada pacote, assinado com a chave das versões (precisa dela)
// Nenhum pacote depende do GitHub: podem ser entregues ao cliente por e-mail, link ou pen drive.
// Uso: npm run empacotar   — requer Node.js 22.13+, npm, tar e o Docker (para compilar o instalador do Windows com o NSIS)
import fs from 'node:fs';
import path from 'node:path';
import { gerarAplicacaoDeProducao } from './empacotamento/aplicacao-de-producao.mjs';
import { gerarAppAndroid } from './empacotamento/app-android.mjs';
import { dockerDisponivel } from './empacotamento/comandos-externos.mjs';
import { ARQUITETURAS_DO_LINUX, gerarInstaladorLinux } from './empacotamento/instalador-linux.mjs';
import { gerarInstaladorWindows } from './empacotamento/instalador-windows.mjs';
import { gerarManifestoAssinado } from './empacotamento/manifesto-assinado.mjs';
import { criarBaixadorDoNode } from './empacotamento/node-oficial.mjs';
import { gerarProgramaLinux, gerarProgramaWindows } from './empacotamento/programa-de-impressao.mjs';
import { criarRegistroDoEmpacotamento } from './empacotamento/registro-do-empacotamento.mjs';
import { publicarTermosDaVersao } from './empacotamento/termos-da-versao.mjs';

/** @typedef {import('./empacotamento/tipos-do-empacotamento.mjs').ContextoDoEmpacotamento} ContextoDoEmpacotamento */

/**
 * O Node.js embutido nos pacotes, fixo: atualizar é mudar aqui (e testar). SSC_NODE troca para um teste.
 * A imagem do NSIS também parte de uma base fixa (scripts/instalador/Dockerfile) e as dependências vêm do package-lock.
 */
const VERSAO_DO_NODE = '24.24.0';

/** @returns {ContextoDoEmpacotamento} */
function criarContexto() {
  const raiz = path.resolve(import.meta.dirname, '..');
  const dist = path.join(raiz, 'dist');
  const temp = path.join(dist, 'tmp');
  const { version } = JSON.parse(fs.readFileSync(path.join(raiz, 'package.json'), 'utf8'));
  return { raiz, dist, temp, app: path.join(temp, 'ssc'), versao: version, versaoDoNode: process.env.SSC_NODE || VERSAO_DO_NODE, registrar: criarRegistroDoEmpacotamento() };
}

/** @param {ContextoDoEmpacotamento} contexto @returns {void} */
function listarPacotesProntos({ dist, registrar }) {
  for (const nome of fs.readdirSync(dist)) {
    registrar('pacote_pronto', { arquivo: `dist/${nome}`, tamanho_mb: (fs.statSync(path.join(dist, nome)).size / 1048576).toFixed(1) });
  }
}

const contexto = criarContexto();
fs.rmSync(contexto.dist, { recursive: true, force: true });
gerarAplicacaoDeProducao(contexto);
const baixarNode = await criarBaixadorDoNode(contexto);
for (const arquitetura of ARQUITETURAS_DO_LINUX) {
  await gerarInstaladorLinux(contexto, arquitetura, baixarNode);
  await gerarProgramaLinux(contexto, arquitetura, baixarNode);
}
if (dockerDisponivel()) gerarProgramaWindows(contexto, await gerarInstaladorWindows(contexto, baixarNode));
else contexto.registrar('instalador_windows_pulado', { motivo: 'Docker indisponível; inicie o Docker e rode de novo' });
gerarAppAndroid(contexto);
fs.rmSync(contexto.temp, { recursive: true, force: true });
publicarTermosDaVersao(contexto);
// por último: o manifesto lista e assina todos os pacotes prontos (e os Termos)
gerarManifestoAssinado(contexto);
listarPacotesProntos(contexto);
