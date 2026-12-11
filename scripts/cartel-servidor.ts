// Sube el cartel del servidor (nivel 2 de mejoras) con la app de Teto (necesita "Gestionar servidor").
//   node --import tsx scripts/cartel-servidor.ts [archivo]   (por defecto assets/servidor/cartel_servidor_f2nd.jpg)
import fs from "node:fs";
import path from "node:path";
import { REST, Routes } from "discord.js";
import { loadConfig, loadDotEnv } from "../src/config";

loadDotEnv();
const config = loadConfig();
const archivo = process.argv[2] ?? path.resolve(import.meta.dirname, "../assets/servidor/cartel_servidor_f2nd.jpg");
const tipo = archivo.toLowerCase().endsWith(".png") ? "png" : "jpeg";
const rest = new REST().setToken(config.tokens.teto);
const g = (await rest.patch(Routes.guild(config.guildId), {
  body: { banner: `data:image/${tipo};base64,${fs.readFileSync(archivo).toString("base64")}` },
  reason: "Cartel del servidor (nivel 2 de mejoras)",
})) as { banner: string | null };
console.log(g.banner ? `✔ cartel subido (${path.basename(archivo)})` : "⚠️ Discord no guardó el cartel");
