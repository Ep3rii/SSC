const assert = require('node:assert/strict');
const { execFileSync, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { atalhoDoQuiosque } = require('../../server/impressoras/atalhos-do-quiosque');

/** @type {import('../../server/tipos').JanelaDoQuiosque[]} */
const TV_E_TOTEM = [
  { tela: 'tv', endereco: 'http://192.168.0.10:3000/tv?som=auto', monitor: 'segunda' },
  { tela: 'totem', endereco: 'http://192.168.0.10:3000/totem/', monitor: 'principal' },
];

/** O navegador de mentira anota os parâmetros, um navegador aberto por linha. @param {string} arquivo @param {number} linhas */
async function esperarLinhas(arquivo, linhas) {
  for (let tentativa = 0; tentativa < 100; tentativa += 1) {
    if (fs.existsSync(arquivo) && fs.readFileSync(arquivo, 'utf8').trim().split(/\r?\n/).length >= linhas) break;
    await new Promise((pronto) => { setTimeout(pronto, 100); });
  }
  return fs.readFileSync(arquivo, 'utf8').trim().split(/\r?\n/);
}

test('o .bat abre a TV e o totem, cada um com o seu perfil, as suas opções e uma posição de tela', { skip: process.platform !== 'win32' && 'só no Windows' }, async () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ssc-atalho-'));
  const anotados = path.join(pasta, 'abertos.txt');
  // um .exe de verdade, como o Chrome: um .cmd passaria pelo cmd, que estraga as aspas e o "="
  const falso = path.join(pasta, 'navegador.exe');
  const codigo = 'public static class N { public static void Main(string[] a) { '
    + `System.IO.File.AppendAllText(@"${anotados}", string.Join(" ", a) + System.Environment.NewLine); } }`;
  execFileSync('powershell.exe', ['-NoProfile', '-Command', `Add-Type -TypeDefinition '${codigo}' -OutputType ConsoleApplication -OutputAssembly '${falso}'`], { windowsHide: true });
  const atalho = path.join(pasta, 'SSC-TV-e-Totem.bat');
  fs.writeFileSync(atalho, atalhoDoQuiosque('windows', TV_E_TOTEM).conteudo);
  try {
    execFileSync('cmd.exe', ['/d', '/c', atalho], { env: { ...process.env, SSC_NAVEGADOR: falso }, windowsHide: true, timeout: 30_000 });
    const [tv, totem] = await esperarLinhas(anotados, 2);
    assert.match(tv, /--autoplay-policy=no-user-gesture-required .*--window-position=-?\d+,-?\d+ .*SSC-TV.*\/tv\?som=auto/);
    assert.match(totem, /--kiosk .*--kiosk-printing --window-position=-?\d+,-?\d+ .*SSC-Totem.*\/totem\//);
  } finally {
    fs.rmSync(pasta, { recursive: true, force: true });
  }
});

const temSh = spawnSync('sh', ['-c', 'exit 0']).status === 0;

test('o .sh põe cada janela no monitor escolhido, pelo xrandr', { skip: !temSh && 'sem sh' }, async () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ssc-atalho-'));
  const anotados = path.join(pasta, 'abertos.txt').replace(/\\/g, '/');
  // dois monitores: o principal (*) em 0,0 e o segundo à direita, em 1920,0
  fs.writeFileSync(path.join(pasta, 'xrandr'), '#!/bin/sh\necho "Monitors: 2"\necho " 0: +*HDMI-1 1920/530x1080/300+0+0  HDMI-1"\necho " 1: +DP-1 1280/340x1024/270+1920+0  DP-1"\n', { mode: 0o755 });
  fs.writeFileSync(path.join(pasta, 'navegador'), `#!/bin/sh\necho "$*" >> "${anotados}"\n`, { mode: 0o755 });
  const atalho = path.join(pasta, 'ssc-tv-e-totem.sh');
  fs.writeFileSync(atalho, atalhoDoQuiosque('linux', TV_E_TOTEM).conteudo);
  const caminhoDoSh = pasta.replace(/\\/g, '/').replace(/^([A-Za-z]):/, (_, letra) => `/${letra.toLowerCase()}`);
  try {
    const saida = spawnSync('sh', [atalho.replace(/\\/g, '/')], { env: { ...process.env, PATH: `${caminhoDoSh}:${process.env.PATH}`, SSC_NAVEGADOR: `${caminhoDoSh}/navegador`, HOME: caminhoDoSh }, encoding: 'utf8', timeout: 30_000 });
    assert.equal(saida.status, 0, saida.stderr);
    const abertos = await esperarLinhas(anotados, 2);
    const tv = abertos.find((linha) => linha.includes('/tv?som=auto')) ?? '';
    const totem = abertos.find((linha) => linha.includes('/totem/')) ?? '';
    assert.match(tv, /--window-position=2020,100/, 'a TV no segundo monitor');
    assert.match(totem, /--window-position=100,100/, 'o totem no principal');
    assert.match(totem, /--kiosk-printing/);
    assert.doesNotMatch(tv, /--kiosk-printing/);
  } finally {
    fs.rmSync(pasta, { recursive: true, force: true });
  }
});
