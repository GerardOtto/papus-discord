// Reemplazo mínimo de node:path en el navegador (editor de la tarjeta): solo une partes de rutas; ./fs.ts se queda con
// lo que va después de "assets/". import.meta.dirname no existe en el navegador y llega como undefined.
function unir(...partes: (string | undefined)[]): string {
  const out: string[] = [];
  for (const parte of partes.filter((p): p is string => typeof p === "string" && p !== "")) {
    for (const s of parte.replace(/\\/g, "/").split("/")) {
      if (s === "..") out.pop();
      else if (s && s !== ".") out.push(s);
    }
  }
  return out.join("/");
}

export const resolve = unir;
export const join = unir;
export const dirname = (p: string) => p.replace(/\\/g, "/").split("/").slice(0, -1).join("/");
export const basename = (p: string) => p.replace(/\\/g, "/").split("/").pop() ?? "";
export const sep = "/";
export default { resolve, join, dirname, basename, sep };
