package br.ssc.totem.impressao

/** O papel antes da senha: sem papel, ela nem é enviada; acabando, sai e o painel avisa a recepção. */
enum class SituacaoDoPapel { OK, POUCO_PAPEL, SEM_PAPEL, SEM_RESPOSTA }
