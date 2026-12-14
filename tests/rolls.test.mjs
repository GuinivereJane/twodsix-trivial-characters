import assert from "node:assert/strict";
import { test } from "node:test";
import { canRoll, getCheckOutcome, getCheckTerms, registerRollHooks, rollWeaponDamage } from "../twodsix-trivial-characters/scripts/rolls.mjs";

const average = { target: 8, mod: 0 };
const difficult = { target: 10, mod: -2 };
const dice = [3, 4];

function resolveCheck(overrides) {
  const terms = getCheckTerms({
    difficulty: average,
    average,
    asTarget: true,
    aocDm: null,
    situationalDm: 0,
    ...overrides
  });
  let total = dice[0] + dice[1];
  for (const [, operator, key] of terms.formula.matchAll(/([+-]) @(\w+)/g)) {
    total += (operator === "+" ? 1 : -1) * terms.rollData[key];
  }
  return { ...terms, total, ...getCheckOutcome(total, terms.target) };
}

test("combine one AOC with dice and the explicitly entered situational DM", () => {
  for (const [aocDm, situationalDm, expectedTotal] of [[0, 0, 7], [2, 0, 9], [6, 0, 13], [2, -2, 7]]) {
    assert.equal(resolveCheck({ aocDm, situationalDm }).total, expectedTotal);
  }
  assert.deepEqual(getCheckOutcome(8, 8), { effect: 0, success: true });
});

test("preserve a beginner's +0 as a chosen area", () => {
  assert.equal(resolveCheck({ aocDm: 0 }).rollData.aocDm, 0);
  assert.equal(Object.hasOwn(resolveCheck({}).rollData, "aocDm"), false);
});

test("a natural only overrides a contradictory outcome when the rule is enabled", () => {
  assert.deepEqual(getCheckOutcome(4, 4, 2), { effect: -1, success: false });
  assert.deepEqual(getCheckOutcome(13, 14, 12), { effect: 0, success: true });
  assert.deepEqual(getCheckOutcome(4, 4), { effect: 0, success: true });
  assert.deepEqual(getCheckOutcome(13, 14), { effect: -1, success: false });
  assert.deepEqual(getCheckOutcome(3, 8, 2), { effect: -5, success: false });
  assert.deepEqual(getCheckOutcome(15, 8, 12), { effect: 7, success: true });
});

test("use the Light and Deluxe table entries without inferring target from modifier", () => {
  const light = resolveCheck({ average: { target: 6, mod: 0 }, difficulty: { target: 8, mod: -2 }, asTarget: false, aocDm: 1 });
  assert.equal(light.effect, 0);
  const deluxe = resolveCheck({ difficulty: { target: 10, mod: -1 }, asTarget: true, aocDm: 2 });
  assert.equal(deluxe.effect, -1);
});

test("apply difficulty in the configured mode exactly once", () => {
  const targetMode = resolveCheck({ difficulty: difficult, asTarget: true, aocDm: 3 });
  assert.equal(targetMode.target, 10);
  assert.equal(targetMode.total, 10);
  assert.equal(targetMode.effect, 0);
  assert.equal(targetMode.difficultyDm, null);

  const dmMode = resolveCheck({ difficulty: difficult, asTarget: false, aocDm: 3 });
  assert.equal(dmMode.target, 8);
  assert.equal(dmMode.total, 8);
  assert.equal(dmMode.effect, 0);
  assert.equal(dmMode.difficultyDm, -2);
});

test("only owners of a Traveller in a world can use the encounter rolls", () => {
  const traveller = { type: "traveller", isOwner: true };
  assert.equal(canRoll(traveller), true);
  assert.equal(canRoll({ ...traveller, pack: "test.pack" }), false);
  assert.equal(canRoll({ ...traveller, isOwner: false }), false);
  assert.equal(canRoll({ ...traveller, type: "ship" }), false);
  assert.equal(canRoll(undefined), false);
});

test("the damage button resolves only the originating token and carries its Effect and privacy", async (t) => {
  let render;
  let button;
  let addEffect = true;
  const damage = t.mock.fn(async () => {});
  const weapon = { type: "weapon", rollDamage: damage };
  const sourceActor = { id: "actor", type: "traveller", isOwner: true, items: new Map([["weapon", weapon]]) };
  const fallbackActor = { ...sourceActor, items: new Map([["weapon", {
    type: "weapon", rollDamage: () => assert.fail("Used world actor instead of originating token")
  }]]) };
  const tokens = new Map([["token", { actor: sourceActor }]]);
  const message = {
    id: "message",
    isContentVisible: true,
    isAuthor: true,
    whisper: ["gm-user"],
    blind: false,
    rolls: [{ total: 10 }],
    getFlag: () => ({ sceneId: "scene", tokenId: "token", actorId: "actor", weaponId: "weapon", target: 8, messageMode: "gm" })
  };
  const globals = {
    foundry: { utils: { isNewerVersion: (a, b) => a.localeCompare(b, "en", { numeric: true }) > 0 } },
    Hooks: { on: (_name, callback) => { render = callback; } },
    document: { createElement: () => ({ addEventListener: (_event, action) => { button.click = action; } }) },
    game: {
      system: { version: "7.5.2" },
      actors: new Map([["actor", fallbackActor]]),
      scenes: new Map([["scene", { tokens }]]),
      messages: new Map([["message", message]]),
      user: { isGM: false },
      users: [{ id: "gm-user", isGM: true }],
      i18n: { localize: key => key },
      settings: { get: (namespace) => namespace === "core" ? "self" : addEffect }
    }
  };
  for (const [name, value] of Object.entries(globals)) {
    const before = globalThis[name];
    globalThis[name] = value;
    t.after(() => { globalThis[name] = before; });
  }
  const html = { querySelector: () => ({ append: value => { button = value; } }) };
  registerRollHooks();

  render({ ...message, isContentVisible: false }, html);
  render({ ...message, isAuthor: false }, html);
  render({ ...message, rolls: [{ total: 7 }] }, html);
  assert.equal(button, undefined);

  render(message, html);
  await Promise.all([button.click(), button.click()]);
  assert.equal(damage.mock.callCount(), 1);
  assert.deepEqual(damage.mock.calls[0].arguments, ["gm", "2", true, false, 2]);

  addEffect = false;
  await button.click();
  assert.deepEqual(damage.mock.calls[1].arguments, ["gm", "", true, false, 2]);
  await rollWeaponDamage(sourceActor, "weapon");
  assert.deepEqual(damage.mock.calls[2].arguments, ["self", "", true, false, 0]);

  addEffect = true;
  for (const [version, bonus] of [["7.6.4", "2"], ["7.7.0", ""], ["7.7.3", ""], ["7.10.0", ""]]) {
    game.system.version = version;
    await button.click();
    assert.deepEqual(damage.mock.calls.at(-1).arguments, ["gm", bonus, true, false, 2]);
  }

  // Chat can be reopened after the world's natural rule has changed.
  const original = message.getFlag();
  message.getFlag = () => ({ ...original, useNaturals: true });
  message.rolls = [{ total: 8, dice: [{ total: 2 }] }];
  button = undefined;
  render(message, html);
  assert.equal(button, undefined);
  message.getFlag = () => ({ ...original, useNaturals: true, target: 14 });
  message.rolls = [{ total: 13, dice: [{ total: 12 }] }];
  render(message, html);
  await button.click();
  assert.deepEqual(damage.mock.calls.at(-1).arguments, ["gm", "", true, false, 0]);

  button = undefined;
  tokens.delete("token");
  render(message, html);
  assert.equal(button, undefined);
});
