import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {cp, mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile} from "node:fs/promises";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {compilePack, extractPack} from "@foundryvtt/foundryvtt-cli";

const root = fileURLToPath(new URL("../", import.meta.url));
const sheetModuleId = "twodsix-trivial-characters";
const iconRoot = "systems/twodsix/assets/icons";
const buildVersions = {coreVersion: "14.370", systemId: "twodsix", systemVersion: "7.5.2"};
const levels = [1, 2, 3];
const physical = ["strength", "dexterity", "endurance"];
const ownerHover = 20;

async function readJson(path) {
  return JSON.parse(await readFile(path, "utf8"));
}

function requireText(value, name) {
  assert.equal(typeof value, "string", name);
  assert.ok(value.trim().length, name);
}

function makeFolder(stableId, key, name, index) {
  const id = stableId("folder:" + key);
  return {
    _id: id,
    _key: "!folders!" + id,
    name,
    type: "Actor",
    sorting: "a",
    sort: index * 100000,
    folder: null,
    _stats: buildVersions
  };
}

function makeItem(stableId, catalogueKey, actorId, key, gear, index) {
  const id = stableId("item:" + catalogueKey + ":" + key);
  return {
    _id: id,
    _key: "!actors.items!" + actorId + "." + id,
    name: gear.name,
    type: gear.type,
    img: iconRoot + "/" + gear.icon,
    system: gear.system ?? {},
    effects: [],
    sort: index * 100000,
    _stats: buildVersions
  };
}

function roleTokenPath(role) {
  return `assets/tokens/${role.key}.webp`;
}

function makeGenericActor(stableId, role, level, folderId, gearBook) {
  const catalogueKey = role.key + "-l" + level;
  const primaryAocId = stableId("aoc:" + role.key + ":primary");
  const aocs = {[primaryAocId]: {...role.primary, dm: level}};
  const secondary = role.secondary;
  const secondaryDm = secondary?.dms[level - 1];
  if (secondaryDm != null) {
    const secondaryAocId = stableId("aoc:" + role.key + ":" + secondary.key);
    aocs[secondaryAocId] = {label: secondary.label, dm: secondaryDm, scope: secondary.scope};
  }

  const {title, cue} = role.versions[level - 1];
  return makeActor(stableId, {
    catalogueKey,
    name: role.role + " — L" + level + " — " + title,
    tokenName: title,
    folderId,
    icon: role.icon,
    tokenImage: `modules/${sheetModuleId}/${roleTokenPath(role)}`,
    characteristics: role.characteristics,
    gear: role.gear.map(key => [key, gearBook[key]]),
    profile: {schemaVersion: 1, role: role.role, cue, primaryAocId, aocs, catalogueKey}
  });
}

function makeActor(stableId, actor) {
  const {catalogueKey, name, tokenName, folderId, icon, characteristics, gear, profile} = actor;
  const id = stableId("actor:" + catalogueKey);
  const img = iconRoot + "/" + icon;
  const hits = characteristics.reduce((sum, score) => sum + score, 0);
  return {
    _id: id,
    _key: "!actors!" + id,
    name,
    type: "traveller",
    folder: folderId,
    img,
    system: {
      characteristics: Object.fromEntries(physical.map((key, index) => [
        key, {value: characteristics[index], damage: 0}
      ])),
      hits: {value: hits, max: hits, min: 0, lastDelta: 0}
    },
    prototypeToken: {
      name: tokenName,
      texture: {src: actor.tokenImage},
      actorLink: false,
      appendNumber: true,
      disposition: 0,
      displayName: ownerHover,
      displayBars: ownerHover,
      bar1: {attribute: "hits"}
    },
    items: gear.map(([key, item], index) => makeItem(stableId, catalogueKey, id, key, item, index)),
    effects: [],
    ownership: {default: 0},
    flags: {
      core: {sheetClass: sheetModuleId + ".TrivialCharacterSheet"},
      [sheetModuleId]: {profile}
    },
    _stats: buildVersions
  };
}

function checkCatalogue(folders, roles, gearBook) {
  assert.equal(Object.keys(folders).length, 6, "Six occupation folders");
  assert.equal(roles.length, 18, "Eighteen occupations");
  assert.equal(new Set(roles.map(role => role.key)).size, 18, "Unique role keys");
  for (const [folder, title] of Object.entries(folders)) {
    requireText(title, folder);
    assert.equal(roles.filter(role => role.folder === folder).length, 3, title + " contains three roles");
  }
  for (const [key, gear] of Object.entries(gearBook)) {
    requireText(gear.name, key);
    requireText(gear.icon, key);
    assert.ok(["armor", "equipment", "weapon"].includes(gear.type), key + " uses a native item type");
    if (gear.type === "armor") {
      assert.ok(Number.isInteger(gear.system?.armor) && gear.system.armor > 0, key + " protection");
      assert.equal(gear.system.equipped, "equipped", key + " starts worn");
    }
    if (gear.type === "weapon") {
      assert.match(gear.system?.damage, /^\d+d6([+-]\d+)?$/, key + " damage formula");
    }
  }
  const secondaryRatings = {};
  const cues = new Set();
  for (const role of roles) {
    requireText(role.key, role.role);
    requireText(role.role, role.key);
    requireText(role.icon, role.key);
    requireText(role.primary?.label, role.key);
    requireText(role.primary?.scope, role.key);
    assert.ok(Object.hasOwn(folders, role.folder), role.key + " folder");
    assert.equal(role.characteristics.length, 3, role.key + " physical scores");
    assert.ok(role.characteristics.every(score => Number.isInteger(score) && score > 0), role.key + " score values");
    assert.ok(role.gear.length > 0 && new Set(role.gear).size === role.gear.length, role.key + " distinct items");
    assert.ok(role.gear.every(key => Object.hasOwn(gearBook, key)), role.key + " equipment keys");
    assert.equal(role.versions.length, levels.length, role.key + " levels");
    for (const {title, cue} of role.versions) {
      requireText(title, role.key);
      requireText(cue, role.key);
      assert.ok(!cues.has(cue), title + " unique encounter cue");
      cues.add(cue);
    }
    if (role.secondary) {
      requireText(role.secondary.key, role.key);
      requireText(role.secondary.label, role.key);
      requireText(role.secondary.scope, role.key);
      secondaryRatings[role.key] = role.secondary.dms;
    }
  }
  assert.deepEqual(secondaryRatings, {
    "naval-rating": [0, 1, 2],
    "field-medic": [0, 1, 1],
    "port-broker": [null, null, 1]
  }, "Secondary Area of Competence ratings");
}

