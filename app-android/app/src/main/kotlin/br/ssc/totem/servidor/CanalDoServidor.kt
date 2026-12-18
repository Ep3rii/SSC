package br.ssc.totem.servidor

import javax.net.ssl.SSLSocketFactory

/**
 * Por onde o app chama a API do servidor: [base] em https com o certificado fixado, ou em http quando o servidor não
 * usa o HTTPS automático (e o app ainda não foi pareado). [nova]: fixada agora, falta guardar nas preferências.
 */
data class CanalDoServidor(val base: String, val autoridadePem: String?, val nova: Boolean) {
  val fabrica: SSLSocketFactory? by lazy { autoridadePem?.let { CertificadoDaClinica.fabricaDeConexoes(CertificadoDaClinica.doPem(it)) } }
}
