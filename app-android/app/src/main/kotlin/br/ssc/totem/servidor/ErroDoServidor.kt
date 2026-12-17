package br.ssc.totem.servidor

/** O servidor respondeu com erro; 403 é o aparelho aguardando aprovação (ou excluído) no painel. */
class ErroDoServidor(val status: Int, mensagem: String) : Exception(mensagem)
