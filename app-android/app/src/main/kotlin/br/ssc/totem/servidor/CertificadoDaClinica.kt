package br.ssc.totem.servidor

import java.security.KeyStore
import java.security.MessageDigest
import java.security.cert.CertificateFactory
import java.security.cert.X509Certificate
import javax.net.ssl.SSLContext
import javax.net.ssl.SSLSocketFactory
import javax.net.ssl.TrustManagerFactory

/**
 * O certificado da autoridade da clínica, fixado no primeiro contato com o servidor: a conexão do app confia só nele,
 * e não nas autoridades do Android. Igual ao programa do computador (programa-de-impressao/canal-do-servidor.js).
 */
object CertificadoDaClinica {
  fun doPem(pem: String): X509Certificate =
    CertificateFactory.getInstance("X.509").generateCertificate(pem.byteInputStream()) as X509Certificate

  /** No formato que o servidor informa em /api/https ("AB:CD:…", SHA-256 do certificado). */
  fun impressaoDigital(certificado: X509Certificate): String =
    MessageDigest.getInstance("SHA-256").digest(certificado.encoded).joinToString(":") { "%02X".format(it) }

  /** O nome conferido continua sendo o do endereço (IP ou nome da máquina), como no navegador. */
  fun fabricaDeConexoes(autoridade: X509Certificate): SSLSocketFactory {
    val confiaveis = KeyStore.getInstance(KeyStore.getDefaultType()).apply {
      load(null, null)
      setCertificateEntry("ssc-certificado-da-clinica", autoridade)
    }
    val confianca = TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm()).apply { init(confiaveis) }
    return SSLContext.getInstance("TLS").apply { init(null, confianca.trustManagers, null) }.socketFactory
  }

  /**
   * O código que o painel mostra ao lado deste tablet: SHA-256 do certificado (DER) seguido do id do aparelho, os 3
   * primeiros bytes em hexadecimal, "A1B-2C3". Se alguém se pôs no meio no primeiro contato, o app fixou outro
   * certificado e o código daqui não bate com o do painel. O mesmo cálculo está em server/impressoras/codigo-de-verificacao.js.
   */
  fun codigoDeVerificacao(derDaAutoridade: ByteArray, idDoAparelho: String): String {
    val resumo = MessageDigest.getInstance("SHA-256").apply {
      update(derDaAutoridade)
      update(idDoAparelho.toByteArray(Charsets.UTF_8))
    }.digest()
    val hexa = resumo.take(3).joinToString("") { "%02X".format(it) }
    return "${hexa.take(3)}-${hexa.drop(3)}"
  }
}
