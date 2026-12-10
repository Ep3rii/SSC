// Copia um texto para a área de transferência. Em http://IP (sem HTTPS) o navegador não oferece a API moderna:
// usa então um campo escondido e o comando de copiar, que ainda funciona nas páginas comuns.

/** @param {string} texto @returns {Promise<boolean>} true se copiou */
export async function copiarTexto(texto) {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(texto);
      return true;
    } catch {
      // segue para o jeito antigo
    }
  }
  const campo = document.createElement('textarea');
  campo.value = texto;
  campo.setAttribute('readonly', '');
  campo.style.cssText = 'position:fixed;top:-100px;opacity:0';
  document.body.append(campo);
  campo.select();
  const copiou = document.execCommand('copy');
  campo.remove();
  return copiou;
}
