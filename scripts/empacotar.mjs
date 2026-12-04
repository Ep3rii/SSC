// Gera os pacotes de instalação do SSC em dist/:
//   - SSC-Windows-x64.zip : pacote único para Windows (Node.js embutido + instalador .bat)
//   - ssc-app.tar.gz      : aplicação com dependências, usada pelo install.sh do Linux
// Uso (no Windows 10+): npm run empacotar   — requer Node.js 22.13+, npm e o tar.exe do Windows (abre o .zip do Node)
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
// .bat/.cmd precisam de CRLF; os textos ficam em ASCII para o cmd do Windows não se confundir com acentos
const escreverWin = (arq, texto) => fs.writeFileSync(arq, texto.replace(/\r?\n/g, '\r\n'));

async function baixar(url, destino) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`download falhou (${r.status}): ${url}`);
  fs.writeFileSync(destino, Buffer.from(await r.arrayBuffer()));
}

// ---------- 1. aplicação com dependências de produção ----------
fs.rmSync(DIST, { recursive: true, force: true });
const APP = path.join(TEMP, 'ssc');
fs.mkdirSync(APP, { recursive: true });
for (const item of ['server', 'web', 'package.json', 'package-lock.json', 'README.md']) {
  fs.cpSync(path.join(RAIZ, item), path.join(APP, item), { recursive: true });
}
log('instalando dependências de produção…');
npm(['ci', '--omit=dev', '--no-audit', '--no-fund'], APP);

log('gerando ssc-app.tar.gz…');
tar(['-czf', path.join(DIST, 'ssc-app.tar.gz'), 'ssc'], TEMP);

// ---------- 2. pacote do Windows ----------
const BASE_NODE = `https://nodejs.org/dist/latest-v${NODE_LINHA}.x`;
const somas = await (await fetch(`${BASE_NODE}/SHASUMS256.txt`)).text();
const linha = somas.split('\n').find((l) => /node-v[\d.]+-win-x64\.zip$/.test(l.trim()));
if (!linha) throw new Error(`Node.js ${NODE_LINHA} para win-x64 não encontrado`);
const [shaNode, arquivoNode] = linha.trim().split(/\s+/);
log(`baixando ${arquivoNode}…`);
const zipNode = path.join(TEMP, arquivoNode);
await baixar(`${BASE_NODE}/${arquivoNode}`, zipNode);
const sha = createHash('sha256').update(fs.readFileSync(zipNode)).digest('hex');
if (sha !== shaNode) throw new Error('SHA-256 do Node.js não confere');
tar(['-xf', zipNode], TEMP);
const pastaNode = path.join(TEMP, arquivoNode.replace(/\.zip$/, ''));

// pasta separada: no Windows "ssc" e "SSC" seriam a mesma pasta
const TEMP_WIN = path.join(TEMP, 'windows');
const WIN = path.join(TEMP_WIN, 'SSC');
fs.mkdirSync(path.join(WIN, 'node'), { recursive: true });
for (const f of ['node.exe', 'LICENSE']) fs.copyFileSync(path.join(pastaNode, f), path.join(WIN, 'node', f));
fs.cpSync(APP, path.join(WIN, 'app'), { recursive: true });

// servidor (usado pela tarefa que inicia com o Windows e pelo "Iniciar SSC")
escreverWin(path.join(WIN, 'ssc-servidor.cmd'), `@echo off
rem SSC - inicia o servidor (usado pela tarefa "SSC" do Agendador de Tarefas)
cd /d "%~dp0"
if not exist "%~dp0dados" mkdir "%~dp0dados"
set "SSC_DATA_DIR=%~dp0dados"
if not defined PORT set "PORT=3000"
"%~dp0node\\node.exe" --disable-warning=ExperimentalWarning "%~dp0app\\server\\index.js" >> "%~dp0dados\\servidor.log" 2>&1
`);

