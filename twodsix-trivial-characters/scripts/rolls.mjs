import { MODULE_ID, getProfile } from "./profile.mjs";

const rollKey = "TRIVIAL.rolls";
const templatePath = `modules/${MODULE_ID}/templates`;
const pendingDamage = new Set();

function localize(key) {
  return game.i18n.localize(`${rollKey}.${key}`);
}

/** A roll from the compact sheet requires ownership of a world actor or token. */
export function canRoll(actor) {
  return actor?.type === "traveller" && actor.isOwner && !actor.pack;
}

function getActorSource(actor) {
  return {
    actorId: actor.id,
    sceneId: actor.token?.parent.id ?? null,
    tokenId: actor.token?.id ?? null
  };
}

function getSourceActor({ actorId, sceneId, tokenId }) {
  if (!tokenId) return game.actors.get(actorId);
  const actor = game.scenes.get(sceneId)?.tokens.get(tokenId)?.actor;
  return actor?.id === actorId ? actor : undefined;
}

function getWeapon(actor, weaponId) {
  const item = actor?.items.get(weaponId);
  return item?.type === "weapon" && typeof item.rollDamage === "function" ? item : null;
}

function signed(value) {
  return value < 0 ? `−${Math.abs(value)}` : `+${value}`;
}

/** Compute the formula and target together so difficulty enters the check once. */
export function getCheckTerms({ difficulty, average, asTarget, aocDm, situationalDm }) {
  const difficultyDm = asTarget ? null : difficulty.mod;
  const target = asTarget ? difficulty.target : average.target;
  const modifiers = { aocDm, situationalDm, difficultyDm };
  const rollData = {};
  let formula = "2d6";
  let preview = formula;
  for (const [key, value] of Object.entries(modifiers)) {
    if (value === null) continue;
    rollData[key] = Math.abs(value);
    formula += value < 0 ? ` - @${key}` : ` + @${key}`;
    preview += value < 0 ? ` − ${Math.abs(value)}` : ` + ${value}`;
  }
  return { formula, rollData, preview, target, difficultyDm };
}

// Only supply the unmodified dice total when the world's natural rule is active.
export function getCheckOutcome(total, target, naturalTotal) {
  let effect = total - target;
  if (naturalTotal === 12 && effect < 0) effect = 0;
  if (naturalTotal === 2 && effect >= 0) effect = -1;
  return { effect, success: effect >= 0 };
}

function rollOutcome(roll, target, useNaturals) {
  return getCheckOutcome(roll.total, target, useNaturals ? roll.dice[0]?.total : undefined);
}

function describeDifficulty(key, difficulty, asTarget) {
  const label = game.i18n.localize(key);
  const value = asTarget ? `${difficulty.target}+` : signed(difficulty.mod);
  return `${label} (${value})`;
}

function readDialog(form, profile, difficulties, asTarget) {
  const aocId = form.elements.aoc.value;
  const aoc = aocId ? profile.aocs[aocId] : null;
  const difficultyKey = form.elements.difficulty.value;
  const difficulty = difficulties[difficultyKey];
  const situationalDm = form.elements.situational.valueAsNumber;
  if ((!aoc && aocId) || !difficulty || !Number.isSafeInteger(situationalDm)) return null;
  const terms = getCheckTerms({
    difficulty,
    average: difficulties.Average,
    asTarget,
    aocDm: aoc?.dm ?? null,
    situationalDm
  });
  return { aocId, aoc, difficultyKey, situationalDm, ...terms };
}

async function promptCheck(profile, selected, title) {
  const difficulties = CONFIG.TWODSIX.DIFFICULTIES[game.settings.get("twodsix", "difficultyListUsed")];
  const asTarget = game.settings.get("twodsix", "difficultiesAsTargetNumber");
  const content = document.createElement("div");
  content.innerHTML = await foundry.applications.handlebars.renderTemplate(`${templatePath}/check-dialog.hbs`, {
    uid: foundry.utils.randomID(),
    areas: Object.entries(profile.aocs).map(([id, aoc]) => ({
      id,
      label: `${aoc.label} (${signed(aoc.dm)})`,
      selected: id === selected
    })),
    difficulties: Object.entries(difficulties).map(([key, difficulty]) => ({
      key, label: describeDifficulty(key, difficulty, asTarget), selected: key === "Average"
    }))
  });
  const choice = await foundry.applications.api.DialogV2.wait({
    window: { title },
    position: { width: 400 },
    content,
    buttons: [{
      action: "roll",
      label: `${rollKey}.roll`,
      icon: "fa-solid fa-dice",
      default: true,
      callback: (_event, button) => readDialog(button.form, profile, difficulties, asTarget)
    }, {
      action: "cancel",
      label: "COMMON.Cancel"
    }],
    render: (_event, dialog) => {
      const form = dialog.element.querySelector("form");
      const preview = form.querySelector(".trivial-check-preview");
      const scope = form.querySelector(".trivial-check-scope");
      const update = () => {
        const result = readDialog(form, profile, difficulties, asTarget);
        form.querySelector('[data-action="roll"]').disabled = !result;
        scope.textContent = result?.aoc?.scope ?? "";
        scope.hidden = !scope.textContent;
        preview.textContent = result ? game.i18n.format(`${rollKey}.preview`, {
          formula: result.preview,
          target: result.target
        }) : "";
      };
      form.addEventListener("input", update);
      update();
    }
  });
  return typeof choice === "object" ? choice : null;
}

