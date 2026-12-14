# Trivial Characters for Twodsix

This Foundry VTT module adds a compact NPC sheet and an Actor compendium with 54 original characters.

**Trivial Characters 1.1.0 is compatible with all 15 named ruleset presets in Twodsix 7.7.3**, including Mongoose Traveller 2e, Classic Traveller and the Cepheus family. The sheet follows your world’s difficulty table, natural 2 and 12 rule, and wound tracks.

The NPCs come with science-fiction equipment. You may need to adapt their gear to your setting, especially armour in Classic Traveller and Cepheus Universal. See [Twodsix rules and quick checks](#twodsix-rules-and-quick-checks) for details.

**Requirements** — Foundry VTT 14 and Twodsix 7.5.2 or later. [Tested on Foundry 14.370 with Twodsix 7.7.3](#compatibility-checks-for-110).

<img width="604" height="789" alt="image" src="https://github.com/user-attachments/assets/3d77a512-3be7-4a6f-b5c9-fc35f305d3cf" />

## Install and use

1. In **Foundry Setup → Add-on Modules → Install Module**, paste the [manifest URL](https://github.com/GuinivereJane/twodsix-trivial-characters/releases/latest/download/module.json) and click **Install**.
2. In a Twodsix world, open **Game Settings → Manage Modules** and enable **Trivial Characters for Twodsix**.
3. Open the **Trivial Characters** Actor compendium. Import a character to the Actors directory, then drag that actor onto the scene for each NPC you need. The supplied actors use unlinked tokens, so each copy tracks its own wounds.
4. For a blank sheet, select **Create Trivial Character** in the Actors directory. For an existing Traveller, choose **Trivial Character** in the sheet configuration menu.

Click an **Area of Competence** to use its combined skill and characteristic DM. The referee can select a different area, change the difficulty, or add a situational DM. A rollable physical score opens Twodsix’s characteristic check. A successful weapon check offers **Roll damage** in chat. Weapons and armour use native Twodsix items.

The pack’s L1, L2 and L3 labels represent the primary area’s +1, +2 and +3 ratings. The sheet supports independently rated secondary areas and ratings from +0 to +6.

## Twodsix rules and quick checks

Each quick check rolls 2d6 with one combined Area of Competence and the situational DM. The dialog reads the world's difficulty list and target or modifier setting. When the natural roll rule is enabled, a natural 2 can turn a success into a failure and a natural 12 can turn a failure into a success. The chat card explains any change.

For a successful attack, use **Roll damage** on the attack card. Twodsix 7.7.0 and later handle Effect in the item roll. On earlier versions the module supplies the bonus. Standalone damage has zero Effect. Apply damage from the resulting damage card. The generic chat context menu on the original check can use its full roll total.

- The sheet shows STR, DEX and END for ordinary wounds. Deluxe, Deluxe Enhanced and Light Upgraded use separate Stamina and Lifeblood tracks. Atom, Barbaric! and Quantum use END and Lifeblood stored in STR. Atom can also show Contamination. Heal uses the active tracks and the system's healing procedure.
- Classic Traveller needs an armour type. Enter the matchup DM manually for quick attacks. Cepheus Universal needs typed protection. Generic armour without those settings is labelled on the sheet. Use appropriate system items or edit an imported copy.
- The referee supplies situational adjustments such as wounds, encumbrance, cover and range. For native roll variants, automated attack options or skills such as Tactics used by initiative, switch to the full Traveller sheet. Area ratings do not create native skills.

## Top-down tokens

All 54 compendium actors have a transparent 512 × 512 WebP as their default token. The three levels of each occupation share one design. Character sheets keep their original icons.

Fresh imports use the new artwork automatically. Updating the module leaves existing world actors and placed tokens unchanged. To keep your edits to a world actor, open **Prototype Token → Appearance** and select its matching image under `modules/twodsix-trivial-characters/assets/tokens/`.

## Build from source

Run these commands in the project root with Node.js 22.13 or newer. The Foundry v14 server runs on Node 24.

```sh
npm ci
npm run build
npm run check:pack
npm test
```

The roster and equipment sources are in `content/`. The pack builder generates stable Foundry IDs and verifies the compiled pack by extracting it and comparing the resulting documents. The installable folder is `twodsix-trivial-characters/`. Close the Foundry test server before replacing an installed pack.

## Compatibility checks for 1.1.0

On Foundry 14.370 with Twodsix 7.7.3, the packaged module loaded all 54 actors, six folders and 18 token images. For each of the 15 named presets, we applied the full preset, reloaded the world, imported an Infantry Trooper and tested an Area of Competence check, an attack, the chat damage roll and healing.

Additional checks covered natural 2 and 12 overrides and Mongoose 2e damage with Effect enabled and disabled. We also compared quick-roll totals and outcomes with Twodsix 7.5.2 and 7.7.3 across all six difficulty lists.

## Earlier verification on Foundry 14.370 and Twodsix 7.5.2

- The release ZIP installs and opens in a disposable Twodsix world. All 54 Actors and six folders load.
- Blank character creation, cancellation, alternate sheet selection, editable gear drops, secondary +0 ratings, and primary area reassignment work in the browser.
- An Area of Competence check uses its combined DM once. Automated tests cover both difficulty modes, ties, and the world’s Effect-to-damage switch.
- Two unlinked copies of an Actor retain independent physical scores and wounds. An attack from a synthetic token uses that token’s native weapon damage.
- Browser tests cover a player’s read-only sheet and public, GM, blind, and self chat. Disabling the module lets an imported Actor open on the default Traveller sheet.

The sheet follows the Trivial Characters rules in *Journal of the Travellers’ Aid Society*, Volume 17, pp. 4–9. The compendium uses original NPCs and encounter cues.
