// Etapa 5: o app "SSC Totem" para tablets Android (app-android/): um .apk assinado, instalado fora da Play Store.
// Uma edição só, como o programa de impressão: o app não procura versões novas.
// Precisa do SDK do Android (ANDROID_HOME) e da chave do app, guardada fora do repositório (README, "App Android"):
// sem um dos dois, a etapa é pulada e os outros pacotes saem mesmo assim.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/** @typedef {import('./tipos-do-empacotamento.mjs').ContextoDoEmpacotamento} ContextoDoEmpacotamento */

const NO_WINDOWS = process.platform === 'win32';

/** @param {string} versao @returns {string} */
export const nomeDoAppAndroid = (versao) => `SSC-Totem-Android-${versao}.apk`;

/** @param {NodeJS.ProcessEnv} ambiente @returns {string | null} a pasta do SDK do Android */
function sdkDoAndroid(ambiente) {
  const candidatas = [ambiente.ANDROID_HOME, ambiente.ANDROID_SDK_ROOT, ambiente.LOCALAPPDATA && path.join(ambiente.LOCALAPPDATA, 'Android', 'Sdk'),
    path.join(os.homedir(), 'Android', 'Sdk')];
  return candidatas.find((pasta) => pasta && fs.existsSync(path.join(pasta, 'platforms'))) ?? null;
}

/**
 * A chave que assina todas as versões do app: com outra chave, o Android não instala por cima e o tablet perde a
 * identidade. Padrão: ~/.ssc/android/ssc-totem.jks, com a senha em senha.txt na mesma pasta.
 * @param {NodeJS.ProcessEnv} ambiente @returns {{ keystore: string, senha: string } | null}
 */
function chaveDoApp(ambiente) {
  const keystore = ambiente.SSC_ANDROID_KEYSTORE || path.join(os.homedir(), '.ssc', 'android', 'ssc-totem.jks');
  const arquivoDaSenha = path.join(path.dirname(keystore), 'senha.txt');
  const senha = ambiente.SSC_ANDROID_SENHA || (fs.existsSync(arquivoDaSenha) ? fs.readFileSync(arquivoDaSenha, 'utf8').trim() : '');
  return fs.existsSync(keystore) && senha ? { keystore, senha } : null;
}

/** @param {ContextoDoEmpacotamento} contexto @returns {void} */
export function gerarAppAndroid({ raiz, dist, versao, registrar }) {
  const sdk = sdkDoAndroid(process.env);
  if (!sdk) {
    registrar('app_android_pulado', { motivo: 'SDK do Android não encontrado: defina ANDROID_HOME' });
    return;
  }
  const chave = chaveDoApp(process.env);
  if (!chave) {
    registrar('app_android_pulado', { motivo: 'chave do app não encontrada: veja "App Android" no README' });
    return;
  }
  const pasta = path.join(raiz, 'app-android');
  // clean: o dex incremental do Gradle já guardou classe apagada; o pacote sai sempre do zero
  execFileSync(NO_WINDOWS ? '.\\gradlew.bat' : './gradlew', ['clean', 'assembleRelease', '--console=plain', '-q'], {
    cwd: pasta, stdio: 'inherit', shell: NO_WINDOWS,
    env: { ...process.env, ANDROID_HOME: sdk, SSC_ANDROID_KEYSTORE: chave.keystore, SSC_ANDROID_SENHA: chave.senha },
  });
  fs.copyFileSync(path.join(pasta, 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk'), path.join(dist, nomeDoAppAndroid(versao)));
  registrar('app_android', { arquivo: nomeDoAppAndroid(versao) });
}
