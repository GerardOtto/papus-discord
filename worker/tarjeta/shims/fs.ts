// Reemplazo de node:fs en el navegador (editor de la tarjeta). El código compartido lee arte de assets/ con
// readFileSync(ruta) y luego lo pasa a loadImage o a Image.src: aquí "leer" devuelve la URL donde el worker sirve ese
// mismo archivo (npm run worker:deploy copia lo necesario a /tarjeta/a/).
export const ASSETS_URL = "/tarjeta/a/";

/** "…/assets/coleccion/fondos/x.png" → "/tarjeta/a/coleccion/fondos/x.png". */
export function urlDeAsset(ruta: string): string {
  const r = String(ruta).replace(/\\/g, "/");
  const i = r.lastIndexOf("assets/");
  return ASSETS_URL + (i >= 0 ? r.slice(i + "assets/".length) : r.replace(/^\/+/, ""));
}

export function readFileSync(ruta: string): string {
  return urlDeAsset(ruta);
}

/** Si falta, la imagen no carga y el dibujo sigue sin ella (igual que en la VM). */
export function existsSync(): boolean {
  return true;
}

const no = () => {
  throw new Error("Sin disco en el navegador");
};
export const writeFileSync = no;
export const readdirSync = no;
export const mkdirSync = no;
export const rmSync = no;
export const statSync = no;
export const utimesSync = no;
export default { readFileSync, existsSync };
