// Som e vibração quando é a vez do paciente. Os navegadores de celular só deixam tocar e vibrar depois que a
// pessoa toca na página: por isso o botão "Ativar aviso", que também toca um aviso de teste.
import { Campainha } from '../shared/campainha.js';

const VIBRACAO_DA_CHAMADA = [500, 200, 500, 200, 500];
const VIBRACAO_DE_TESTE = [150];

export class AvisoNoCelular {
  constructor() {
    this.campainha = new Campainha({ muda: false });
    this.ligado = false;
  }

  /** Chamado pelo toque no botão: libera o som e a vibração e mostra como vai ser. @returns {void} */
  ligar() {
    this.campainha.liberar();
    this.ligado = true;
    navigator.vibrate?.(VIBRACAO_DE_TESTE);
    this.campainha.tocar();
  }

  /** @returns {void} */
  avisar() {
    if (!this.ligado) return;
    navigator.vibrate?.(VIBRACAO_DA_CHAMADA);
    this.campainha.tocar();
  }
}
