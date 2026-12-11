// Muestras del ranking (tablero de tres columnas, 28 nov. 2026) y del de la trivia con datos inventados (para revisar el diseño con GyroP).
//   node --import tsx scripts/muestras-ranking.ts <carpeta>
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { renderCard } from "../src/levels/card";
import { renderRankingTablero, renderTriviaRanking, type Cambio, type SideRow } from "../src/levels/ranking";

const out = process.argv[2] ?? "data/muestras";
mkdirSync(out, { recursive: true });
const nombres = ["Wicho", "Piña", "Mango9374", "Soul_Chaser", "wiwi", "Nyrex", "Yukina.j6", "Flor_fino", "ezquiso777", "karin", "Papu con nombre larguísimo"];
const cambios: Cambio[] = [0, 1, -1, 2, 0, -2, "nuevo", 1, -1, 3];
const side = (fn: (k: number) => [string, number?], giro = 0): SideRow[] =>
  nombres.slice(0, 10).map((_, k) => ({ position: k + 1, name: nombres[(k + giro) % 10]!, avatar: null, value: fn(k)[0], cambio: cambios[(k + giro) % 10]!, ...(fn(k)[1] !== undefined ? { frac: fn(k)[1] } : {}) }));

const sponsor = await renderCard({ name: "Yukina.j6", avatar: null, level: 48, max: 99, prestige: 0, into: 10, needed: 100, tier: 6, rankName: "Disco de oro", position: 7, quota: { daily: 2, limit: 15, donated: 0, donatedCap: 5 }, frase: "Patrocinadora del día", accent: "#E91E63", background: null, multiplier: 1 });
const tablero = await renderRankingTablero({
  date: "28 nov. 2026",
  sponsor,
  columns: [
    { title: "⭐ Nivel", subtitle: "Los Papus con más nivel del servidor", color: "#ff7eb6", rows: side((k) => [k === 0 ? "★1 · Nv 90" : `Nv ${90 - k * 7}`]) },
    { title: "🪙 Shaulitas", subtitle: "Las que tiene cada Papu ahora", color: "#ffd86b", rows: side((k) => [new Intl.NumberFormat("es-CL").format(12000 - k * 1100)], 2) },
    { title: "🃏 Colección", subtitle: "Objetos de la tarjeta (de 214)", color: "#7ee0c3", rows: [...side((k) => [`${88 - k * 8} %`, (88 - k * 8) / 100], 5), { position: 23, name: "Papu con nombre larguísimo", avatar: null, value: "4 %", frac: 0.04, cambio: -4, yo: true }] },
  ],
});
writeFileSync(path.join(out, "ranking-tablero.png"), tablero);
const trivia = await renderTriviaRanking(
  [
    { title: "🟢 Fácil", subtitle: "Aciertos en total", color: "#7ee08a", rows: side((k) => [String(420 - k * 31)], 1) },
    { title: "🟡 Media", subtitle: "Aciertos en total", color: "#ffd86b", rows: side((k) => [String(300 - k * 25)]) },
    { title: "🔴 Difícil", subtitle: "Aciertos en total", color: "#ff7a8a", rows: side((k) => [String(150 - k * 14)]) },
  ],
  "23 nov. 2026",
);
writeFileSync(path.join(out, "ranking-trivia.png"), trivia);
console.log(`Muestras en ${out}`);
