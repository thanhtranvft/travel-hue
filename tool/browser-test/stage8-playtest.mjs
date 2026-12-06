import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { createGameServer } from "../../server/index.js";

const output = new URL("./stage8/", import.meta.url);
await mkdir(output, { recursive: true });

const app = await createGameServer();
await new Promise((r) => app.server.listen(0, "127.0.0.1", r));
const { port } = app.server.address();
const baseUrl = `http://127.0.0.1:${port}/`;

const browser = await chromium.launch({
  headless: true,
  executablePath:
    "C:/Users/Admin/AppData/Local/ms-playwright/chromium-1200/chrome-win64/chrome.exe",
});

const errors = [];

try {
  const page1 = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  page1.on("pageerror", (e) => errors.push(`p1:${e.message}`));
  await page1.addInitScript(() => {
    window.__exposeStage8 = true;
  });
  await page1.route("**/assets/index-*.js", async (route) => {
    const res = await route.fetch();
    const text = await res.text();
    await route.fulfill({
      response: res,
      body: text,
    });
  });

  // Use dev/dist cleanly: intercept main module or read via window if exposed?
  // Wait: in built dist, let's check if we can start Vite or expose via route, OR check how inspect-production.mjs accesses game.
  await page1.goto(baseUrl, { waitUntil: "networkidle" });
  await page1.locator("#entry-create-name").fill("Hiệp Sĩ Huế");
  await page1.locator("#entry-create-form button[type=submit]").click();
  await page1.locator(".lobby-cta").last().click();
  await page1.locator("#scene-loading").waitFor({ state: "hidden", timeout: 60000 });
  await page1.waitForTimeout(1200);

  // Verify Boss HUD exists in DOM (hidden while far from Boss) and player HUD renders
  const initialHud = await page1.evaluate(() => ({
    bossHudExists: Boolean(document.querySelector("#boss-hud-bar")),
    bossHudHidden: document.querySelector("#boss-hud-bar")?.hidden ?? null,
    playerBadge: document.querySelector("#player-hud-badge")?.textContent?.trim() || "",
    hpText: document.querySelector("#current-user-hp-text")?.textContent?.trim() || "",
  }));

  // Connect second player so we confirm 2-player online stability
  const page2 = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page2.on("pageerror", (e) => errors.push(`p2:${e.message}`));
  await page2.goto(baseUrl, { waitUntil: "networkidle" });
  await page2.locator("#entry-create-name").fill("Bạn Đồng Hành");
  await page2.locator("#entry-create-form button[type=submit]").click();
  await page2.locator(".lobby-cta").last().click();
  await page2.locator("#scene-loading").waitFor({ state: "hidden", timeout: 60000 });
  await page2.waitForTimeout(1000);

  // Teleport player 1 on server next to a small monster, then next to Boss!
  const p1Entry = [...app.room.players.values()].find((p) => p.name === "Hiệp Sĩ Huế");
  assert.ok(p1Entry, "Player 1 must exist on server");
  const roomKey = app.room.roomKeyForPlayer(p1Entry);
  const sim = app.room.roomMonsters.get(roomKey);
  assert.ok(sim && sim.monsters.length >= 4, "Room must have spawned monsters");

  const smallMob = sim.monsters.find((m) => !m.isBoss && m.hp > 0);
  const bossMob = sim.monsters.find((m) => m.isBoss && m.hp > 0);
  assert.ok(smallMob && bossMob);

  // Move Player 1 near small monster via server relocate (diagonal view so both are clearly visible)
  p1Entry.x = smallMob.x + 1.1;
  p1Entry.z = smallMob.z + 1.4;
  p1Entry.y = smallMob.y;
  p1Entry.heading = Math.atan2(smallMob.x - p1Entry.x, smallMob.z - p1Entry.z);
  p1Entry.immuneUntil = 0;
  app.room.send(p1Entry, { type: "relocate", player: app.room.publicPlayer(p1Entry) });
  await page1.waitForTimeout(450);
  // Rotate camera slightly to the side so player & monster don't line up behind each other
  await page1.mouse.move(680, 360);
  await page1.mouse.down();
  await page1.mouse.move(790, 360, { steps: 6 });
  await page1.mouse.up();
  await page1.waitForTimeout(200);
  await page1.screenshot({
    path: new URL("small-monster.png", output).pathname.replace(/^\/([A-Z]:)/, "$1"),
  });

  // Attack small monster with J and Q
  const smallHpBefore = smallMob.hp;
  await page1.keyboard.press("KeyJ");
  await page1.waitForTimeout(550);
  await page1.keyboard.press("KeyQ");
  await page1.waitForTimeout(650);
  const smallHpAfter = smallMob.hp;
  assert.ok(smallHpAfter < smallHpBefore, `Expected small monster HP to drop (${smallHpBefore} -> ${smallHpAfter})`);

  // Move Player 1 near Boss (face Boss, clear any residual stun/hit)
  p1Entry.x = bossMob.x + 1.5;
  p1Entry.z = bossMob.z + 2.2;
  p1Entry.y = bossMob.y;
  p1Entry.heading = Math.atan2(bossMob.x - p1Entry.x, bossMob.z - p1Entry.z);
  p1Entry.immuneUntil = 0;
  p1Entry.stunnedUntil = 0;
  p1Entry.koUntil = 0;
  p1Entry.hp = p1Entry.maxHp;
  app.room.send(p1Entry, { type: "relocate", player: app.room.publicPlayer(p1Entry) });
  await page1.waitForTimeout(350);

  // Verify Boss HUD bar appears at top-center!
  await page1.locator("#boss-hud-bar").waitFor({ state: "visible", timeout: 5000 });
  const bossHudInfo = await page1.evaluate(() => ({
    name: document.querySelector("[data-boss-name]")?.textContent?.trim(),
    hp: document.querySelector("[data-boss-hp]")?.textContent?.trim(),
    dist: document.querySelector("[data-boss-dist]")?.textContent?.trim(),
  }));

  // Attack Boss immediately (before Boss windup/hit can interrupt) using J and Q
  const bossHpBefore = bossMob.hp;
  await page1.keyboard.press("KeyJ");
  await page1.waitForTimeout(600);
  const bossHpAfter = bossMob.hp;
  console.log("boss attack check:", {
    bossHpBefore,
    bossHpAfter,
    bossPos: { x: bossMob.x, y: bossMob.y, z: bossMob.z, state: bossMob.state },
    pPos: { x: p1Entry.x, y: p1Entry.y, z: p1Entry.z, heading: p1Entry.heading, hp: p1Entry.hp },
  });
  assert.ok(bossHpAfter < bossHpBefore, `Expected Boss HP to drop (${bossHpBefore} -> ${bossHpAfter})`);

  await page1.locator("[data-boss-warn]").waitFor({ state: "visible", timeout: 6000 });
  await page1.screenshot({
    path: new URL("boss-telegraph.png", output).pathname.replace(/^\/([A-Z]:)/, "$1"),
  });

  // Press Shift to dodge Boss attack
  await page1.keyboard.down("Shift");
  await page1.waitForTimeout(250);
  await page1.keyboard.up("Shift");
  await page1.waitForTimeout(800);

  assert.deepEqual(errors, []);
  const summary = {
    initialHud,
    smallMob: { name: smallMob.name, before: smallHpBefore, after: smallHpAfter },
    bossMob: { name: bossMob.name, before: bossHpBefore, after: bossHpAfter },
    bossHudInfo,
    errors,
  };
  await writeFile(
    new URL("result.json", output),
    JSON.stringify(summary, null, 2),
  );
  console.log(JSON.stringify(summary));
} finally {
  await browser.close();
  await app.close();
}
