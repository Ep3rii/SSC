// Página "sem conexão" do PWA: tenta voltar sozinha a cada 5 s (sem script inline, por causa da CSP)
const voltar = () => location.reload();
document.getElementById('tentar').addEventListener('click', voltar);
setInterval(() => {
  fetch('/api/config', { cache: 'no-store' }).then((r) => { if (r.ok) voltar(); }).catch(() => {});
}, 5000);
