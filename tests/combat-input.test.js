import test from "node:test";
import assert from "node:assert/strict";
import { CombatInput } from "../src/core/input/combatInput.js";
test("right mouse and J request attack; left camera button and touch do not", () => {
  const input = new CombatInput();
  assert.equal(input.request({ button: 0, pointerType: "mouse" }, "canvas"), false);
  assert.equal(input.request({ button: 2, pointerType: "touch" }, "canvas"), false);
  assert.equal(input.consumeAttack(), false);
  assert.equal(input.request({ button: 2, pointerType: "mouse" }, "canvas"), true);
  assert.equal(input.consumeAttack(), true);
  assert.equal(input.consumeAttack(), false);
  assert.equal(input.request({ code: "KeyJ", key: "J" }, "keyboard"), true);
  input.reset();
  assert.equal(input.consumeAttack(), false);
});
test("typing, modified clicks and repeated J never queue attacks", () => {
  const input = new CombatInput();
  for (const event of [{ code: "KeyJ", repeat: true }, { code: "KeyJ", ctrlKey: true }, { code: "KeyJ", target: { closest: () => ({}) } }])
    assert.equal(input.request(event, "keyboard"), false);
  assert.equal(input.request({ button: 2, altKey: true }, "canvas"), false);
  assert.equal(input.consumeAttack(), false);
});
