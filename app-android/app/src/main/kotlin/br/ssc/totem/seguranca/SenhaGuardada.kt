package br.ssc.totem.seguranca

/** Onde o PIN das configurações fica guardado (no app, as preferências do tablet; nos testes, a memória). */
interface SenhaGuardada {
  /** PBKDF2 do PIN, em hexadecimal; null: sem PIN. */
  var resumoDoPin: String?
  var salDoPin: String?
  /** Erros seguidos desde o último acerto. */
  var errosDoPin: Int
  /** Instante (ms) até quando o PIN não é aceito; 0: livre. */
  var pinBloqueadoAte: Long
}
