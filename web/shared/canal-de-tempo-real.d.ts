/** Cliente do Socket.IO, carregado por <script src="/socket.io/socket.io.js"> antes dos módulos da tela. */
export interface CanalDeTempoReal {
  on<T = Record<string, never>>(evento: string, ouvinte: (dados: T) => void): void;
}

declare global {
  function io(): CanalDeTempoReal;
}
