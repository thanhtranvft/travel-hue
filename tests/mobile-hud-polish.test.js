import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { renderQuality } from "../src/core/rendering/renderQuality.js";
import { optimizeMobileStaticScene } from "../src/core/rendering/MobileStaticScene.js";
import { GameView } from "../src/app/GameView.js";

test("mobile renderQuality keeps crisp DPR and wide culling distance", () => {
  const q = renderQuality({ coarse: true, width: 390, dpr: 3 });
  assert.equal(q.mobile, true);
  assert.equal(q.pixelRatio, 2);
  assert.ok(q.staticDistance >= 1000);
  assert.ok(q.crowdDistance >= 110);
});

test("optimizeMobileStaticScene preserves emissive meshes instead of flattening them", () => {
  const scene = new THREE.Scene();
  const glowing = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: "#fff0b0", emissive: "#ffaa33" }),
  );
  scene.add(glowing);
  const world = {
    scene,
    cameraObstacles: [],
    pedestrianLife: { people: [] },
    youthPlayground: { equipment: [] },
    propertyEnclosures: { parking: { cars: [] } },
  };
  optimizeMobileStaticScene(world);
  assert.equal(glowing.parent, scene);
});

import { readFileSync } from "node:fs";
import { AutoCombatController } from "../src/core/world/AutoCombatController.js";
import { renderHudPlayerProfile } from "../src/ui/SessionUI.js";
import { bindMultiTouchAction } from "../src/core/input/TouchControls.js";

test("GameView landmark notification shows gently on entry and auto-dismisses after timeout", () => {
  const prevDoc = globalThis.document;
  const prevNow = Date.now;
  let now = 1000;
  Date.now = () => now;

  const classes = new Set();
  const titleEl = { textContent: "" };
  const descEl = { textContent: "" };
  const cardEl = {
    classList: {
      add(c) {
        classes.add(c);
      },
      remove(c) {
        classes.delete(c);
      },
      contains(c) {
        return classes.has(c);
      },
    },
    querySelector(sel) {
      return sel === "h2" ? titleEl : descEl;
    },
  };
  const mapPanel = { hidden: true };

  globalThis.document = {
    querySelector(sel) {
      if (sel === "#minimap") return { getContext: () => ({}) };
      if (sel === "#landmark-card") return cardEl;
      if (sel === "#map-panel") return mapPanel;
      if (sel === "#sound-location") return null;
      return { textContent: "", style: {} };
    },
  };

  try {
    const view = new GameView();
    const makeGame = (x) => ({
      hud: view.hud,
      district: { title: "Quốc Học" },
      bike: { position: { x, z: 0 }, motion: { speed: 1 }, stance: "walk" },
      auto: false,
      completed: false,
      routeU: 0,
      routeLength: 100,
      audio: { venueLevel: 0 },
      world: {
        landmarks: new Map([
          [
            "quoc-hoc",
            {
              id: "quoc-hoc",
              title: "Quốc Học Huế",
              description: "Ngôi trường lịch sử bên sông Hương.",
              position: { x: 0, z: 0 },
              radius: 25,
            },
          ],
        ]),
      },
    });

    view.updateHud(makeGame(5));
    assert.equal(classes.has("visible"), true);
    assert.equal(titleEl.textContent, "Quốc Học Huế");

    now += 4500;
    view.updateHud(makeGame(5));
    assert.equal(classes.has("visible"), false);

    // Leaving and re-entering shows it again
    view.updateHud(makeGame(60));
    assert.equal(classes.has("visible"), false);
    view.updateHud(makeGame(5));
    assert.equal(classes.has("visible"), true);
  } finally {
    globalThis.document = prevDoc;
    Date.now = prevNow;
  }
});

