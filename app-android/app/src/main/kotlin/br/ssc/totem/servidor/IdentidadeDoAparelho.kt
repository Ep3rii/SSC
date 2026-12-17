package br.ssc.totem.servidor

/** Gerada na primeira vez que o app abre; o servidor guarda só o hash do segredo (igual ao programa do computador). */
data class IdentidadeDoAparelho(val id: String, val segredo: String)
