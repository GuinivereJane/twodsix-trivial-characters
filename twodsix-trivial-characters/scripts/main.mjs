import { createEmptyProfile, MODULE_ID, PROFILE_KEY, SHEET_ID } from "./profile.mjs";
import { registerRollHooks } from "./rolls.mjs";
import { TrivialCharacterSheet } from "./sheet.mjs";

Hooks.once("init", () => {
  if (game.system.id !== "twodsix") return;
  foundry.applications.apps.DocumentSheetConfig.registerSheet(Actor, MODULE_ID, TrivialCharacterSheet, {
    types: ["traveller"],
    makeDefault: false,
    canBeDefault: false,
    label: "TRIVIAL.sheetName"
  });
  registerRollHooks();
  Hooks.on("renderActorDirectory", addCreateButton);
});

function addCreateButton(directory, element) {
  if (!directory.documentClass.canUserCreate(game.user)) return;
  const header = element.querySelector(".directory-header");
  const buttons = header?.querySelector(".header-actions");
  if (!buttons || header.querySelector(".create-trivial-character")) return;

  const button = document.createElement("button");
  button.type = "button";
  button.className = "create-trivial-character";
  const icon = document.createElement("i");
  icon.className = "fa-solid fa-user-plus";
  icon.setAttribute("aria-hidden", "true");
  button.append(icon, document.createTextNode(game.i18n.localize("TRIVIAL.create")));
  button.addEventListener("click", () => {
    createActor(directory.documentClass).catch(error => {
      console.error(`${MODULE_ID} | Actor creation failed`, error);
      ui.notifications.error(game.i18n.localize("TRIVIAL.createFailed"));
    });
  });
  buttons.after(button);
}

async function createActor(actorClass) {
  if (!actorClass.canUserCreate(game.user)) return;
  const content = document.createElement("div");
  const label = document.createElement("label");
  const input = document.createElement("input");
  input.type = "text";
  input.name = "name";
  input.required = true;
  input.maxLength = 100;
  label.append(document.createTextNode(game.i18n.localize("TRIVIAL.creationName")), input);
  content.append(label);

  const data = await foundry.applications.api.DialogV2.input({
    window: { title: "TRIVIAL.create" },
    content,
    buttons: [{ action: "cancel", label: "COMMON.Cancel" }],
    ok: { label: "TRIVIAL.create" }
  });
  const name = typeof data?.name === "string" ? data.name.trim() : "";
  if (!name || !actorClass.canUserCreate(game.user)) return;
  const characteristics = Object.fromEntries(
    ["strength", "dexterity", "endurance"].map(key => [key, { value: 7, damage: 0 }])
  );
  await actorClass.create({
    name,
    type: "traveller",
    system: { characteristics },
    prototypeToken: { actorLink: false },
    flags: {
      core: { sheetClass: SHEET_ID },
      [MODULE_ID]: { [PROFILE_KEY]: createEmptyProfile() }
    }
  }, { renderSheet: true });
}
