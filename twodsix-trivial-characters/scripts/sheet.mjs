import { MODULE_ID, PROFILE_KEY, PROFILE_SCHEMA_VERSION, getProfile } from "./profile.mjs";
import { canRoll, rollCheck, rollWeaponDamage } from "./rolls.mjs";
import { getCharacteristics } from "./characteristics.mjs";

const { ActorSheetV2 } = foundry.applications.sheets;
const { DialogV2, HandlebarsApplicationMixin } = foundry.applications.api;
const { renderTemplate } = foundry.applications.handlebars;
const PROFILE_PATH = `flags.${MODULE_ID}.${PROFILE_KEY}`;
const TEMPLATE_DIR = `modules/${MODULE_ID}/templates`;
const GEAR_TYPES = new Set(["weapon", "armor", "equipment", "augment", "computer", "consumable", "junk", "storage", "tool"]);

const localize = (key) => game.i18n.localize(`TRIVIAL.${key}`);
const format = (key, data) => game.i18n.format(`TRIVIAL.${key}`, data);
const signed = (value) => value < 0 ? String(value) : `+${value}`;

function armorLabel(system, ruleset) {
  if (ruleset === "CT") {
    const label = CONFIG.TWODSIX.CT_ARMOR_TYPES[system.armorType];
    if (!label || system.armorType === "nothing") return localize("noClassicArmor");
    return `${game.i18n.localize(label)} · DM ${signed(system.armorDM)}`;
  }
  if (ruleset === "CU") {
    const { value, protectionTypes } = system.secondaryArmor;
    if (!value || !protectionTypes.length) return localize("noTypedArmor");
    const types = protectionTypes.map(type => game.i18n.localize(CONFIG.TWODSIX.CU_DAMAGE_TYPES[type] ?? type));
    return `${localize("protection")} ${value} · ${types.join(", ")}`;
  }
  return `${localize("protection")} ${system.armor}`;
}

async function promptFields(title, fields) {
  const content = await renderTemplate(`${TEMPLATE_DIR}/edit-fields.hbs`, {
    fields, uid: foundry.utils.randomID()
  });
  return DialogV2.input({
    window: { title },
    content,
    ok: { label: "TRIVIAL.save" }
  });
}

async function confirmRemoval(name, key) {
  const content = await renderTemplate(`${TEMPLATE_DIR}/confirm.hbs`, {
    message: format(key, { name })
  });
  return DialogV2.confirm({ window: { title: localize("remove") }, content });
}

export class TrivialCharacterSheet extends HandlebarsApplicationMixin(ActorSheetV2) {
  static DEFAULT_OPTIONS = {
    classes: ["trivial-character"],
    position: { width: 480, height: "auto" },
    window: { resizable: true },
    actions: {
      editDetails: this.#editDetails,
      addArea: this.#addArea,
      editArea: this.#editArea,
      removeArea: this.#removeArea,
      setPrimary: this.#setPrimary,
      editCharacteristic: this.#editCharacteristic,
      heal: this.#heal,
      characteristicCheck: this.#characteristicCheck,
      areaCheck: this.#areaCheck,
      adjudicate: this.#adjudicate,
      openGear: this.#openGear,
      removeGear: this.#removeGear,
      wearArmor: this.#wearArmor,
      attack: this.#attack,
      rollDamage: this.#rollDamage
    }
  };

  static PARTS = {
    body: { template: `${TEMPLATE_DIR}/trivial-character.hbs` }
  };

  get title() {
    return format("windowTitle", { name: this.actor.name });
  }