async function checkPack(pack, extraction, documents) {
  await extractPack(pack, extraction);
  const entries = await readdir(extraction);
  const actual = await Promise.all(entries.map(name => readJson(join(extraction, name))));
  const byKey = entries => new Map(entries.map(entry => [entry._key, entry]));
  assert.equal(actual.length, documents.length, "Extracted document count");
  assert.deepEqual(byKey(actual), byKey(documents), "Actor, Folder, embedded Item and flag round trip");
}

async function publishPack(packPath, stage, compiled) {
  const previous = join(stage, "previous");
  let hadPrevious = false;
  try {
    await rename(packPath, previous);
    hadPrevious = true;
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }

  try {
    await rename(compiled, packPath);
  } catch (error) {
    if (hadPrevious) await rename(previous, packPath);
    throw error;
  }
}

async function genericCatalogue(stableId) {
  const [{folders, roles}, gearBook] = await Promise.all([
    readJson(join(root, "content", "roles.json")),
    readJson(join(root, "content", "gear.json"))
  ]);
  checkCatalogue(folders, roles, gearBook);
  await Promise.all(roles.map(async role => {
    assert.match(role.key, /^[a-z0-9]+(?:-[a-z0-9]+)*$/, role.role);
    const image = await readFile(join(root, sheetModuleId, roleTokenPath(role)));
    assert.equal(image.toString("ascii", 0, 4), "RIFF", role.key + " token header");
    assert.equal(image.toString("ascii", 8, 12), "WEBP", role.key + " token format");
  }));

  const folderDocs = Object.entries(folders).map(([key, name], index) => makeFolder(stableId, key, name, index));
  const folderIds = new Map(Object.keys(folders).map((key, index) => [key, folderDocs[index]._id]));
  const actors = roles.flatMap(role => levels.map(level => makeGenericActor(stableId, role, level, folderIds.get(role.folder), gearBook)));
  return {folderDocs, actors};
}

async function build({check}) {
  const moduleId = sheetModuleId;
  const manifest = await readJson(join(root, moduleId, "module.json"));
  const pack = manifest.packs[0];
  const packRoot = join(root, moduleId, "packs");
  const packPath = join(root, moduleId, pack.path);
  const buildLock = join(packRoot, ".build-lock");
  const stableId = key => createHash("sha256").update(moduleId + ":" + key).digest("hex").slice(0, 16);
  const {folderDocs, actors} = await genericCatalogue(stableId);
  const documents = [...folderDocs, ...actors];
  assert.equal(new Set(documents.map(doc => doc._id)).size, documents.length, "Stable document IDs are unique");

  await mkdir(packRoot, {recursive: true});
  try {
    await mkdir(buildLock);
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
    throw new Error("Another Trivial Characters pack build or check is in progress.", {cause: error});
  }
  let stage;
  try {
    stage = await mkdtemp(join(packRoot, ".build-"));
    const compiled = join(stage, "compiled");
    const checkCopy = join(stage, "check");
    if (check) {
      await cp(packPath, checkCopy, {recursive: true});
    } else {
      const source = join(stage, "source");
      await mkdir(source);
      await Promise.all(documents.map(doc => writeFile(join(source, doc._id + ".json"), JSON.stringify(doc))));
      await compilePack(source, compiled);
      await cp(compiled, checkCopy, {recursive: true});
    }
    await checkPack(checkCopy, join(stage, "extracted"), documents);

    if (!check) {
      // The actual LevelDB data files stay with the pack. These files are regenerated by the database.
      await Promise.all(["LOCK", "LOG", "LOG.old"].map(name => rm(join(compiled, name), {force: true})));
      await publishPack(packPath, stage, compiled);
    }
  } finally {
    if (stage) await rm(stage, {recursive: true, force: true});
    await rm(buildLock, {recursive: true, force: true});
  }

  console.log("Verified " + actors.length + " Actors and " + folderDocs.length + " folders in " + pack.label + ".");
}

assert.ok(process.argv.length === 2 || (process.argv.length === 3 && process.argv[2] === "--check"),
  "Usage: node scripts/build-pack.mjs [--check]");
await build({check: process.argv[2] === "--check"});
