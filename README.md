# Trivial Characters for Twodsix

This Foundry VTT module adds a compact NPC sheet and an Actor compendium with 54 original characters. It targets Foundry VTT 14.370 and Twodsix 7.5.2.

<img width="604" height="789" alt="image" src="https://github.com/user-attachments/assets/3d77a512-3be7-4a6f-b5c9-fc35f305d3cf" />

## Install and use

1. In **Foundry Setup → Add-on Modules → Install Module**, paste the [manifest URL](https://github.com/GuinivereJane/twodsix-trivial-characters/releases/latest/download/module.json) and click **Install**.
2. In a Twodsix world, open **Game Settings → Manage Modules** and enable **Trivial Characters for Twodsix**.
3. Open the **Trivial Characters** Actor compendium. Import a character to the Actors directory, then drag that actor onto the scene for each NPC you need. The supplied actors use unlinked tokens, so each copy tracks its own wounds.
4. For a blank sheet, select **Create Trivial Character** in the Actors directory. For an existing Traveller, choose **Trivial Character** in the sheet configuration menu.

Click an **Area of Competence** to use its combined skill and characteristic DM. The referee can select a different area, change the difficulty, or add a situational DM. A physical score opens Twodsix’s characteristic check. A successful weapon check offers **Roll damage** in chat. Weapons and armour use native Twodsix items.

The pack’s L1, L2 and L3 labels represent the primary area’s +1, +2 and +3 ratings. The sheet supports independently rated secondary areas and ratings from +0 to +6.

## Top-down tokens

All 54 compendium actors have a transparent 512 × 512 WebP as their default token. The three levels of each occupation share one design. Character sheets keep their original icons.

Fresh imports use the new artwork automatically. Updating the module leaves existing world actors and placed tokens unchanged. To keep your edits to a world actor, open **Prototype Token → Appearance** and select its matching image under `modules/twodsix-trivial-characters/assets/tokens/`.

## Build from source

Run these commands in the project root with Node.js 22.13 or newer. The Foundry v14 server runs on Node 24.

```sh
npm ci
npm run build
npm run check:pack
node --test tests/rolls.test.mjs
```

The roster and equipment sources are in `content/`. The pack builder generates stable Foundry IDs and verifies the compiled pack by extracting it and comparing the resulting documents. The installable folder is `twodsix-trivial-characters/`. Close the Foundry test server before replacing an installed pack.

## Verified on Foundry 14.370 and Twodsix 7.5.2

- The release ZIP installs and opens in a disposable Twodsix world. All 54 Actors and six folders load.
- Blank character creation, cancellation, alternate sheet selection, editable gear drops, secondary +0 ratings, and primary area reassignment work in the browser.
- An Area of Competence check uses its combined DM once. Automated tests cover both difficulty modes, ties, and the world’s Effect-to-damage switch.
- Two unlinked copies of an Actor retain independent physical scores and wounds. An attack from a synthetic token uses that token’s native weapon damage.
- Browser tests cover a player’s read-only sheet and public, GM, blind, and self chat. Disabling the module lets an imported Actor open on the default Traveller sheet.

The sheet follows the Trivial Characters rules in *Journal of the Travellers’ Aid Society*, Volume 17, pp. 4–9. The compendium uses original NPCs and encounter cues.
