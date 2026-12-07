// Gera os pacotes de instalação do SSC em dist/:
//   - SSC-Instalador-Windows.exe : instalador único para Windows (Node.js embutido, serviço do Windows, desinstalador)
//   - SSC-Linux-x64.run   : instalador offline único para Linux x64    (sudo sh SSC-Linux-x64.run)
//   - SSC-Linux-arm64.run : instalador offline único para Linux arm64
//   - ssc-app.tar.gz      : aplicação com dependências (vai dentro dos .run)
// Nenhum pacote depende do GitHub: podem ser entregues ao cliente por e-mail, link ou pen drive.
// Uso: npm run empacotar   — requer Node.js 22.13+, npm, tar e o Docker (para compilar o instalador do Windows com o NSIS)
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const RAIZ = path.resolve(import.meta.dirname, '..');
const DIST = path.join(RAIZ, 'dist');
const TEMP = path.join(DIST, 'tmp');
const NODE_LINHA = process.env.SSC_NODE || '24';
const pkg = JSON.parse(fs.readFileSync(path.join(RAIZ, 'package.json'), 'utf8'));
const VERSAO = pkg.version;

const log = (m) => console.log(`[empacotar] ${m}`);
// no Windows, usa o tar do sistema (bsdtar, que também abre e cria .zip), não o do Git
const TAR = process.platform === 'win32' ? path.join(process.env.SystemRoot || 'C:/Windows', 'System32', 'tar.exe') : 'tar';
const tar = (args, cwd) => execFileSync(TAR, args, { cwd, stdio: 'inherit' });
const npm = (args, cwd) => execFileSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', args, { cwd, stdio: 'inherit', shell: process.platform === 'win32' });

async function baixar(url, destino) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`download falhou (${r.status}): ${url}`);
  fs.writeFileSync(destino, Buffer.from(await r.arrayBuffer()));
}

// Avisos de terceiros (obrigatórios ao redistribuir): licença de cada dependência e da fonte Poppins.
// A licença do Node.js acompanha o próprio Node (arquivo LICENSE na pasta do Node).
function gerarAvisosDeTerceiros(app) {
  const lerLicenca = (pasta) => {
    const arq = fs.readdirSync(pasta).find((f) => /^(licen[sc]e|copying)(\.(md|txt))?$/i.test(f));
    return arq ? fs.readFileSync(path.join(pasta, arq), 'utf8').trim() : '';
  };
  const mods = path.join(app, 'node_modules');
  const pacotes = [];
  for (const nome of fs.readdirSync(mods)) {
    if (nome.startsWith('.')) continue;
    const dirs = nome.startsWith('@') ? fs.readdirSync(path.join(mods, nome)).map((n) => path.join(nome, n)) : [nome];
    for (const d of dirs) {
      const pj = path.join(mods, d, 'package.json');
      if (fs.existsSync(pj)) pacotes.push([d, JSON.parse(fs.readFileSync(pj, 'utf8'))]);
    }
  }
  pacotes.sort(([a], [b]) => a.localeCompare(b));
  const blocos = pacotes.map(([d, pj]) => `${pj.name} ${pj.version} — licença ${pj.license || 'ver texto'}${pj.homepage ? `\n${pj.homepage}` : ''}\n\n${lerLicenca(path.join(mods, d)) || `Licença: ${pj.license}`}`);
  blocos.push(`Poppins (fonte) — SIL Open Font License 1.1\n\n${fs.readFileSync(path.join(RAIZ, 'web', 'shared', 'fontes', 'OFL.txt'), 'utf8').trim()}`);
  const linha = '-'.repeat(100);
  fs.writeFileSync(path.join(app, 'THIRD-PARTY-NOTICES.txt'), `AVISOS DE TERCEIROS — SSC ${VERSAO}
O SSC é software proprietário (veja LICENSE e TERMOS-DE-LICENCA.md). Ele inclui os componentes de código aberto
abaixo, cada um distribuído sob a sua própria licença, reproduzida integralmente. Os pacotes de instalação também
incluem o Node.js (https://nodejs.org), cuja licença acompanha o próprio Node.js (arquivo LICENSE na pasta do Node).
${'='.repeat(100)}

${blocos.join(`\n\n${linha}\n\n`)}
`);
  log(`avisos de terceiros: ${pacotes.length} pacotes + fonte Poppins`);
}

