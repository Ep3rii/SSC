// Modo quiosque: um atalho que abre o totem, a TV ou os dois no Chrome (ou no Edge) em tela cheia, cada um no monitor
// escolhido. O totem imprime sem janela (--kiosk-printing), na impressora padrão do sistema; a TV toca a chamada sem
// pedir um toque (--autoplay-policy). Cada tela tem o seu perfil (--user-data-dir): é o que deixa o Chrome abrir duas
// janelas em tela cheia, uma em cada monitor, e mantém as opções mesmo com outra janela do navegador aberta.
/** @import { JanelaDoQuiosque } from '../tipos' */

const OPCOES_COMUNS = '--kiosk --no-first-run --disable-pinch --overscroll-history-navigation=0';
const TELAS = {
  totem: { opcoes: `${OPCOES_COMUNS} --kiosk-printing`, perfilWindows: 'SSC-Totem', perfilLinux: 'ssc-totem', variavel: 'TOTEM', nome: 'o totem' },
  tv: { opcoes: `${OPCOES_COMUNS} --autoplay-policy=no-user-gesture-required`, perfilWindows: 'SSC-TV', perfilLinux: 'ssc-tv', variavel: 'TV', nome: 'a TV' },
};

/**
 * Onde fica o monitor, perguntado na hora (a resolução e a ordem dos monitores podem mudar): um ponto 100 pontos para
 * dentro do canto dele; o Chrome abre a janela ali e a tela cheia fica naquele monitor. Sem o segundo, o principal.
 */
const POSICAO_NO_WINDOWS = 'powershell -NoProfile -NonInteractive -Command "Add-Type -AssemblyName System.Windows.Forms; '
  + '$telas=[System.Windows.Forms.Screen]::AllScreens; $t=$telas[0]; '
  + 'foreach ($s in $telas) { if ($s.Primary -eq (\'%~1\' -eq \'principal\')) { $t=$s; break } }; '
  + 'Write-Output ([string]($t.Bounds.X+100)+\',\'+[string]($t.Bounds.Y+100))"';

/** @param {JanelaDoQuiosque[]} janelas @returns {string} ex.: "a TV e o totem em tela cheia, cada um no seu monitor" */
const descricao = (janelas) => `${janelas.map(({ tela }) => TELAS[tela].nome).join(' e ')} em tela cheia${janelas.length > 1 ? ', cada um no seu monitor' : ''}`;

/** Sem acentos: o cmd do Windows lê o .bat na página de código do console. @param {JanelaDoQuiosque[]} janelas @returns {string} */
const atalhoDoWindows = (janelas) => [
  '@echo off',
  `rem SSC - abre ${descricao(janelas)}.`,
  'rem O totem imprime direto na impressora padrao do Windows: deixe a termica como padrao.',
  'rem Para abrir sozinho ao ligar: Win+R, shell:startup e copie este arquivo.',
  'setlocal',
  'set "NAVEGADOR="',
  'if defined SSC_NAVEGADOR set "NAVEGADOR=%SSC_NAVEGADOR%"',
  'for %%N in ("%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" "%ProgramFiles(x86)%\\Google\\Chrome\\Application\\chrome.exe"'
    + ' "%LocalAppData%\\Google\\Chrome\\Application\\chrome.exe" "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe"'
    + ' "%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe") do if not defined NAVEGADOR if exist %%N set "NAVEGADOR=%%~N"',
  'if not defined NAVEGADOR (',
  '  echo Instale o Google Chrome ou o Microsoft Edge neste computador.',
  '  pause',
  '  exit /b 1',
  ')',
  // a ordem importa: a última janela aberta fica com o foco (o toque do totem)
  ...janelas.map(({ tela, endereco, monitor }) => `call :abrir ${monitor} "%LocalAppData%\\${TELAS[tela].perfilWindows}" "${TELAS[tela].opcoes}" "${endereco}"`),
  'exit /b 0',
  '',
  'rem :abrir <principal|segunda> <perfil> <opcoes> <endereco>',
  ':abrir',
  'set "POSICAO="',
  `for /f "usebackq delims=" %%P in (\`${POSICAO_NO_WINDOWS}\`) do set "POSICAO=%%P"`,
  'set "NA_TELA="',
  'if defined POSICAO set "NA_TELA=--window-position=%POSICAO%"',
  'start "" /b "%NAVEGADOR%" %~3 %NA_TELA% --user-data-dir="%~2" "%~4"',
  'exit /b 0',
  '',
].join('\r\n');

