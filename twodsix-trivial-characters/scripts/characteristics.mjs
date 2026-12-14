// Match Twodsix's Traveller damage tracks. A display label is never a roll code.
export function getCharacteristics(actor) {
  const stats = actor.system.characteristics;
  const rows = [];
  function add(key, short, tracksDamage, rollCode = null) {
    const { value, current, damage } = stats[key];
    rows.push({ key, short, value, current, damage, tracksDamage, rollCode });
  }
  if (game.settings.get("twodsix", "lifebloodInsteadOfCharacteristics")) {
    add("endurance", stats.endurance.displayShortLabel || "END", true);
    add("strength", game.i18n.localize("TWODSIX.Actor.Characteristics.LFB"), true);
    if (game.settings.get("twodsix", "showContaminationBelowLifeblood")) {
      add("psionicStrength", game.i18n.localize("TWODSIX.Actor.Characteristics.CTM"), false);
    }
    return rows;
  }

  const separatePools = game.settings.get("twodsix", "showLifebloodStamina");
  for (const [key, code] of [["strength", "STR"], ["dexterity", "DEX"], ["endurance", "END"]]) {
    add(key, stats[key].displayShortLabel || code, !separatePools, code);
  }
  if (separatePools) {
    add("stamina", game.i18n.localize("TWODSIX.Actor.Stamina"), true);
    add("lifeblood", game.i18n.localize("TWODSIX.Actor.Lifeblood"), true);
  }
  return rows;
}
