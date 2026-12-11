// Fallo del 26 nov. 2026: el repaso horario devolvía el piso del rol de honor (nivel 25) a quien regalaba su XP en
// /intercambio, y esa XP se volvía a regalar. El piso se aplica una sola vez, al dar el rol a mano.
import { describe, expect, it } from "vitest";
import type { GuildMember } from "discord.js";
import { LevelsDiscord, type LevelsDiscordDeps } from "../src/discord/levels";
import { loadLevelSettings, xpToReach } from "../src/levels/rules";
import { LevelService } from "../src/levels/service";
import { memDb } from "./helpers";

const S = loadLevelSettings();

function member(id: string, roles: string[]): GuildMember {
  const cache = roles.map((name) => ({ name }));
  return {
    id,
    partial: false,
    nickname: null,
    user: { bot: false, username: id },
    roles: { cache: { some: (f: (r: { name: string }) => boolean) => cache.some(f) } },
  } as unknown as GuildMember;
}

function setup() {
  const db = memDb();
  const levels = new LevelService({ db, settings: S, timeZone: "America/Santiago" });
  const logs: string[] = [];
  const deps = { levels, db, owners: new Set<string>(), log: (t: string) => logs.push(t), grantRole: async () => {} } as unknown as LevelsDiscordDeps;
  return { levels, ui: new LevelsDiscord(deps), logs };
}

describe("piso del rol de honor", () => {
  it("el repaso no devuelve la XP regalada a quien tiene el rol", async () => {
    const { levels, ui } = setup();
    levels.store.raiseTo("pina", xpToReach(S, 26));
    levels.store.raiseTo("otro", 0);
    expect(levels.transferXp("pina", "otro", xpToReach(S, 26))).not.toBeNull();
    await ui.sweep([member("pina", [S.honor.rol])]);
    expect(levels.level("pina").level).toBe(1);
  });

  it("dar el rol a mano aplica el piso una sola vez (quitarlo y volver a darlo no lo repite)", async () => {
    const { levels, ui, logs } = setup();
    await ui.onMemberUpdate(member("papu", []), member("papu", [S.honor.rol]));
    expect(levels.level("papu").level).toBe(S.honor.pisoRolManual);
    expect(logs.some((l) => l.includes("rol de honor"))).toBe(true);
    levels.store.raiseTo("otro", 0);
    levels.transferXp("papu", "otro", levels.store.get("papu").xp);
    await ui.onMemberUpdate(member("papu", []), member("papu", [S.honor.rol]));
    expect(levels.level("papu").level).toBe(1);
  });
});