// ---------- 1. aplicação com dependências de produção ----------
fs.rmSync(DIST, { recursive: true, force: true });
const APP = path.join(TEMP, 'ssc');
fs.mkdirSync(APP, { recursive: true });
for (const item of ['server', 'web', 'package.json', 'package-lock.json', 'README.md', 'LICENSE', 'TERMOS-DE-LICENCA.md', 'SECURITY.md', 'docs']) {
  fs.cpSync(path.join(RAIZ, item), path.join(APP, item), { recursive: true });
}
log('instalando dependências de produção…');
npm(['ci', '--omit=dev', '--no-audit', '--no-fund'], APP);
gerarAvisosDeTerceiros(APP);

log('gerando ssc-app.tar.gz…');
tar(['-czf', path.join(DIST, 'ssc-app.tar.gz'), 'ssc'], TEMP);

// ---------- Node.js oficial (conferido pelo SHA-256 publicado em nodejs.org) ----------
const BASE_NODE = `https://nodejs.org/dist/latest-v${NODE_LINHA}.x`;
const somas = await (await fetch(`${BASE_NODE}/SHASUMS256.txt`)).text();
async function baixarNode(sufixo) {
  const l = somas.split('\n').map((x) => x.trim()).find((x) => /node-v[\d.]+-/.test(x) && x.endsWith(`-${sufixo}`));
  if (!l) throw new Error(`Node.js ${NODE_LINHA} (${sufixo}) não encontrado`);
  const [shaEsperado, arquivo] = l.split(/\s+/);
  log(`baixando ${arquivo}…`);
  const destino = path.join(TEMP, arquivo);
  await baixar(`${BASE_NODE}/${arquivo}`, destino);
  if (createHash('sha256').update(fs.readFileSync(destino)).digest('hex') !== shaEsperado) throw new Error(`SHA-256 de ${arquivo} não confere`);
  return { arquivo, destino };
}

// ---------- 2. instaladores offline do Linux (.run = script + pacote colado no fim) ----------
for (const arq of ['x64', 'arm64']) {
  const node = await baixarNode(`linux-${arq}.tar.gz`);
  const carga = path.join(TEMP, `linux-${arq}`);
  fs.mkdirSync(carga, { recursive: true });
  // o tarball oficial do Node vai inteiro: ao ser extraído no Linux, mantém as permissões de execução
  fs.copyFileSync(node.destino, path.join(carga, node.arquivo));
  fs.copyFileSync(path.join(DIST, 'ssc-app.tar.gz'), path.join(carga, 'ssc-app.tar.gz'));
  fs.writeFileSync(path.join(carga, 'install.sh'), fs.readFileSync(path.join(RAIZ, 'install.sh'), 'utf8').replace(/\r\n/g, '\n'));
  const pacote = path.join(TEMP, `carga-${arq}.tar.gz`);
  tar(['-czf', pacote, '-C', carga, '.'], TEMP);
  const cabecalho = [
    '#!/bin/sh',
    `# SSC ${VERSAO} - instalador offline para Linux (${arq})`,
    `# Uso: sudo sh SSC-Linux-${arq}.run     (instala ou atualiza; os dados sao mantidos)`,
    'set -e',
    'if [ "$(id -u)" -ne 0 ]; then echo "Rode como administrador: sudo sh $0" >&2; exit 1; fi',
    'command -v bash >/dev/null 2>&1 || { echo "O bash e necessario para instalar." >&2; exit 1; }',
    'DIR="$(mktemp -d)"',
    "trap 'rm -rf \"$DIR\"' EXIT",
    "LINHA=\"$(awk '/^__SSC_PACOTE__$/ { print NR + 1; exit }' \"$0\")\"",
    `echo "Extraindo o SSC ${VERSAO}..."`,
    'tail -n +"$LINHA" "$0" | tar -xzf - -C "$DIR"',
    'bash "$DIR/install.sh" --local "$DIR"',
    'exit 0',
    '__SSC_PACOTE__',
    '',
  ].join('\n');
  const saida = path.join(DIST, `SSC-Linux-${arq}.run`);
  fs.writeFileSync(saida, Buffer.concat([Buffer.from(cabecalho, 'utf8'), fs.readFileSync(pacote)]));
  fs.chmodSync(saida, 0o755);
}

