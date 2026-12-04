// Tarefas automáticas de manutenção, executadas ao iniciar e a cada 6 horas:
//   - backup diário do banco (cópia consistente com VACUUM INTO), mantendo os últimos N dias;
//   - LGPD: anonimização de nomes e contatos de pacientes mais antigos que o prazo configurado;
//   - limpeza de sessões expiradas e de registros de auditoria antigos.
const fs = require('fs');
const path = require('path');
const { db, hoje, getConfig, DATA_DIR } = require('./db');
const auth = require('./auth');
const { registrarSistema } = require('./seguranca');

const PASTA_BACKUP = process.env.SSC_BACKUP_DIR || path.join(DATA_DIR, 'backups');
const BACKUP_DIAS = Math.max(1, Number(process.env.SSC_BACKUP_DIAS) || 14);
const AUDITORIA_DIAS = 730; // 2 anos

const dataMenos = (dias) => { const d = new Date(); d.setDate(d.getDate() - dias); return hoje(d); };

/** Faz o backup do dia, se ainda não existir. Devolve o caminho do arquivo ou null. */
function backupDiario() {
  fs.mkdirSync(PASTA_BACKUP, { recursive: true, mode: 0o700 });
  const arquivo = path.join(PASTA_BACKUP, `ssc-${hoje()}.db`);
  if (fs.existsSync(arquivo)) return null;
  const temporario = `${arquivo}.tmp`;
  fs.rmSync(temporario, { force: true });
  // VACUUM INTO gera uma cópia íntegra mesmo com o sistema em uso
  db.exec(`VACUUM INTO '${temporario.replace(/'/g, "''")}'`);
  fs.renameSync(temporario, arquivo);
  try { fs.chmodSync(arquivo, 0o600); } catch { /* Windows: permissões vêm da pasta */ }
  // mantém só os últimos BACKUP_DIAS arquivos
  const antigos = fs.readdirSync(PASTA_BACKUP).filter((f) => /^ssc-\d{4}-\d{2}-\d{2}\.db$/.test(f)).sort().slice(0, -BACKUP_DIAS);
  for (const f of antigos) fs.rmSync(path.join(PASTA_BACKUP, f), { force: true });
  return arquivo;
}

function ultimoBackup() {
  try {
    const f = fs.readdirSync(PASTA_BACKUP).filter((x) => /^ssc-\d{4}-\d{2}-\d{2}\.db$/.test(x)).sort().pop();
    return f ? { arquivo: path.join(PASTA_BACKUP, f), data: f.slice(4, 14) } : null;
  } catch { return null; }
}

/** LGPD: apaga nomes e contatos de pacientes de registros mais antigos que o prazo. */
function anonimizar() {
  const dias = Number(getConfig().retencao_dias) || 0;
  if (dias <= 0) return { senhas: 0, agendamentos: 0 };
  const limite = dataMenos(dias);
  const senhas = db.prepare('UPDATE senhas SET paciente = NULL WHERE data < ? AND paciente IS NOT NULL').run(limite).changes;
  const agendamentos = db.prepare(`UPDATE agendamentos
       SET paciente = 'Anonimizado', telefone = NULL, documento = NULL, observacoes = NULL
     WHERE data < ? AND paciente <> 'Anonimizado'`).run(limite).changes;
  return { senhas: Number(senhas), agendamentos: Number(agendamentos) };
}

function executar() {
  const resultado = {};
  try { resultado.backup = backupDiario(); } catch (e) { console.error('[SSC] falha no backup automático:', e.message); }
  try { resultado.anonimizados = anonimizar(); } catch (e) { console.error('[SSC] falha na anonimização:', e.message); }
  try {
    resultado.sessoes = auth.limparSessoesExpiradas();
    db.prepare('DELETE FROM auditoria WHERE quando < ?').run(`${dataMenos(AUDITORIA_DIAS)} 00:00:00`);
  } catch (e) { console.error('[SSC] falha na limpeza:', e.message); }
  if (resultado.backup) { console.log(`[SSC] backup automático: ${resultado.backup}`); registrarSistema('backup', path.basename(resultado.backup)); }
  const a = resultado.anonimizados;
  if (a && (a.senhas || a.agendamentos)) {
    console.log(`[SSC] LGPD: ${a.senhas} senha(s) e ${a.agendamentos} agendamento(s) anonimizados`);
    registrarSistema('anonimizacao', `${a.senhas} senha(s) e ${a.agendamentos} agendamento(s)`);
  }
  return resultado;
}

function iniciar() {
  executar();
  setInterval(executar, 6 * 60 * 60 * 1000).unref();
}

module.exports = { iniciar, executar, ultimoBackup, PASTA_BACKUP, BACKUP_DIAS };
