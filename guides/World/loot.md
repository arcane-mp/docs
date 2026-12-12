---
title: Loot
description: Place chests, moonstone deposits and foragables the server owns, decide what each player finds in them, refill them, refuse the game's own loot, turn off the Field Guide's collectables on a client, or run the game's own deposits and foragables from the server.
sidebar:
  order: 530
---

Players loot the world the game's way: they open chests with F, break moonstone deposits with a spell and pick up foragables with F. The server can own any of these, so that what they hold, who can take it and when it refills are your resource's to decide. It can also take over the moonstone deposits and foragables the game spawns across Overland, so that every player shares them.

## Placing a lootable

```js
// server/main.js
const chestId = Lootables.place("chest", x, y, z, 90, {
  items: [{ itemId: "Edurus", count: 2 }, { itemId: "LacewingFlies", count: 5 }],
});
```

`Lootables.place(kind, x, y, z, yaw, options)` places a lootable for every player and returns its id, or 0 if it could not be placed. `kind` is `"chest"`, `"moonstone"` or `"foragable"`.

| Option | Meaning |
| --- | --- |
| `items` | What it holds, as `{ itemId, count }` entries with ids from the [inventory catalog](/guides/players/inventory/#reading) |
| `locked` | A locked lootable offers nothing to take |
| `mode` | `"shared"` (the default): a take empties it for everyone. `"perPlayer"`: a take empties it only for the player who took it. |
| `open` | Chests only: holds the lid open or shut, as `Lootables.setOpen` does. Left out, the game moves it. |
| `model` | The Blueprint to show. It defaults to a Hogwarts chest, a small moonstone deposit, or the foragable plant that gives the item. |
| `virtualWorld`, `map` | The [virtual world](/guides/core-concepts/virtual-worlds/#loot-zones-and-sounds) to place it in, and the map that world is in, by its `areaId`. World 0 of Overland by default. |

Moonstone deposits and foragables hold plain items only, and a foragable holds a single stack. A moonstone takes one of the `BP_Moonstone_S`, `_M` or `_L` Blueprints, and a foragable one of the game's five foragable Blueprints. An empty or locked moonstone shows as mined out, and an empty or locked foragable as picked.

`Lootables.get(id)` and `Lootables.list()` describe lootables, and `Lootables.remove(id)` removes one from every player.

## Taking items

When a player takes from a lootable, the server accepts the take only up to what that player sees in it, and adds the items to their [inventory](/guides/players/inventory/) by itself. Then `lootableTaken` fires with the player, the lootable's id and the items they took:

```js
// server/main.js
Events.on("lootableTaken", (player, lootableId, items) => {
  if (lootableId !== chestId) return;
  const total = items.reduce((sum, item) => sum + item.count, 0);
  Chat.sendToAll(`${player.nickname} looted the treasure chest (${total} items).`);
  setTimeout(() => Lootables.setItems(chestId, [{ itemId: "Edurus", count: 2 }]), 10 * 60 * 1000);
});
```

The server also checks where the taker stands. A take counts only from a player the lootable is streamed to, within 25 metres of it, or 150 metres of a moonstone deposit, which a spell breaks from a distance. One reported from further away is refused and raises no event, so a modified client cannot claim loot from across the map.

Who may loot what, when a lootable refills and whether its contents survive a restart are all up to your resource. Lootables are not saved: a restart removes them, so place them again when your resource starts.

| Call | Changes, for every player without a view |
| --- | --- |
| `Lootables.setItems(id, items)` | What it holds; an empty list empties it |
| `Lootables.setLocked(id, locked)` | Whether it can be taken from |
| `Lootables.setMode(id, mode)` | `"shared"` or `"perPlayer"` |
| `Lootables.setOpen(id, open)` | Swings a chest's lid open, with its sound, or shut, and holds it there. An empty chest stays shut, the lid swings back after a player loots it, and a chest that streams in shows the lid already there. It throws for a moonstone or a foragable. |

## What one player sees

`Lootables.setView(id, player, view)` overrides what one player finds in a lootable: its `items`, whether it is `locked`, or both. Fields you leave out keep the lootable's own value, and `null` drops the view. A view lasts for the player's connection, so re-apply views when a player rejoins if they should last longer.

```js
// server/main.js
function showDailyReward(player, alreadyClaimed) {
  Lootables.setView(chestId, player, alreadyClaimed ? { items: [] } : { items: [{ itemId: "Edurus", count: 1 }] });
}
```

`Lootables.getView(id, player)` returns a player's view, or `null` when they see the lootable's own contents.

## Refusing the game's own loot

The game places its own chests, coin pouches, Knut stacks, moonstone deposits, foragables and item pickups everywhere, and each player's game spawns and empties them separately. Each player's client decides which of them that player may take: it raises `worldLootRequest(loot)` for each one, and a handler returning `false` refuses it. To make your lootables the only loot, refuse everything:

```js
// client/main.js
Events.on("worldLootRequest", () => false);
```

A refused chest, pouch or pickup stays where it is, but offers no prompt or outline, and pressing F at it does nothing. A refused moonstone deposit breaks without paying out. Your own lootables are never asked about, and neither are Room of Requirement storage and quest containers.

`loot` says what is being asked about. `kind` is `"chest"`, `"pouch"`, `"coins"` (loose Knut stacks), `"foragable"`, `"moonstone"` or `"item"` (keys, notes, potions and other pickups); `item` and `count` are what a pickup grants, and `actor`, `class` and `position` say which one it is. A client asks about each one once, as it loads or offers its prompt, and keeps the answer until `WorldLoot.refresh()` asks again, so call it when what your handler decides on changes:

```js
// client/main.js
// The server sets World.state "noCoins" to take the game's coins away, and to give them back.
Events.on("worldLootRequest", (loot) => !(loot.kind === "coins" && World.state?.get("noCoins")));
Events.on("entityStateChange", (entity, key) => {
  if (entity.id === World.stateId && key === "noCoins") WorldLoot.refresh();
});
```

Handlers run synchronously, so answer straight away: a returned Promise refuses nothing. Refusing moonstones and foragables only stops the player taking them; to take them out of the world, set their [loot policy](#the-games-own-deposits-and-foragables).

### Field Guide collectables

The Field Guide pages and flying books scattered through the world are the game's collectables. A client script turns them off for its own player with `World.setCollectablePolicy(true, families)`, without writing anything to the player's save:

```js
// client/main.js
World.setCollectablePolicy(true, { flyingBooks: true, spawnedPages: true });
```

`families` names the families to act on, `fieldGuidePages`, `flyingBooks` and `spawnedPages`, and only those set `true` are touched. Leave it out to act on all three. The call returns how many of the game's actors it wrote to, and `World.collectablePolicy()` reads the setting for each family.

`World.setCollectablePolicy(false)` turns them back on, but a book or page already destroyed comes back only when its part of the world streams in again. Chests, ancient magic, astronomy, Merlin trials and balloons are separate systems, and the policy does not reach them.

## The game's own deposits and foragables

Each player's game spawns its own moonstone deposits and foragables across Overland, so every player has their own copy of each, and a deposit one player mines is still there for the next. `World.setLootPolicy(policy)` decides who spawns them, for each family:

| Policy | Moonstone deposits or foragables |
| --- | --- |
| `"native"` (the default) | Each player's game spawns its own, as in the single-player game |
| `"suppressed"` | Nobody spawns them: placed deposits and foragables are hidden too |
| `"server"` | The server runs the game's own spots as lootables every player shares |

```js
// server/main.js
Events.on("resourceStart", (resourceName) => {
  if (resourceName !== "my-gamemode") return;
  World.setLootPolicy({ moonstones: "server", foragables: "server" });
});
```

A family you leave out keeps its policy, and `World.lootPolicy` reads both. Any other value returns `false` and changes neither family. The game's own spawns are removed only from areas that load after the change, so set the policy when your resource starts. Leaving `"server"` removes every spot of that family, and returning to it places them again, stocked.

### Loot spots

Under `"server"`, every place in Overland where the game spawns a moonstone deposit or a foragable, 4,005 of them, holds a lootable the server places once for everyone, in world 0 of Overland. Each is streamed to the players within 150 metres of it, and players mine and pick them the game's way. A take empties the spot and adds the items to the taker's inventory, as a lootable's do, and the spot restocks once its kind's respawn time has passed.

Loot spots are run apart from your lootables: `Lootables.list()` leaves them out, `LootSpots` calls take a spot's id, and a take raises `lootSpotTaken(player, spotId, items)` instead of `lootableTaken`. Each spot is still placed as a lootable, and `LootSpots.getLootableId(id)` returns that lootable's id, for `Lootables.get` or `Lootables.setView`, or 0 while the spot is not placed or the id is unknown. The lootable id changes each time the spot is placed again, so look it up when you need it rather than keeping it:

```js
// server/main.js
function hideSpotFrom(player, spotId) {
  const lootableId = LootSpots.getLootableId(spotId);
  if (lootableId !== 0) Lootables.setView(lootableId, player, { items: [] });
}
```

Only Overland's spots run. Under `"server"`, as under `"suppressed"`, the game's own deposits and foragables in dungeons are hidden too, and nothing takes their place.

`LootSpots.getAll()` lists every spot, whether its family runs or not, and `LootSpots.get(id)` returns one, or `null` for an unknown id:

| Field | Meaning |
| --- | --- |
| `id` | `"<tile>:<key>"`, the same across restarts while the game keeps the spot where it is |
| `kind` | Its Blueprint's short name, one of the kinds below |
| `family` | `"moonstones"` or `"foragables"` |
| `x`, `y`, `z`, `yaw` | Where it stands |
| `enabled` | `false` once `setEnabled` took it out |
| `stocked` | Under `"shared"`, `false` from a take until it restocks |
| `restockIn` | Seconds until it restocks, 0 when stocked |

Each kind hands out one item:

| Kind | Item | The game's yield |
| --- | --- | --- |
| `Moonstone_S`, `Moonstone_M`, `Moonstone_L` | `Moonstone` | 1, 2 and 3 |
| `AshwinderEgg_Nest` | `AshwinderEggs` | 1 |
| `Horklump` | `HorklumpJuice` | 1 |
| `LacewingFly` | `LacewingFlies` | 1 |
| `LeapingToadstool` | `LeapingToadstool_Byproduct` | 1 |
| `LeechForagable` | `LeechJuice` | 1 |

`LootSpots.getKinds()` returns each kind with its `family`, the Blueprint it spawns as (`model`), its `itemId`, its current `yield` as `[min, max]`, its `respawnSeconds` and how many `spots` it has.

### Respawns, yields and sharing

| Call | What it does |
| --- | --- |
| `LootSpots.setRespawnSeconds(seconds, kind)` | How long an emptied spot stays empty, from 0 to a week. The default, 4320, is the game's 3 in-game days at the default time scale. It does not follow `World.setTimeScale`, and a spot already waiting keeps its time. |
| `LootSpots.setYield(count, kind)` | How many of its item a spot holds when it restocks, from 1 to 1000: a whole number, or `[min, max]` rolled at each restock. A stocked spot keeps what it holds until it next restocks. |
| `LootSpots.setMode(mode)` | `"shared"`, the default: a take empties the spot for everyone. `"perPlayer"`: a take empties it only for the taker, who finds it stocked again a respawn time after their own take. A change restocks every spot, and `LootSpots.mode` reads it. |
| `LootSpots.setEnabled(id, enabled)` | Takes one spot out of the world, or puts it back stocked |
| `LootSpots.reset(id)` | Restocks one spot now, for every player |

`kind` is a kind's name, `"moonstones"` or `"foragables"`, and every kind when you leave it out. Each call returns `false` for an unknown kind or id, or a value out of range. Under `"perPlayer"`, what a player emptied comes back when they reconnect.

```js
// server/main.js
Events.on("resourceStart", (resourceName) => {
  if (resourceName !== "my-gamemode") return;
  World.setLootPolicy({ moonstones: "server", foragables: "server" });
  LootSpots.setRespawnSeconds(15 * 60, "moonstones");
  LootSpots.setYield([2, 4], "foragables");
  for (const spot of LootSpots.getAll()) {
    if (inMarketSquare(spot.x, spot.y)) LootSpots.setEnabled(spot.id, false);
  }
});

Events.on("lootSpotTaken", (player, spotId, items) => {
  if (LootSpots.get(spotId)?.family !== "moonstones") return;
  const mined = items.reduce((sum, item) => sum + item.count, 0);
  addMinedMoonstones(player, mined);
});
```

Settings, empty spots and spots you took out last for the server's run and are not saved, so set them again when your resource starts.

## Where to go next

- [Inventory](/guides/players/inventory/) for what happens to taken items.
- [Objects and effects](/guides/world/objects-and-effects/) for decorating the places your loot sits.
