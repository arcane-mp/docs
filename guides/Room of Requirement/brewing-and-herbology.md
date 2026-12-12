---
title: Brewing and herbology
description: Turn off the game's own menus at a room's potion stations, planters and looms, place cauldrons and herb plots the server owns and drive their brews and crops, and read what a player's game believes about its cauldrons and plots.
sidebar:
  order: 590
---

The Room of Requirement's stations are where players brew potions, grow plants and upgrade gear. The server can leave them to the game, take them over with prompts of your own, and keep cauldrons and herb plots of its own, in a room or anywhere else, whose state is the same for every player.

## The room's stations

The stations players conjure in a room offer the game's own F prompt and menu. `Sanctuary.setNativeStations(false)` on the server takes them away from every station, in every room and for every player, so your script can run its own brewing, herbology or gear upgrades there instead. Give it a list of kinds, `"planter"`, `"potionStation"` or `"loom"`, to change only those:

```js
// server/main.js
// The room's potion stations run our own brewing; planters and looms stay the game's.
Sanctuary.setNativeStations(false, ["potionStation"]);
```

`Sanctuary.nativeStations(types)` tells you whether every kind you name, or every kind when you name none, still offers the game's menu. Both are on by default.

With the game's interaction gone, the client's [`objectInteracted`](/guides/world/level-objects/#when-a-player-presses-f) does not fire on those stations either, so show a prompt of your own: on the client, `Sanctuary.objects()` lists the room's objects with each one's `type`, its registry id, and its position. Cauldrons from `Brewing.place` and plots from `Herbology.place` keep the game's menu whatever this setting says.

## Cauldrons the server owns

`Brewing.place(uid, registryId, x, y, z, yaw, options)` places a cauldron the server owns, or replaces the one under that `uid`, and every client gets it. The `uid` is yours to choose, and must not be 0. `registryId` is the Transfiguration registry id of the station to spawn. An empty `registryId` spawns nothing and takes over a cauldron the level already has instead, given the level cauldron's own `uid`. Like an entity, a cauldron goes in world 0 of Overland unless `options` names a `virtualWorld` and a `map` (an [`areaId`](/guides/core-concepts/virtual-worlds/#worlds-and-maps)).

`Brewing.get(uid)` reads one cauldron and `Brewing.list()` all of them:

| Field | Meaning |
| --- | --- |
| `uid`, `registryId` | As you placed it |
| `x`, `y`, `z`, `yaw` | Where it stands |
| `state` | 0 for nothing, 1 while brewing, 2 once brewed |
| `potionId` | The potion it brews |
| `yield` | Potions waiting to be collected |
| `remainingMs` | The brewing time left, as the server keeps it |
| `brewerId` | The entity id of the player who started the brew |

`Brewing.set(uid, patch)` writes any of `state`, `potionId`, `yield`, `remainingMs` and `brewerId`, and leaves the rest alone. `Brewing.remove(uid)` takes the cauldron away for everyone.

```js
// server/main.js
// Finish a brew at once, with three potions to collect.
function finishBrew(uid) {
  const cauldron = Brewing.get(uid);
  if (!cauldron || cauldron.state !== 1) return false;
  return Brewing.set(uid, { state: 2, remainingMs: 0, yield: 3 });
}
```

## Herb plots the server owns

`Herbology.place(plotSize, x, y, z, options)` places a herb plot the server owns, `"Small_Plant"`, `"Medium_Plant"` or `"Large_Plant"`, and returns its `uid`, or 0 when it fails. You do not choose a plot's `uid`: it comes from its coordinates alone, so placing a plot where one stands replaces it, in any world. `Herbology.uidAt(x, y, z)` gives the `uid` a plot there would have, without placing one. `options` takes a `virtualWorld` and a `map`, as for a cauldron.

`Herbology.get(uid)` and `Herbology.list()` read plots: their `uid`, `plotSize` and position, the `plantId` growing there, empty on a bare plot, the `fertilizerId` applied, the growth `state`, 0 bare, 1 growing, 2 grown or 4 regrowing, `progress` from 0 to 1, and `gardenerId`, the entity id of the player who planted it.

| Call | Does |
| --- | --- |
| `Herbology.plant(uid, plantId, gardenerId)` | Plants into an empty plot; refused while something grows there |
| `Herbology.fertilize(uid, fertilizerId)` | Fertilises a planted plot; refused when it already is, since the bonus would stack |
| `Herbology.harvest(uid, multiHarvestable)` | Takes the crop; refused unless the plot is grown, so two players cannot collect it twice |
| `Herbology.clear(uid)` | Empties the plot back to bare earth |
| `Herbology.setGrowth(uid, state, progress)` | Writes the growth state directly; a `state` of 3 is written as 4 |
| `Herbology.remove(uid)` | Takes the plot away for everyone |

Each returns whether it went through.

```js
// server/main.js
// A plot by the greenhouse, placed once and kept growing.
const BED = { x: 41200, y: -18350, z: -1210 };

function plantBed(plantId, player) {
  let uid = Herbology.uidAt(BED);
  if (!Herbology.get(uid)) uid = Herbology.place("Medium_Plant", BED);
  return uid !== 0 && Herbology.plant(uid, plantId, player.id);
}

function ripenAll() {
  for (const plot of Herbology.list()) {
    if (plot.state === 1) Herbology.setGrowth(plot.uid, 2, 1);
  }
}
```

## What a player does at them

A client raises `brewingInput` when its player begins, collects or destroys a potion at a cauldron, and `herbInput` when they plant, fertilise, harvest or destroy at a plot. Each carries JSON text to parse; the [event catalog](/guides/core-concepts/events/) lists its fields. They come from that player's game, so a script that acts on them on the server treats them as the client's claim:

```js
// client/main.js
Events.on("herbInput", (payloadJson) => Events.emitServer("garden:input", payloadJson));
```

## A player's own view

A client's `Brewing` and `Herbology` read the cauldrons and plots the player's game has loaded, as that game sees them. The server's state reaches them by replication, so these are for seeing what a player's game believes, such as when it and the server disagree.

`Herbology.plots()` lists the loaded plots, and `Herbology.state(plot)` reads one, by its index in that list or by its `plotUid` as a string. Each carries its growth state as a number and as `stateName`, the plant and fertiliser, `progress`, the `remainingSec` of its growth, what a harvest would `yield`, whether it is `inSanctuary`, in the Room of Requirement, and its position and distance from the player.

`Brewing.sites()` lists the loaded cauldrons the same way, and `Brewing.state(site)` reads one, by index or by `cauldronId`. Each carries its `siteUid`, the brew `state` and `stateName`, the `potionId` and the `outputItemId` it yields, `progress`, `remainingSec`, `uncollectedYield`, `recipeYield` and `inSanctuary`. `Brewing.recipes()` returns the game's recipes, available and locked, with the `ingredients` each needs and its `timeToBrewSec`.

```js
// client/main.js
// What the room's cauldrons are brewing, as this player's game sees them.
for (const site of Brewing.sites()) {
  if (site.inSanctuary && site.state === 1) console.log(`${site.cauldronId}: ${site.potionId}, ${site.remainingSec} s left`);
}
```

A client script can also drive the cauldrons in its own game. These act on that one game only:

| Call | Does |
| --- | --- |
| `Brewing.begin(site, potionId)` | Starts a brew without using up any ingredients |
| `Brewing.beginFromRecipe(site, potionId)` | Starts a brew from the game's own recipe, using up its ingredients; the result's `foundRecipe` says whether the game has a recipe for that potion |
| `Brewing.complete(site)` | Finishes the brew at once |
| `Brewing.hasSpace(site)` | `{ hasSpace, yieldLeft }` for collecting the potions, by the local player unless you name another collector |
| `Brewing.collect(site)` | Collects the potions into this player's own inventory |
| `Brewing.destroy(site)` | Empties the cauldron |
| `Brewing.allowSpawn(registryId)` | Whether the game would let that station be conjured: 0 allowed, 1 unregistered, 2 locked, 3 dead, 4 consumed, 5 exists, 6 unknown |
| `Brewing.itemCount(itemId)` | How many of an item the player's game holds, or -1 when it cannot be read |

`Brewing.nurtureTime()` reads the game's nurture clock, which brews run on, as `{ ticks, seconds }`, and `Brewing.multiplier()` the game's brew time multiplier. `Brewing.watchNative()` raises [`gameEvent`](/guides/core-concepts/events/) for the calls the game's own cauldron menu makes, and `Brewing.discover(true)` with `Brewing.discovered()` lists the game functions called most often, for development only.

## Where to go next

- [Rooms](/guides/room-of-requirement/rooms/) for loading, decorating and saving rooms.
- [Wings, vivariums and recipes](/guides/room-of-requirement/unlocks/) for the recipes players conjure stations with.
- [Virtual worlds](/guides/core-concepts/virtual-worlds/#loot-zones-and-sounds) for placing cauldrons and plots in one world of one map.
