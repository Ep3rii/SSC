// npm run verificar:android — os testes (JVM) e o lint do app SSC Totem (app-android/). Fica fora do "npm run
// verificar" porque precisa do SDK do Android, que não está em todo computador de desenvolvimento.
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const NO_WINDOWS = process.platform === 'win32';
const pasta = path.join(import.meta.dirname, '..', 'app-android');
execFileSync(NO_WINDOWS ? '.\\gradlew.bat' : './gradlew', ['testDebugUnitTest', 'lintDebug', '--console=plain'], { cwd: pasta, stdio: 'inherit', shell: NO_WINDOWS });