// instalação: copia para C:\\SSC, inicia com o Windows, libera o firewall e cria o atalho
escreverWin(path.join(WIN, 'Instalar.bat'), `@echo off
title Instalar SSC
rem Pede permissao de administrador (necessaria para o firewall e para iniciar com o Windows)
net session >nul 2>&1
if errorlevel 1 (
  powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)
set "ORIGEM=%~dp0"
set "DESTINO=C:\\SSC"
set "PORTA=3000"
echo.
echo  ===== Instalando o SSC ${VERSAO} em %DESTINO% =====
echo.
rem para o servidor anterior, se houver (atualizacao)
schtasks /End /TN "SSC" >nul 2>&1
timeout /t 2 /nobreak >nul
rem copia os arquivos; a pasta "dados" (banco de dados) nunca e apagada
robocopy "%ORIGEM%." "%DESTINO%" /E /NFL /NDL /NJH /NJS /NP /XD dados >nul
if errorlevel 8 (
  echo  ERRO: nao foi possivel copiar os arquivos para %DESTINO%.
  pause
  exit /b 1
)
if not exist "%DESTINO%\\dados" mkdir "%DESTINO%\\dados"
rem inicia junto com o Windows, mesmo sem ninguem logado
schtasks /Create /TN "SSC" /TR "\\"%DESTINO%\\ssc-servidor.cmd\\"" /SC ONSTART /RU SYSTEM /RL HIGHEST /F >nul
if errorlevel 1 (
  echo  ERRO: nao foi possivel criar a tarefa de inicializacao.
  pause
  exit /b 1
)
rem libera a porta para a TV, o totem e os outros computadores da rede
netsh advfirewall firewall delete rule name="SSC" >nul 2>&1
netsh advfirewall firewall add rule name="SSC" dir=in action=allow protocol=TCP localport=%PORTA% profile=any >nul
rem atalho do painel na area de trabalho de todos os usuarios
> "%PUBLIC%\\Desktop\\SSC - Painel.url" (
  echo [InternetShortcut]
  echo URL=http://localhost:%PORTA%/painel
)
schtasks /Run /TN "SSC" >nul
echo  Iniciando o servidor...
set /a TENTATIVAS=0
:espera
timeout /t 1 /nobreak >nul
set /a TENTATIVAS+=1
powershell -NoProfile -Command "try { Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 http://127.0.0.1:%PORTA%/api/config | Out-Null; exit 0 } catch { exit 1 }"
if errorlevel 1 (
  if %TENTATIVAS% lss 30 goto espera
  echo  ERRO: o servidor nao respondeu. Veja %DESTINO%\\dados\\servidor.log
  pause
  exit /b 1
)
echo.
echo  SSC instalado e no ar!
echo.
echo   Painel:  http://localhost:%PORTA%/painel   (usuario admin / senha admin123 - troque no 1o acesso)
echo   Na TV, no totem e nos outros PCs use o IP deste computador:
powershell -NoProfile -Command "Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' } | ForEach-Object { '    http://' + $_.IPAddress + ':%PORTA%/painel    /tv    /totem' }"
echo.
echo   O SSC inicia sozinho junto com o Windows. Dados em: %DESTINO%\\dados  (faca backup)
echo   Atalho criado na area de trabalho: "SSC - Painel".
echo.
start "" "http://localhost:%PORTA%/painel"
pause
`);

escreverWin(path.join(WIN, 'Desinstalar.bat'), `@echo off
title Desinstalar SSC
net session >nul 2>&1
if errorlevel 1 (
  powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)
echo  Removendo o SSC (os dados em C:\\SSC\\dados sao mantidos)...
schtasks /End /TN "SSC" >nul 2>&1
schtasks /Delete /TN "SSC" /F >nul 2>&1
netsh advfirewall firewall delete rule name="SSC" >nul 2>&1
del "%PUBLIC%\\Desktop\\SSC - Painel.url" >nul 2>&1
echo  Pronto. Para apagar tudo, inclusive os dados, exclua a pasta C:\\SSC.
pause
`);

// uso sem instalar (teste rápido): roda nesta janela, para ao fechar
escreverWin(path.join(WIN, 'Iniciar SSC (sem instalar).bat'), `@echo off
title SSC - Servidor (feche esta janela para parar)
cd /d "%~dp0"
if not exist "%~dp0dados" mkdir "%~dp0dados"
set "SSC_DATA_DIR=%~dp0dados"
if not defined PORT set "PORT=3000"
start "" /b cmd /c "timeout /t 3 /nobreak >nul & start "" http://localhost:%PORT%/painel"
"%~dp0node\\node.exe" --disable-warning=ExperimentalWarning "%~dp0app\\server\\index.js"
pause
`);

fs.writeFileSync(path.join(WIN, 'LEIA-ME.txt'), `\uFEFFSSC ${VERSAO} — Sistema de Senhas de Consultórios/Clínicas (Windows)
=====================================================================

INSTALAR
  1. Extraia este .zip (botão direito > "Extrair tudo...").
  2. Dê dois cliques em "Instalar.bat" e aceite o pedido de administrador.
  3. Pronto: o painel abre no navegador.
     Usuário: admin   Senha: admin123   (troque no primeiro acesso)

O instalador:
  - copia o SSC para C:\\SSC (o Node.js já vem junto, não precisa instalar nada);
  - faz o SSC iniciar sozinho junto com o Windows;
  - libera a porta 3000 no Firewall do Windows (para a TV, o totem e os outros PCs);
  - cria o atalho "SSC - Painel" na área de trabalho.

ENDEREÇOS (troque IP pelo IP deste computador, mostrado no fim da instalação)
  Painel: http://IP:3000/painel     TV: http://IP:3000/tv     Totem: http://IP:3000/totem
  Use IP fixo neste computador.

ATUALIZAR
  Baixe o pacote novo, extraia e rode "Instalar.bat" de novo. Os dados são mantidos.

BACKUP
  Copie a pasta C:\\SSC\\dados (contém os dados dos pacientes).

DESINSTALAR
  Rode C:\\SSC\\Desinstalar.bat (os dados são mantidos; apague C:\\SSC para remover tudo).

TESTAR SEM INSTALAR
  "Iniciar SSC (sem instalar).bat" roda o servidor só enquanto a janela estiver aberta.

Mais informações: https://github.com/Ep3rii/ssc
`);

log('gerando SSC-Windows-x64.zip…');
tar(['-a', '-cf', path.join(DIST, 'SSC-Windows-x64.zip'), 'SSC'], TEMP_WIN);

fs.rmSync(TEMP, { recursive: true, force: true });
for (const f of fs.readdirSync(DIST)) {
  const b = fs.statSync(path.join(DIST, f)).size;
  log(`pronto: dist/${f}  (${(b / 1048576).toFixed(1)} MB)`);
}
