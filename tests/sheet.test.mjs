import assert from "node:assert/strict";
import { test } from "node:test";

// Supply the parts of Foundry used by the sheet context and its stat actions.
const settings = {};
let input;
globalThis.game = {
  settings: { get: (_ns, key) => settings[key] },
  i18n: { localize: key => key.split(".").at(-1), format: key => key }
};
globalThis.CONFIG = { TWODSIX: {
  CT_ARMOR_TYPES: { cloth: "ArmorTypes.Cloth" },
  CU_DAMAGE_TYPES: { ballistic: "DamageType.Ballistic" }
} };
globalThis.foundry = { applications: {
  sheets: { ActorSheetV2: class {
    get isEditable() { return true; }
    async _prepareContext() { return {}; }
  } },
  api: {
    DialogV2: { input: ({ content }) => input(content) },
    HandlebarsApplicationMixin: base => base
  },
  handlebars: { renderTemplate: (_path, data) => data.fields }
}, utils: { randomID: () => "id" } };
const { TrivialCharacterSheet } = await import("../twodsix-trivial-characters/scripts/sheet.mjs");
const actions = TrivialCharacterSheet.DEFAULT_OPTIONS.actions;

function createSheet(options = {}) {
  for (const key in settings) delete settings[key];
  Object.assign(settings, options);
  const keys = ["strength", "dexterity", "endurance", "lifeblood", "stamina", "psionicStrength"];
  const characteristics = Object.fromEntries(keys.map(k => [k, { value: 7, damage: 0, current: 7 }]));
  const sheet = new TrivialCharacterSheet();
  sheet.actor = {
    type: "traveller", isOwner: true, items: [], getFlag: () => null,
    system: { characteristics, _source: { characteristics } },
    update: changes => { sheet.lastUpdate = changes; },
    characteristicRoll: data => data.rollModifiers.characteristic
  };
  return sheet;
}

test("standard wounds and custom labels retain the native characteristic code", async () => {
  const sheet = createSheet();
  sheet.actor.system.characteristics.strength.displayShortLabel = "FOR";
  sheet.actor.system.characteristics.dexterity.damage = 1;
  const ctx = await sheet._prepareContext();
  assert.equal(ctx.hasWounds, true);
  assert.equal(ctx.characteristics[0].short, "FOR");
  assert.equal(actions.characteristicCheck.call(sheet, null, { dataset: { stat: "strength" } }), "STR");
});

test("Deluxe edits and heals only its two damage pools", async () => {
  const sheet = createSheet({ showLifebloodStamina: true });
  sheet.actor.system.characteristics.strength.damage = 1;
  assert.equal((await sheet._prepareContext()).hasWounds, false);
  sheet.actor.system.characteristics.stamina.damage = 3;
  const ctx = await sheet._prepareContext();
  assert.deepEqual(ctx.characteristics.filter(c => c.tracksDamage).map(c => c.key), ["stamina", "lifeblood"]);
  assert.equal(ctx.hasWounds, true);
  assert.equal(actions.characteristicCheck.call(sheet, null, { dataset: { stat: "stamina" } }), undefined);
  input = fields => {
    assert.deepEqual(fields.map(f => f.name), ["value"]);
    return { value: 9 };
  };
  await actions.editCharacteristic.call(sheet, null, { dataset: { stat: "strength" } });
  assert.deepEqual(sheet.lastUpdate, { "system.characteristics.strength.value": 9 });
  input = () => ({ value: 7, damage: 2 });
  await actions.editCharacteristic.call(sheet, null, { dataset: { stat: "stamina" } });
  assert.deepEqual(sheet.lastUpdate, { "system.characteristics.stamina.damage": 2 });
  input = () => ({ points: 2 });
  sheet.actor.healActor = points => { sheet.healed = points; };
  await actions.heal.call(sheet);
  assert.equal(sheet.healed, 2);
});

test("Atom-style Lifeblood uses STR and takes precedence over separate pools", async () => {
  const sheet = createSheet({ lifebloodInsteadOfCharacteristics: true, showLifebloodStamina: true });
  sheet.actor.system.characteristics.dexterity.damage = 4;
  const ctx = await sheet._prepareContext();
  assert.deepEqual(ctx.characteristics.map(c => c.key), ["endurance", "strength"]);
  assert.equal(ctx.characteristics[1].short, "LFB");
  assert.equal(ctx.hasWounds, false);
  settings.showContaminationBelowLifeblood = true;
  sheet.actor.system.characteristics.strength.damage = 3;
  const atom = await sheet._prepareContext();
  assert.equal(atom.hasWounds, true);
  assert.equal(atom.characteristics[2].key, "psionicStrength");
  assert.equal(atom.characteristics[2].tracksDamage, false);
});

test("Classic and Universal show the applicable armour data instead of generic protection", async () => {
  const sheet = createSheet({ ruleset: "CT" });
  const system = { armor: 5, equipped: "equipped", armorType: "nothing", secondaryArmor: { value: 0, protectionTypes: [] } };
  sheet.actor.items = [{ type: "armor", system }];
  const label = async () => (await sheet._prepareContext()).equipment[0].protection;
  assert.equal((await sheet._prepareContext()).showTotalProtection, false);
  assert.equal(await label(), "noClassicArmor");
  Object.assign(system, { armorType: "cloth", armorDM: -1 });
  assert.equal(await label(), "Cloth · DM -1");
  settings.ruleset = "CU";
  assert.equal(await label(), "noTypedArmor");
  system.secondaryArmor = { value: 3, protectionTypes: ["ballistic"] };
  assert.equal(await label(), "protection 3 · Ballistic");
  settings.ruleset = "MGT2E";
  assert.equal((await sheet._prepareContext()).showTotalProtection, true);
  assert.equal(await label(), "protection 5");
});
