# NeoForge 21.4 and later

Applies when `neo_version` is 21.4 or later, which covers Minecraft 1.21.4 onward, including the 26.x releases. Each API introduced after 21.4 is marked with its version. These APIs keep changing between releases, so the docs page for the repo's exact version on `docs.neoforged.net` takes precedence over this file wherever the two differ.

## Events

`@EventBusSubscriber` subscribes each handler to the bus its event belongs to, so the annotation sets `modid` and leaves out `bus`.

## Registration

Block and item properties hold the object's registry ID. Blocks register through `DeferredRegister.Blocks#registerBlock` and items through `DeferredRegister.Items#registerItem`, `registerSimpleItem`, or `registerSimpleBlockItem`, which set the ID before calling the factory.

## Data generation

- The data run keeps the name `data` and uses the `clientData()` run type, with `--all`. `GatherDataEvent` is split into `GatherDataEvent.Client` and `GatherDataEvent.Server`, and one handler for `GatherDataEvent.Client`, in a subscriber with `value = Dist.CLIENT`, registers every provider.
- Through 26.2, the handler calls `event.createDatapackRegistryObjects(builder)` before registering any other provider, which makes every later lookup from the event contain the mod's datapack entries.
- Providers register through `event.createProvider(...)`, which passes the `PackOutput` and lookup to the provider's constructor. Block and item tags register together through `event.createBlockAndItemTags(...)`. Through 21.5 the item tags extend `ItemTagsProvider` and mirror a block tag with `copy(blockTag, itemTag)`. By 21.8 they extend `BlockTagCopyingItemTagProvider`.
- Models, blockstates, and client items all come from one `ModelProvider` that overrides `registerModels(BlockModelGenerators, ItemModelGenerators)`. A `BlockItem` with no generated client item gets one that points at its block model. A missing texture slot or a duplicate model fails the run. `getKnownBlocks()` and `getKnownItems()` drive the provider's model validation. They keep their defaults when one provider covers the whole mod. A provider that covers part of it returns exactly the entries it generates, or an empty stream.
- Recipes come from a `RecipeProvider` that overrides `buildRecipes()`, registered through a nested class extending `RecipeProvider.Runner` through 26.2.
- On 26.3, recipes, loot tables, and advancements are reloadable datapack registries, filled by registry bootstraps rather than data providers. From 26.3.0.58, a handler for `GatherDataRegistryEntriesEvent` adds them with `event.recipe(ModRecipes::new)` and `event.lootTable(new LootTableProvider.SubProviderEntry(ModBlockLoot::new, LootContextParamSets.BLOCK))`, and adds every other datapack registry with `event.add(...)`. Earlier 26.3 builds use `createReloadableRegistryObjects(builder)` and `createWorldRegistryObjects(builder)` on `GatherDataEvent`.

## GameTests

- On 21.4, GameTests use the annotations described in `neoforge-21.1.md`.
- From 21.5, a GameTest has three parts. The test function is registered through a `DeferredRegister` on `BuiltInRegistries.TEST_FUNCTION`. The test instance and its environment are datapack entries in `Registries.TEST_INSTANCE` and `Registries.TEST_ENVIRONMENT`, generated through the `RegistrySetBuilder`. The test instance's `ResourceKey` path is the snake case name from `neoforge.md`.