// ---------- 3. instalador do Windows (.exe, NSIS) ----------
// Monta a carga (Node.js + aplicação + serviço WinSW) e compila o instalador com o NSIS dentro do Docker
// (imagem ssc-empacotador, criada a partir de scripts/instalador/Dockerfile). Os arquivos entram e saem do
// container por tar no stdin/stdout: nada de pastas montadas (caminhos com acento quebram no Docker Desktop).
const WINSW = {
  url: 'https://github.com/winsw/winsw/releases/download/v2.12.0/WinSW-x64.exe',
  sha256: '05b82d46ad331cc16bdc00de5c6332c1ef818df8ceefcd49c726553209b3a0da',
};
const INSTALADOR = path.join(RAIZ, 'scripts', 'instalador');
const docker = (args, opcoes = {}) => execFileSync('docker', args, { stdio: 'inherit', ...opcoes });

function dockerDisponivel() {
  try { execFileSync('docker', ['version', '--format', '{{.Server.Version}}'], { stdio: 'pipe' }); return true; } catch { return false; }
}

if (!dockerDisponivel()) {
  log('Docker indisponível: o SSC-Instalador-Windows.exe não é gerado (inicie o Docker e rode de novo).');
} else {
  const { arquivo: arquivoNode, destino: zipNode } = await baixarNode('win-x64.zip');
  const pastaZip = path.join(TEMP, 'node-win');
  fs.mkdirSync(pastaZip, { recursive: true });
  tar(['-xf', zipNode], pastaZip);
  const pastaNode = path.join(pastaZip, arquivoNode.replace(/\.zip$/, ''));

  // WinSW (MIT): o binário oficial da versão fixada, conferido pelo SHA-256 (nunca executado aqui)
  const winsw = path.join(TEMP, 'WinSW-x64.exe');
  log('baixando WinSW 2.12.0…');
  await baixar(WINSW.url, winsw);
  if (createHash('sha256').update(fs.readFileSync(winsw)).digest('hex') !== WINSW.sha256) throw new Error('SHA-256 do WinSW não confere');

  const BUILD = path.join(TEMP, 'windows');
  const CARGA = path.join(BUILD, 'payload');
  fs.mkdirSync(path.join(CARGA, 'node'), { recursive: true });
  for (const f of ['node.exe', 'LICENSE']) fs.copyFileSync(path.join(pastaNode, f), path.join(CARGA, 'node', f));
  fs.cpSync(APP, path.join(CARGA, 'app'), { recursive: true });
  fs.copyFileSync(winsw, path.join(CARGA, 'ssc-servico.exe'));
  fs.copyFileSync(path.join(INSTALADOR, 'ssc-servico.xml'), path.join(CARGA, 'ssc-servico.xml'));
  fs.writeFileSync(path.join(CARGA, 'rede.ps1'), fs.readFileSync(path.join(INSTALADOR, 'rede.ps1'), 'utf8').replace(/\r?\n/g, '\r\n'));
  fs.copyFileSync(path.join(INSTALADOR, 'ssc.ico'), path.join(CARGA, 'ssc.ico'));
  for (const f of ['LICENSE', 'TERMOS-DE-LICENCA.md']) fs.copyFileSync(path.join(RAIZ, f), path.join(CARGA, f));
  fs.writeFileSync(path.join(CARGA, 'THIRD-PARTY-NOTICES.txt'), `${fs.readFileSync(path.join(APP, 'THIRD-PARTY-NOTICES.txt'), 'utf8')}
${'-'.repeat(100)}

WinSW 2.12.0 (serviço do Windows: C:\\SSC\\ssc-servico.exe) — licença MIT
https://github.com/winsw/winsw

MIT License

Copyright (c) 2008-2020 Kohsuke Kawaguchi, Sun Microsystems, Inc., CloudBees, Inc., Oleg Nenashev and other contributors

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
`);
  fs.writeFileSync(path.join(CARGA, 'LEIA-ME.txt'), `\uFEFFSSC ${VERSAO} — Sistema de Senhas de Consultórios/Clínicas (Windows)
=====================================================================

O SSC está instalado em C:\\SSC e funciona como serviço do Windows ("SSC"):
inicia sozinho junto com o computador, mesmo sem ninguém logado.

PRIMEIRO ACESSO
  Usuário: admin. A senha inicial foi mostrada no fim da instalação e está em
  C:\\SSC\\dados\\PRIMEIRO-ACESSO.txt (o arquivo é apagado quando o administrador troca a senha).
  No primeiro login o sistema pede uma senha nova.

ENDEREÇOS (troque IP pelo IP deste computador)
  Painel: http://IP:3000/painel     TV: http://IP:3000/tv     Totem: http://IP:3000/totem
  Endereço seguro (HTTPS) e app instalável: https://IP:3443/painel
  Para usar o HTTPS, cada aparelho confia uma vez no certificado da clínica: http://IP:3000/certificado
  (neste computador isso já foi feito pelo instalador).

IP DESTE COMPUTADOR
  Reserve o IP no roteador (reserva de DHCP) para ele não mudar.
  Se você marcou "Manter sempre este IP" na instalação e a clínica trocou de roteador,
  use Menu Iniciar > SSC > Voltar ao IP automático.
  Só aparelhos da mesma rede local (sub-rede) acessam o SSC.

SERVIÇO
  Parar/iniciar: services.msc > "SSC - Sistema de Senhas", ou, como administrador:
    C:\\SSC\\ssc-servico.exe stop   |   C:\\SSC\\ssc-servico.exe start
  Registros: C:\\SSC\\dados\\logs

ATUALIZAR
  Rode o instalador da versão nova. Os dados são mantidos.

BACKUP
  O SSC faz backup automático todos os dias em C:\\SSC\\dados\\backups (últimos 14 dias).
  Copie essa pasta regularmente para fora deste computador (HD externo ou nuvem da clínica).

DESINSTALAR
  Configurações > Aplicativos > "SSC - Sistema de Senhas" > Desinstalar.
  O desinstalador pergunta se os dados também devem ser apagados.

LICENÇA E SEGURANÇA
  Uso sujeito aos Termos de Licença (TERMOS-DE-LICENCA.md) e à licença (LICENSE).
  Componentes de terceiros: THIRD-PARTY-NOTICES.txt.
  Segurança e privacidade: pasta app\\docs (SEGURANCA.md e PRIVACIDADE-LGPD.md).
`.replace(/\r?\n/g, '\r\n'));

  // script, ícone e termos (página de licença) ao lado da carga
  fs.copyFileSync(path.join(INSTALADOR, 'ssc.nsi'), path.join(BUILD, 'ssc.nsi'));
  fs.copyFileSync(path.join(INSTALADOR, 'ssc.ico'), path.join(BUILD, 'ssc.ico'));
  const termos = fs.readFileSync(path.join(RAIZ, 'TERMOS-DE-LICENCA.md'), 'utf8')
    .replace(/^#+\s*/gm, '').replace(/\*\*/g, '').replace(/`/g, '').replace(/\r?\n/g, '\r\n');
  fs.writeFileSync(path.join(BUILD, 'termos.txt'), `\uFEFF${termos}`);

  // imagem do empacotador: Dockerfile pelo stdin, sem contexto de build. A tag leva o hash do Dockerfile,
  // então a imagem é recriada sozinha quando ele muda.
  const dockerfile = fs.readFileSync(path.join(INSTALADOR, 'Dockerfile'));
  const IMAGEM = `ssc-empacotador:${createHash('sha256').update(dockerfile).digest('hex').slice(0, 12)}`;
  try { execFileSync('docker', ['image', 'inspect', IMAGEM], { stdio: 'pipe' }); } catch {
    log(`criando a imagem Docker ${IMAGEM} (NSIS + jsign)…`);
    docker(['build', '-t', IMAGEM, '-'], { input: dockerfile, stdio: ['pipe', 'inherit', 'inherit'] });
  }

  // assinatura digital (opcional): ver scripts/instalador/assinar.sh e o README
  const ASSINAR = Boolean(process.env.SSC_ASSINATURA_TIPO || process.env.SSC_ASSINATURA_PFX);
  const envAssinatura = [];
  if (ASSINAR) {
    fs.copyFileSync(path.join(INSTALADOR, 'assinar.sh'), path.join(BUILD, 'assinar.sh'));
    if (process.env.SSC_ASSINATURA_PFX) {
      // arquivo .pfx: vai para dentro do container pelo tar (nunca para o dist/)
      fs.mkdirSync(path.join(BUILD, 'assinatura'), { recursive: true });
      fs.copyFileSync(process.env.SSC_ASSINATURA_PFX, path.join(BUILD, 'assinatura', 'chave.pfx'));
    }
    if (process.env.SSC_ASSINATURA_CERTFILE && fs.existsSync(process.env.SSC_ASSINATURA_CERTFILE)) {
      fs.mkdirSync(path.join(BUILD, 'assinatura'), { recursive: true });
      fs.copyFileSync(process.env.SSC_ASSINATURA_CERTFILE, path.join(BUILD, 'assinatura', 'cadeia.pem'));
    }
    // só os nomes vão na linha de comando; os valores são herdados do ambiente (senhas não aparecem)
    for (const v of ['SSC_ASSINATURA_TIPO', 'SSC_ASSINATURA_KEYSTORE', 'SSC_ASSINATURA_ALIAS', 'SSC_ASSINATURA_SENHA', 'SSC_ASSINATURA_TIMESTAMP']) {
      if (process.env[v]) envAssinatura.push('-e', v);
    }
    if (process.env.SSC_ASSINATURA_CERTFILE) envAssinatura.push('-e', 'SSC_ASSINATURA_CERTFILE=assinatura/cadeia.pem');
    log(`assinatura digital: ligada (${process.env.SSC_ASSINATURA_TIPO || 'PKCS12'})`);
  } else {
    log('assinatura digital: desligada (defina SSC_ASSINATURA_PFX ou SSC_ASSINATURA_TIPO para assinar)');
  }

  log('compilando SSC-Instalador-Windows.exe (NSIS no Docker)…');
  const entrada = path.join(TEMP, 'instalador-entrada.tar');
  tar(['-cf', entrada, '-C', BUILD, '.'], TEMP);
  const saida = path.join(DIST, 'SSC-Instalador-Windows.exe');
  const fd = fs.openSync(saida, 'w');
  try {
    const assinarServico = ASSINAR ? 'sh assinar.sh payload/ssc-servico.exe && ' : '';
    execFileSync('docker', ['run', '-i', '--rm', ...envAssinatura, IMAGEM, 'sh', '-c',
      `tar -xf - && ${assinarServico}makensis -V2 -DVERSAO=${VERSAO} ${ASSINAR ? '-DASSINAR ' : ''}-DSAIDA=/tmp/saida.exe ssc.nsi >&2 && cat /tmp/saida.exe`],
    { input: fs.readFileSync(entrada), stdio: ['pipe', fd, 'inherit'], maxBuffer: 1 << 30 });
  } finally { fs.closeSync(fd); fs.rmSync(path.join(BUILD, 'assinatura'), { recursive: true, force: true }); fs.rmSync(entrada, { force: true }); }
  if (fs.statSync(saida).size < 1 << 20) throw new Error('o instalador gerado está vazio ou incompleto');
}

fs.rmSync(TEMP, { recursive: true, force: true });
for (const f of fs.readdirSync(DIST)) {
  const b = fs.statSync(path.join(DIST, f)).size;
  log(`pronto: dist/${f}  (${(b / 1048576).toFixed(1)} MB)`);
}