  get isEditable() {
    return !this.actor.pack && super.isEditable;
  }

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const actor = this.actor;
    const profile = getProfile(actor);
    const areas = Object.entries(profile.aocs).map(([id, area]) => ({
      ...area, id, primary: profile.primaryAocId === id, signedDm: signed(area.dm)
    }));
    const primary = areas.find((area) => area.primary);
    const ruleset = game.settings.get("twodsix", "ruleset");
    const mayRoll = canRoll(actor);
    const characteristics = getCharacteristics(actor).map(stat => ({
      ...stat,
      canRoll: mayRoll && Boolean(stat.rollCode),
      showWounds: stat.tracksDamage && stat.damage > 0,
      rollLabel: format("rollCharacteristic", { characteristic: stat.short }),
      editLabel: format(stat.tracksDamage ? "editCharacteristic" : "editScore", { characteristic: stat.short })
    }));
    const gear = Array.from(actor.items)
      .filter((item) => GEAR_TYPES.has(item.type))
      .sort((left, right) => left.sort - right.sort)
      .map((item) => ({
        id: item.id,
        name: item.name,
        img: item.img,
        type: item.type,
        stack: item.system.quantity > 1 ? item.system.quantity : null,
        damage: item.type === "weapon" ? item.system.damage : null,
        isArmor: item.type === "armor",
        protection: item.type === "armor" ? armorLabel(item.system, ruleset) : null,
        worn: item.system.equipped === "equipped"
      }));
    return Object.assign(context, {
      actor, profile, areas, characteristics,
      level: primary ? format("level", { level: primary.dm }) : null,
      hits: actor.system.hits,
      showTotalProtection: !["CT", "CU"].includes(ruleset),
      protection: actor.system.totalArmor ?? actor.system.primaryArmor?.value ?? 0,
      hasWounds: characteristics.some((stat) => stat.showWounds),
      canRoll: mayRoll,
      weapons: gear.filter((item) => item.type === "weapon"),
      equipment: gear.filter((item) => item.type !== "weapon")
    });
  }

  async _onDrop(event) {
    if (!this.isEditable) return;
    const data = foundry.applications.ux.TextEditor.implementation.getDragEventData(event);
    if (data.type === "damageItem" && data.payload) {
      event.preventDefault();
      const inverted = game.settings.get("twodsix", "invertSkillRollShiftClick");
      return this.actor.handleDamageData(data.payload, inverted ? event.shiftKey : !event.shiftKey);
    }
    return super._onDrop(event);
  }

  async _onDropItem(event, item) {
    if (!this.isEditable || !GEAR_TYPES.has(item.type)) return null;
    if (item.parent === this.actor) return super._onDropItem(event, item);

    // Keep the source item and discard any links to other items on its old actor.
    const data = item.toObject();
    delete data._id;
    delete data.folder;
    if (data.system.skill) {
      const skill = this.actor.getBestSkill(data.system.associatedSkillName, false);
      data.system.skill = skill?.id ?? this.actor.getUntrainedSkill()?.id ?? "";
    }
    if (Array.isArray(data.system.consumables)) data.system.consumables = [];
    if ("useConsumableForAttack" in data.system) data.system.useConsumableForAttack = "";
    if (data.type === "consumable") {
      data.system.parentName = "";
      data.system.parentType = "";
    }
    const [embedded] = await this.actor.createEmbeddedDocuments("Item", [data]);
    return embedded ?? null;
  }

  static async #editDetails() {
    if (!this.isEditable) return;
    const { role, cue } = getProfile(this.actor);
    const before = { name: this.actor.name, role, cue };
    const result = await promptFields(localize("editDetails"), [
      { name: "name", label: localize("creationName"), value: before.name, required: true },
      { name: "role", label: localize("role"), value: role },
      { name: "cue", label: localize("cue"), value: cue, multiline: true }
    ]);
    if (!result || !this.isEditable) return;
    const name = result.name?.trim();
    if (!name) {
      ui.notifications.warn(localize("nameRequired"));
      return;
    }
    const changes = {};
    if (name !== before.name) changes.name = name;
    for (const field of ["role", "cue"]) {
      const value = result[field].trim();
      if (value !== before[field]) changes[`${PROFILE_PATH}.${field}`] = value;
    }
    if (Object.keys(changes).length) {
      if (Object.keys(changes).some((key) => key.startsWith(PROFILE_PATH))) {
        changes[`${PROFILE_PATH}.schemaVersion`] = PROFILE_SCHEMA_VERSION;
      }
      await this.actor.update(changes);
    }
  }

  static #addArea() {
    return this.#promptArea(null);
  }

  static #editArea(_event, target) {
    return this.#promptArea(target.dataset.areaId);
  }

  async #promptArea(id) {
    if (!this.isEditable) return;
    const existing = getProfile(this.actor).aocs[id];
    if (id && !existing) return;
    const result = await promptFields(localize(id ? "editArea" : "addArea"), [
      { name: "label", label: localize("areaName"), value: existing?.label ?? "", required: true },
      { name: "dm", label: localize("dm"), value: existing?.dm ?? 0, number: true, min: 0, max: 6, required: true },
      { name: "scope", label: localize("scope"), value: existing?.scope ?? "", multiline: true }
    ]);
    if (!result || !this.isEditable) return;
    const values = { label: result.label.trim(), dm: result.dm, scope: result.scope.trim() };
    if (!values.label || !Number.isInteger(values.dm) || values.dm < 0 || values.dm > 6) {
      ui.notifications.warn(localize("invalidArea"));
      return;
    }
    const profile = getProfile(this.actor);
    // A different editor may have removed this area while the dialog was open.
    if (id && !Object.hasOwn(profile.aocs, id)) return;
    const rowId = id ?? foundry.utils.randomID();
    const path = `${PROFILE_PATH}.aocs.${rowId}`;
    const changes = {};
    for (const [key, value] of Object.entries(values)) {
      if (!existing || value !== existing[key]) changes[`${path}.${key}`] = value;
    }
    if (!Object.keys(changes).length) return;
    changes[`${PROFILE_PATH}.schemaVersion`] = PROFILE_SCHEMA_VERSION;
    if (!profile.primaryAocId) changes[`${PROFILE_PATH}.primaryAocId`] = rowId;
    await this.actor.update(changes);
  }

  static async #setPrimary(_event, target) {
    if (!this.isEditable) return;
    const id = target.dataset.areaId;
    if (!Object.hasOwn(getProfile(this.actor).aocs, id)) return;
    await this.actor.update({ [`${PROFILE_PATH}.primaryAocId`]: id });
  }

  static async #removeArea(_event, target) {
    if (!this.isEditable) return;
    const id = target.dataset.areaId;
    const area = getProfile(this.actor).aocs[id];
    if (!area || !await confirmRemoval(area.label, "confirmAreaRemoval") || !this.isEditable) return;
    const profile = getProfile(this.actor);
    if (!Object.hasOwn(profile.aocs, id)) return;
    const changes = { [`${PROFILE_PATH}.aocs.-=${id}`]: null };
    if (profile.primaryAocId === id) {
      changes[`${PROFILE_PATH}.primaryAocId`] = Object.keys(profile.aocs).find((key) => key !== id) ?? null;
    }
    await this.actor.update(changes);
  }

  static async #editCharacteristic(_event, target) {
    if (!this.isEditable) return;
    const stat = getCharacteristics(this.actor).find((entry) => entry.key === target.dataset.stat);
    if (!stat) return;
    const { value, damage } = this.actor.system._source.characteristics[stat.key];
    const fields = [{ name: "value", label: localize("base"), value, number: true, min: 0, required: true }];
    if (stat.tracksDamage) fields.push({ name: "damage", label: localize("wounds"), value: damage, number: true, min: 0, required: true });
    const title = format(stat.tracksDamage ? "editCharacteristic" : "editScore", { characteristic: stat.short });
    const result = await promptFields(title, fields);
    if (!result || !this.isEditable) return;
    if (fields.some(({ name }) => !Number.isInteger(result[name]) || result[name] < 0)) {
      ui.notifications.warn(localize("invalidCharacteristics"));
      return;
    }
    const path = `system.characteristics.${stat.key}`;
    const changes = {};
    if (result.value !== value) changes[`${path}.value`] = result.value;
    if (stat.tracksDamage && result.damage !== damage) changes[`${path}.damage`] = result.damage;
    if (Object.keys(changes).length) await this.actor.update(changes);
  }

  static async #heal() {
    if (!this.isEditable) return;
    const result = await promptFields(localize("heal"), [
      { name: "points", label: localize("healingPoints"), value: 1, number: true, min: 1, required: true }
    ]);
    if (!result || !this.isEditable || !Number.isInteger(result.points) || result.points < 1) return;
    await this.actor.healActor(result.points);
  }

  static #characteristicCheck(_event, target) {
    if (!canRoll(this.actor)) return;
    const stat = getCharacteristics(this.actor).find((entry) => entry.key === target.dataset.stat);
    if (!stat?.rollCode) return;
    return this.actor.characteristicRoll({ rollModifiers: { characteristic: stat.rollCode } }, true);
  }

  static #areaCheck(_event, target) {
    return rollCheck(this.actor, { aocId: target.dataset.areaId });
  }

  static #adjudicate() {
    return rollCheck(this.actor);
  }

  static #openGear(_event, target) {
    if (this.actor.pack) return;
    const sheet = this.actor.items.get(target.dataset.itemId)?.sheet;
    if (sheet?.isVisible) return sheet.render({ force: true });
  }

  static async #removeGear(_event, target) {
    if (!this.isEditable) return;
    const item = this.actor.items.get(target.dataset.itemId);
    if (!item || !GEAR_TYPES.has(item.type)) return;
    if (!await confirmRemoval(item.name, "confirmGearRemoval") || !this.isEditable) return;
    await this.actor.items.get(item.id)?.delete();
  }

  static #wearArmor(_event, target) {
    if (!this.isEditable) return;
    const item = this.actor.items.get(target.dataset.itemId);
    if (item?.type !== "armor") return;
    // Use the two states presented here, regardless of the native toggle cycle.
    const state = item.system.equipped === "equipped" ? "backpack" : "equipped";
    return item.update({ "system.equipped": state });
  }

  static #attack(_event, target) {
    return rollCheck(this.actor, { weaponId: target.dataset.itemId });
  }

  static #rollDamage(_event, target) {
    return rollWeaponDamage(this.actor, target.dataset.itemId);
  }
}