export async function rollCheck(actor, { aocId = null, weaponId = null } = {}) {
  if (!canRoll(actor)) return;
  const source = getActorSource(actor);
  const profile = getProfile(actor);
  const weapon = getWeapon(actor, weaponId);
  if (weaponId && !weapon) return ui.notifications.warn(localize("unavailable"));
  const title = weapon
    ? game.i18n.format(`${rollKey}.attack`, { weapon: weapon.name })
    : localize(aocId === null ? "adjudicate" : "check");
  const check = await promptCheck(profile, aocId ?? (weapon ? profile.primaryAocId : null), title);
  if (!check) return;

  actor = getSourceActor(source);
  if (!canRoll(actor) || (weaponId && !getWeapon(actor, weaponId))) {
    return ui.notifications.warn(localize("unavailable"));
  }
  if (check.aocId) {
    const current = getProfile(actor).aocs[check.aocId];
    if (!current || current.dm !== check.aoc.dm || current.label !== check.aoc.label) {
      return ui.notifications.warn(localize("changed"));
    }
  }

  const messageMode = game.settings.get("core", "messageMode");
  const useNaturals = game.settings.get("twodsix", "criticalNaturalAffectsEffect");
  const roll = await new Roll(check.formula, check.rollData).evaluate({ allowInteractive: messageMode !== "blind" });
  const { effect, success } = rollOutcome(roll, check.target, useNaturals);
  const content = await foundry.applications.handlebars.renderTemplate(`${templatePath}/check-message.hbs`, {
    title,
    aoc: check.aoc?.label,
    aocDm: check.aoc && signed(check.aoc.dm),
    difficulty: game.i18n.localize(check.difficultyKey),
    difficultyDm: check.difficultyDm !== null ? signed(check.difficultyDm) : null,
    situationalDm: signed(check.situationalDm),
    target: check.target,
    naturalOverride: effect !== roll.total - check.target ? roll.dice[0].total : null,
    effect: signed(effect),
    success,
    rollHTML: await roll.render()
  });
  const speaker = actor.isToken
    ? ChatMessage.getSpeaker({ token: actor.token })
    : { actor: actor.id, alias: actor.name };
  const flags = weaponId && success
    ? { [MODULE_ID]: { attack: { ...source, weaponId, target: check.target, messageMode, useNaturals } } }
    : {};
  // Foundry evaluates inline rolls in chat content before saving the message.
  // Keep player-entered AOC and weapon names visible as text.
  return roll.toMessage({ speaker, content: content.replaceAll("[[", "[<span>[</span>"), flags }, { messageMode });
}

export async function rollWeaponDamage(actor, weaponId) {
  if (!canRoll(actor)) return;
  const weapon = getWeapon(actor, weaponId);
  if (!weapon) return ui.notifications.warn(localize("unavailable"));
  return weapon.rollDamage(game.settings.get("core", "messageMode"), "", true, false, 0);
}

function getAttackDamage(message) {
  if (!message.isContentVisible || (!message.isAuthor && !game.user.isGM)) return null;
  const attack = message.getFlag(MODULE_ID, "attack");
  if (!attack) return null;
  const actor = getSourceActor(attack);
  const weapon = getWeapon(actor, attack.weaponId);
  const roll = message.rolls[0];
  if (!canRoll(actor) || !weapon || !Number.isFinite(roll?.total) || !Number.isFinite(attack.target)) return null;
  // Replay the rule used for this card, including older cards without the flag.
  const { effect, success } = rollOutcome(roll, attack.target, attack.useNaturals);
  if (!success) return null;
  return { weapon, effect };
}

function getDamageMessageMode(message) {
  // Use the actual message visibility so editing or copying an attack flag
  // cannot make a private result public.
  if (!message.whisper.length && !message.blind) return "public";
  if (message.getFlag(MODULE_ID, "attack").messageMode === "self") return "self";
  const gmIds = game.users.filter(user => user.isGM).map(user => user.id);
  const allGms = gmIds.length === message.whisper.length && gmIds.every(id => message.whisper.includes(id));
  if (!allGms) return "self";
  return message.blind ? "blind" : "gm";
}

export function registerRollHooks() {
  Hooks.on("renderChatMessageHTML", (message, html) => {
    const card = html.querySelector(".trivial-check-message");
    if (!card || !getAttackDamage(message)) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "trivial-roll-damage";
    button.textContent = localize("damage");
    card.append(button);
    button.addEventListener("click", async () => {
      if (pendingDamage.has(message.id)) return;
      const fresh = game.messages.get(message.id);
      const damage = fresh && getAttackDamage(fresh);
      if (!damage) return ui.notifications.warn(localize("unavailable"));
      const { weapon, effect } = damage;
      const messageMode = getDamageMessageMode(fresh);
      // Twodsix 7.7.0 moved the Effect bonus from the caller into rollDamage.
      const legacy = foundry.utils.isNewerVersion("7.7.0", game.system.version);
      const bonusDamage = legacy && game.settings.get("twodsix", "addEffectToDamage") ? String(effect) : "";
      pendingDamage.add(message.id);
      button.disabled = true;
      try {
        await weapon.rollDamage(messageMode, bonusDamage, true, false, effect);
      } catch (error) {
        console.error(`${MODULE_ID} | Failed to roll damage`, error);
        ui.notifications.error(localize("damageError"));
      } finally {
        pendingDamage.delete(message.id);
        button.disabled = false;
      }
    });
  });
}