/** @param {JanelaDoQuiosque[]} janelas @returns {string} */
const atalhoDoLinux = (janelas) => [
  '#!/bin/sh',
  `# SSC - abre ${descricao(janelas)}.`,
  '# O totem imprime direto na impressora padrão do sistema (CUPS): deixe a térmica como padrão.',
  '# Para abrir sozinho ao entrar, adicione este arquivo aos aplicativos de inicialização.',
  ...janelas.map(({ tela, endereco }) => `${TELAS[tela].variavel}="${endereco}"`),
  '',
  'navegador() {',
  '  if [ -n "$SSC_NAVEGADOR" ]; then echo "$SSC_NAVEGADOR"; return 0; fi',
  '  for candidato in google-chrome google-chrome-stable chromium chromium-browser microsoft-edge; do',
  '    if command -v "$candidato" >/dev/null 2>&1; then echo "$candidato"; return 0; fi',
  '  done',
  '  return 1',
  '}',
  '',
  '# Um ponto 100 pontos para dentro do monitor (principal ou segunda), pelo xrandr; vazio sem ele (Wayland).',
  'posicao_da_tela() {',
  '  command -v xrandr >/dev/null 2>&1 || return 0',
  '  xrandr --listmonitors 2>/dev/null | awk -v quer="$1" \'NR > 1 { principal = ($2 ~ /\\*/); '
    + 'if ((quer == "principal") == principal) { split($3, p, "+"); print p[2] + 100 "," p[3] + 100; exit } }\'',
  '}',
  '',
  '# abrir <principal|segunda> <perfil> <endereço> <opções...>',
  'abrir() {',
  '  tela="$1"; perfil="$2"; endereco="$3"; shift 3',
  '  posicao="$(posicao_da_tela "$tela")"',
  '  if [ -n "$posicao" ]; then set -- "$@" "--window-position=$posicao"; fi',
  '  nohup "$NAVEGADOR" "$@" --user-data-dir="$perfil" "$endereco" >/dev/null 2>&1 &',
  '}',
  '',
  'principal() {',
  '  NAVEGADOR="$(navegador)" || { echo "Instale o Google Chrome ou o Chromium neste computador." >&2; exit 1; }',
  // as opções vão sem aspas de propósito: cada uma vira um argumento
  ...janelas.map(({ tela, monitor }) => `  abrir ${monitor} "$HOME/.config/${TELAS[tela].perfilLinux}" "$${TELAS[tela].variavel}" ${TELAS[tela].opcoes}`),
  '}',
  '',
  'principal "$@"',
  '',
].join('\n');

/** @param {JanelaDoQuiosque[]} janelas @returns {string} SSC-Totem, SSC-TV ou SSC-TV-e-Totem */
const nomeDoAtalho = (janelas) => `SSC-${janelas.map(({ tela }) => (tela === 'tv' ? 'TV' : 'Totem')).join('-e-')}`;

/**
 * @param {'windows' | 'linux'} sistema @param {JanelaDoQuiosque[]} janelas na ordem de abrir (a última fica com o foco)
 * @returns {{ arquivo: string, tipo: string, conteudo: string }}
 */
function atalhoDoQuiosque(sistema, janelas) {
  const nome = nomeDoAtalho(janelas);
  return sistema === 'windows'
    ? { arquivo: `${nome}.bat`, tipo: 'application/x-bat', conteudo: atalhoDoWindows(janelas) }
    : { arquivo: `${nome.toLowerCase()}.sh`, tipo: 'application/x-sh', conteudo: atalhoDoLinux(janelas) };
}

module.exports = { atalhoDoQuiosque };
