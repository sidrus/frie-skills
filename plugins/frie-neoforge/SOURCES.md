# Sources

No skill loads this file. It records where each practice in `frie-neoforge` comes from, so a rule can be checked against its source when it is questioned. A rule listed under Preferences is Brandon's own choice and needs no source.

## Checked against the page

Each of these was read on 2026-12-23 and supports the rule beside it.

| Rule | Source |
|---|---|
| Events, their two buses, and `@EventBusSubscriber` | NeoForge 1.21.1, Events: https://docs.neoforged.net/docs/1.21.1/concepts/events/ |
| Registration through `DeferredRegister` | NeoForge 1.21.1, Registries: https://docs.neoforged.net/docs/1.21.1/concepts/registries/ |
| The 21.1 data run and its providers | NeoForge 1.21.1, Resources: https://docs.neoforged.net/docs/1.21.1/resources/. Models: https://docs.neoforged.net/docs/1.21.1/resources/client/models/datagen/. Loot tables: https://docs.neoforged.net/docs/1.21.1/resources/server/loottables/ |
| The 21.4 data run, `ModelProvider`, and recipe runner | NeoForge 1.21.4, Resources: https://docs.neoforged.net/docs/1.21.4/resources/. Models: https://docs.neoforged.net/docs/1.21.4/resources/client/models/datagen/. Recipes: https://docs.neoforged.net/docs/1.21.4/resources/server/recipes/ |
| Registry IDs in block and item properties from 21.4 | NeoForge 1.21.4, Blocks: https://docs.neoforged.net/docs/1.21.4/blocks/. Items: https://docs.neoforged.net/docs/1.21.4/items/ |
| Item tags copy block tags with `copy` through 21.5, and with `BlockTagCopyingItemTagProvider` by 21.8 | NeoForge, Tags: https://docs.neoforged.net/docs/1.21.5/resources/server/tags/ and https://docs.neoforged.net/docs/1.21.8/resources/server/tags/ |
| GameTest annotations through 21.4, and registered test functions from 21.5 | NeoForge, Game Tests: https://docs.neoforged.net/docs/1.21.1/misc/gametest/ and https://docs.neoforged.net/docs/1.21.5/misc/gametest/ |
| Physical and logical sides, and payload handlers | NeoForge, Sides: https://docs.neoforged.net/docs/concepts/sides/. Payloads: https://docs.neoforged.net/docs/networking/payload/ |
| `SavedData` and data attachments | NeoForge 1.21.1: https://docs.neoforged.net/docs/1.21.1/datastorage/saveddata/ and https://docs.neoforged.net/docs/1.21.1/datastorage/attachments/ |
| Unit tests through ModDevGradle | ModDevGradle README: https://github.com/neoforged/ModDevGradle |

## Not checked

| Rule | What is missing |
|---|---|
| Later providers take `getRegistryProvider()` on 21.1 | The pages read don't show it. |
| `getKnownBlocks()` and `getKnownItems()` drive model validation on 21.4 | The pages read don't show it. |
| Recipes and loot tables register as registry bootstraps on 26.3 | The docs covered versions up to 26.1 on the day they were read. |
| Per-world statics are cleared on `ServerStoppedEvent` | No page was read. |

## Preferences

- Packages named for features.
- Generated output in its own source folder, tracked by git.
- A mixin as the last resort.
- An explicit recipe ID that includes the recipe type.
