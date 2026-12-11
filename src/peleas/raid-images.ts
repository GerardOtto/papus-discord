// Ficha de un luchador para el banner de la raid de jefe (el banner está en src/peleas/raid-banners.ts: estilo
// «videojuego», elegido por GyroP el 28 nov. 2026).

export interface RaidCard {
  name: string;
  color: string;
  avatar: Buffer;
  vida: number;
  ataque: number;
  defensa: number;
  agilidad: number;
  /** Cuota de «sigue vivo al final» (integrantes) o de que gane (jefe). */
  cuota: number;
}
