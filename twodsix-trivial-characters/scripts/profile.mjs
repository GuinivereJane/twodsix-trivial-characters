export const MODULE_ID = "twodsix-trivial-characters";
export const PROFILE_KEY = "profile";
export const PROFILE_SCHEMA_VERSION = 1;
export const SHEET_ID = `${MODULE_ID}.TrivialCharacterSheet`;

export function createEmptyProfile() {
  return { schemaVersion: PROFILE_SCHEMA_VERSION, role: "", cue: "", primaryAocId: null, aocs: {} };
}

export function getProfile(actor) {
  const profile = actor.getFlag(MODULE_ID, PROFILE_KEY);
  return { ...createEmptyProfile(), ...profile, aocs: { ...profile?.aocs } };
}
