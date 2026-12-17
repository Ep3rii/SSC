// O app "SSC Totem" para tablets Android: o totem em tela cheia e a impressão da senha em impressoras Bluetooth, USB e
// de rede. Sem bibliotecas além do próprio Android, para o .apk ficar pequeno e sem avisos de terceiros a manter.
plugins {
  id("com.android.application")
}

/** A versão do app é a do SSC: a do package.json na raiz do repositório. */
val versaoDoSsc = Regex("\"version\":\\s*\"([0-9]+\\.[0-9]+\\.[0-9]+)\"")
  .find(rootProject.file("../package.json").readText())?.groupValues?.get(1)
  ?: error("Versão não encontrada em package.json: esperado \"version\": \"X.Y.Z\".")

/** X.Y.Z vira X*10000 + Y*100 + Z: o Android só instala por cima um versionCode maior. */
fun codigoDaVersao(versao: String): Int {
  val (maior, menor, correcao) = versao.split(".").map { it.toInt() }
  return maior * 10_000 + menor * 100 + correcao
}

android {
  namespace = "br.ssc.totem"
  compileSdk = 35

  defaultConfig {
    applicationId = "br.ssc.totem"
    minSdk = 26
    targetSdk = 35
    versionCode = codigoDaVersao(versaoDoSsc)
    versionName = versaoDoSsc
  }

  // A chave fica fora do repositório (ver README, "App Android"); sem ela, o .apk de release sai sem assinatura.
  val chave = System.getenv("SSC_ANDROID_KEYSTORE")
  if (chave != null) {
    signingConfigs {
      create("ssc") {
        storeFile = file(chave)
        storePassword = System.getenv("SSC_ANDROID_SENHA")
        keyAlias = System.getenv("SSC_ANDROID_ALIAS") ?: "ssc-totem"
        keyPassword = System.getenv("SSC_ANDROID_SENHA")
      }
    }
  }

  buildTypes {
    release {
      isMinifyEnabled = false
      if (chave != null) signingConfig = signingConfigs.getByName("ssc")
    }
  }

  compileOptions {
    sourceCompatibility = JavaVersion.VERSION_17
    targetCompatibility = JavaVersion.VERSION_17
  }

  buildFeatures {
    buildConfig = true
  }

  lint {
    warningsAsErrors = false
    abortOnError = true
  }
}

dependencies {
  testImplementation("junit:junit:4.13.2")
  // nos testes da JVM o org.json do Android é só assinatura: este é o de verdade
  testImplementation("org.json:json:20261213")
}
