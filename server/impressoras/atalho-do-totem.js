// Modo quiosque: um atalho para o computador do totem que abre o Chrome (ou o Edge) em tela cheia, com impressão
// silenciosa (--kiosk-printing): a senha sai direto na impressora padrão do sistema, sem a janela de impressão.
// O perfil próprio (--user-data-dir) garante as opções mesmo com outra janela do navegador já aberta.

const OPCOES_DO_NAVEGADOR = '--kiosk --kiosk-printing --no-first-run --disable-pinch --overscroll-history-navigation=0';

/** Sem acentos: o cmd do Windows lê o .bat na página de código do console. @param {string} endereco @returns {string} */
const atalhoDoWindows = (endereco) => [
  '@echo off',
  'rem SSC - abre o totem em tela cheia, com a senha impressa direto na impressora padrao do Windows.',
  'rem Deixe a impressora termica como padrao. Para abrir sozinho ao ligar: Win+R, shell:startup e copie este arquivo.',
  `set "ENDERECO=${endereco}"`,
  'set "NAVEGADOR="',
  'for %%N in ("%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" "%ProgramFiles(x86)%\\Google\\Chrome\\Application\\chrome.exe"'
    + ' "%LocalAppData%\\Google\\Chrome\\Application\\chrome.exe" "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe"'
    + ' "%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe") do if not defined NAVEGADOR if exist %%N set "NAVEGADOR=%%~N"',
  'if not defined NAVEGADOR (',
  '  echo Instale o Google Chrome ou o Microsoft Edge neste computador.',
  '  pause',
  '  exit /b 1',
  ')',
  `start "" "%NAVEGADOR%" ${OPCOES_DO_NAVEGADOR} --user-data-dir="%LocalAppData%\\SSC-Totem" "%ENDERECO%"`,
  '',
].join('\r\n');

/** @param {string} endereco @returns {string} */
const atalhoDoLinux = (endereco) => [
  '#!/bin/sh',
  '# SSC - abre o totem em tela cheia, com a senha impressa direto na impressora padrao do sistema (CUPS).',
  '# Deixe a impressora termica como padrao. Para abrir sozinho ao entrar, adicione este arquivo aos aplicativos de inicializacao.',
  `ENDERECO="${endereco}"`,
  'for NAVEGADOR in google-chrome google-chrome-stable chromium chromium-browser microsoft-edge; do',
  '  if command -v "$NAVEGADOR" >/dev/null 2>&1; then',
  `    exec "$NAVEGADOR" ${OPCOES_DO_NAVEGADOR} --user-data-dir="$HOME/.config/ssc-totem" "$ENDERECO"`,
  '  fi',
  'done',
  'echo "Instale o Google Chrome ou o Chromium neste computador." >&2',
  'exit 1',
  '',
].join('\n');

/**
 * @param {'windows' | 'linux'} sistema @param {string} endereco do totem, ex.: http://192.168.0.10:3000/totem/
 * @returns {{ arquivo: string, tipo: string, conteudo: string }}
 */
function atalhoDoTotem(sistema, endereco) {
  return sistema === 'windows'
    ? { arquivo: 'SSC-Totem.bat', tipo: 'application/x-bat', conteudo: atalhoDoWindows(endereco) }
    : { arquivo: 'ssc-totem.sh', tipo: 'application/x-sh', conteudo: atalhoDoLinux(endereco) };
}

module.exports = { atalhoDoTotem };