test("AutoCombatController renders icon ON/OFF markup while keeping hotkey label", () => {
  const attrs = new Map();
  const btn = {
    dataset: {},
    innerHTML: "",
    title: "",
    setAttribute(k, v) {
      attrs.set(k, v);
    },
  };
  const ac = new AutoCombatController({
    bike: { transportMode: "foot", avatarId: "hs-nu", position: { x: 0, z: 0 }, motion: { speed: 0 } },
    combat: { available: () => true },
    world: { region: { id: "quoc-hoc" } },
  });
  ac.bindButton(btn);
  assert.equal(attrs.get("aria-pressed"), "false");
  assert.equal(btn.dataset.state, "off");
  assert.match(btn.innerHTML, /auto-combat-icon/);
  assert.match(btn.innerHTML, /auto-combat-badge">OFF</);
  assert.match(btn.innerHTML, /Tự đánh \[I\]: TẮT/);

  ac.setEnabled(true);
  assert.equal(attrs.get("aria-pressed"), "true");
  assert.equal(btn.dataset.state, "on");
  assert.match(btn.innerHTML, /auto-combat-badge">ON</);
  assert.match(btn.innerHTML, /Tự đánh \[I\]: BẬT/);
});

test("renderHudPlayerProfile exposes tappable stats trigger with compact character telemetry", () => {
  const html = renderHudPlayerProfile({
    name: "KinQuan",
    avatarId: "hs-nam",
    level: 2,
    exp: 24,
    nextLevelExp: 180,
    coins: 24,
    hp: 685,
    maxHp: 685,
  });
  assert.match(html, /id="player-hud-badge"[^>]*role="button"[^>]*tabindex="0"/);
  assert.match(html, /Lv\.2/);
  assert.match(html, /KinQuan/);
  assert.match(html, /24 Xu/);
  assert.match(html, /685\/685 HP/);
  assert.match(html, /24\/180 EXP/);
});

test("bindMultiTouchAction toggles tactile is-pressed state cleanly", () => {
  const listeners = new Map();
  const classes = new Set();
  const btn = {
    disabled: false,
    classList: {
      toggle(cls, force) {
        if (force === undefined) {
          if (classes.has(cls)) classes.delete(cls);
          else classes.add(cls);
        } else if (force) classes.add(cls);
        else classes.delete(cls);
      },
      remove(cls) {
        classes.delete(cls);
      },
    },
    getAttribute: () => null,
    addEventListener(type, fn) {
      listeners.set(type, fn);
    },
  };
  let calls = 0;
  bindMultiTouchAction(btn, () => {
    calls += 1;
  }, () => 1000);

  listeners.get("pointerdown")({
    pointerType: "touch",
    pointerId: 1,
    preventDefault() {},
    stopPropagation() {},
  });
  assert.equal(calls, 1);
  assert.equal(classes.has("is-pressed"), true);

  listeners.get("pointerup")({ pointerId: 1 });
  assert.equal(classes.has("is-pressed"), false);
});

test("Mobile HUD stylesheets hide speedometer, place movement+dodge+jump left, skill arc+charms right, and constrain boss HUD", () => {
  const sessionCss = readFileSync("src/ui/session.css", "utf8");
  const mobileCss = readFileSync("src/mobile.css", "utf8");
  const touchCss = readFileSync("src/touch-layout.css", "utf8");
  const skillCss = readFileSync("src/ui/skill-panel.css", "utf8");
  const stylesCss = readFileSync("src/styles.css", "utf8");
  const mainJs = readFileSync("src/main.js", "utf8");

  assert.match(mobileCss, /\.ride-panel\{display:none!important\}/);
  assert.match(touchCss, /\.ride-panel\{display:none!important\}/);
  assert.match(sessionCss, /\.brand-area-head\s*\{\s*display:\s*none\s*!important/);
  assert.match(sessionCss, /#stats-panel-open-btn\s*\{\s*display:\s*none\s*!important/);
  assert.match(sessionCss, /\.hud-nav-icon-btn \.hud-btn-label\s*\{\s*display:\s*none/);
  assert.match(touchCss, /\.touch-dodge\{left:calc\(max\(14px,env\(safe-area-inset-left\)\) \+ 134px\);right:auto;/);
  assert.match(touchCss, /\.touch-controls #touch-jump\{left:calc\(max\(14px,env\(safe-area-inset-left\)\) \+ 122px\);right:auto;/);
  assert.match(touchCss, /\.charm-bar\{right:max\(14px,env\(safe-area-inset-right\)\);left:auto;/);
  assert.match(mobileCss, /\.charm-bar\{right:max\(14px,env\(safe-area-inset-right\)\);left:auto;/);
  assert.match(skillCss, /\.skill-slot\[data-skill-slot="slot3"\]/);
  assert.match(stylesCss, /\.boss-hud-bar\{width:min\(360px,100%\);max-width:100%;/);
  assert.match(mainJs, /class="map-info-line"/);
  assert.match(mainJs, /userMetaEl\?\.addEventListener\("click",\s*openCurrentAvatarStats\)/);
  assert.match(mainJs, /id="hud-character-btn"[\s\S]*id="hud-map-btn"/);
  assert.match(mainJs, /#hud-character-btn[\s\S]*initialStep:\s*"character"/);
  assert.match(mainJs, /#hud-map-btn[\s\S]*initialStep:\s*"map"/);
});

test("Desktop/web HUD stylesheets match mobile declutter: compact brand, icon toggles, no KM/H bar, and bottom-right skills + charms", () => {
  const sessionCss = readFileSync("src/ui/session.css", "utf8");
  const stylesCss = readFileSync("src/styles.css", "utf8");
  const captureCss = readFileSync("src/ui/capture-share.css", "utf8");
  const skillCss = readFileSync("src/ui/skill-panel.css", "utf8");
  const riverCss = readFileSync("src/core/world/river-activities.css", "utf8");

  assert.match(stylesCss, /\.ride-panel\{display:none!important\}/);
  assert.match(stylesCss, /\.tour-toolbar \.hud-btn-label,#inventory-shop-open-btn \.hud-btn-label\{display:none\}/);
  assert.match(stylesCss, /\.charm-bar\{position:fixed;right:20px;bottom:88px;/);
  assert.match(captureCss, /#auto-combat-toggle \.auto-combat-label\s*\{\s*display:\s*none;\s*\}/);
  assert.match(captureCss, /#auto-combat-toggle \.auto-combat-badge\s*\{\s*display:\s*inline-block;/);
  assert.match(skillCss, /\.skill-bar\s*\{[^}]*right:\s*20px;[^}]*bottom:\s*20px;/);
  assert.match(skillCss, /\.skill-feedback-pill\s*\{[^}]*right:\s*20px;[^}]*bottom:\s*152px;/);
  assert.match(sessionCss, /\.brand-area-head\s*\{\s*display:\s*none\s*!important;\s*\}/);
  assert.match(sessionCss, /\.hud-nav-icon-btn \.hud-btn-label\s*\{\s*display:\s*none;\s*\}/);
  assert.match(riverCss, /#river-score-badge #river-score-text\s*\{\s*display:\s*none;\s*\}/);
});
