#!/bin/sh
# Assina um .exe (Authenticode, SHA-256, com carimbo de tempo). Roda DENTRO do container do empacotador.
# Configuração por variáveis de ambiente (repassadas pelo empacotar.mjs; os segredos nunca vão para arquivos):
#   SSC_ASSINATURA_TIPO      tipo do repositório da chave no jsign: PKCS12 (arquivo .pfx), TRUSTEDSIGNING,
#                            ESIGNER, DIGICERTONE, AZUREKEYVAULT, GOOGLECLOUD, AWS, PKCS11...
#   SSC_ASSINATURA_KEYSTORE  arquivo .pfx (copiado para assinatura/chave.pfx) ou endereço do serviço
#   SSC_ASSINATURA_ALIAS     nome da chave/perfil no serviço (opcional para .pfx)
#   SSC_ASSINATURA_SENHA     senha do .pfx ou token/credencial do serviço
#   SSC_ASSINATURA_CERTFILE  cadeia de certificados (opcional; alguns serviços exigem)
#   SSC_ASSINATURA_TIMESTAMP servidor de carimbo de tempo (padrão: DigiCert)
set -e
ARQ="$1"
set -- --storetype "${SSC_ASSINATURA_TIPO:-PKCS12}" --keystore "${SSC_ASSINATURA_KEYSTORE:-assinatura/chave.pfx}"
[ -n "${SSC_ASSINATURA_ALIAS:-}" ] && set -- "$@" --alias "$SSC_ASSINATURA_ALIAS"
[ -n "${SSC_ASSINATURA_SENHA:-}" ] && set -- "$@" --storepass "env:SSC_ASSINATURA_SENHA"
[ -n "${SSC_ASSINATURA_CERTFILE:-}" ] && set -- "$@" --certfile "$SSC_ASSINATURA_CERTFILE"
jsign "$@" --alg SHA-256 --tsaurl "${SSC_ASSINATURA_TIMESTAMP:-http://timestamp.digicert.com}" --tsretries 3 \
  --name "SSC - Sistema de Senhas" --replace --quiet "$ARQ" >&2
echo "[assinar] assinado: $(basename "$ARQ")" >&2
