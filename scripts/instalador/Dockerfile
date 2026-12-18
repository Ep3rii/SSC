# Empacotador do instalador do Windows: NSIS (compila o .exe) e jsign (assinatura digital Authenticode).
# Criado sozinho por "npm run empacotar"; a tag da imagem leva o hash deste arquivo (muda quando ele muda).
# base fixa pelo digest: o mesmo Dockerfile gera a mesma base (atualizar é trocar o digest e testar)
FROM debian:stable-slim@sha256:a64d9dbf633e2a2503afac76be521dc25d9b5765150b30d31a3914d4ae969cab
RUN apt-get update && apt-get install -y --no-install-recommends \
      nsis librsvg2-bin imagemagick default-jre-headless curl ca-certificates \
 && rm -rf /var/lib/apt/lists/*
# jsign 7.6 (Apache 2.0): assina com arquivo .pfx, token PKCS#11 ou serviços de nuvem (Azure Trusted Signing,
# Azure Key Vault, DigiCert ONE, SSL.com eSigner, Google Cloud KMS, AWS KMS...). Conferido pelo SHA-256.
RUN curl -fsSL -o /opt/jsign.jar https://github.com/ebourg/jsign/releases/download/7.6/jsign-7.6.jar \
 && echo "6cf58aa080e7ff82656f320cff8d4a3bff30408df8766806dcba3740dd839fa5  /opt/jsign.jar" | sha256sum -c - \
 && printf '#!/bin/sh\nexec java -jar /opt/jsign.jar "$@"\n' > /usr/local/bin/jsign && chmod +x /usr/local/bin/jsign
WORKDIR /w
