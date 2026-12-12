---
title: Zones
description: Mark out areas of the world on the server, get an event when players or other entities come in or go out, and turn a zone into a hazard that hurts, fogs and tints the players inside unless something protects them.
sidebar:
  order: 465
---

A zone is an area of the world that the server watches. It raises an event when a player, or another kind of entity you ask for, comes in or goes out. A zone does nothing else by itself unless you give it a [hazard](#hazards): a safe zone, an arena or a shop counter is your handlers reacting to those events.

## Creating a zone

`Zone.create(key, shape, options)` creates a zone under a key, or replaces the one there, and returns it:

```js
// server/main.js
const square = Zone.create("market:square", {
  type: "cylinder",
  center: { x: 12000, y: -4500, z: 200 },
  radius: 4000,
  height: 1500,
});
```

Shapes are in world centimetres:

| `type` | Fields |
| --- | --- |
| `"sphere"` | `center`, `radius` |
| `"box"` | `center`, `size` (full lengths along each axis), `yaw` in degrees |
| `"cylinder"` | `center` (the middle of its base), `radius`, `height` |
| `"polygon"` | `points`, 3 to 64 corners as `{ x, y }` whose edges do not cross, and `minZ`, `maxZ` |

The options are:

- `virtualWorld` and `map`: the [world](/guides/core-concepts/virtual-worlds/#worlds-and-maps) it watches, and the map that world is in by its `areaId`. By default, world 0 of Overland. A zone matches entities in exactly that world of that map. `zone.virtualWorld` and `zone.map` read them back, with `""` for Overland.
- `track`: which entities it notices, from `"player"`, `"npc"`, `"beast"`, `"worldObject"` and `"character"`, by default only players.
- `hazard`: what it does to the players inside, by default nothing. See [Hazards](#hazards).

A malformed shape or option throws. The server holds at most 4096 zones.

Keys are shared by every resource, and creating a zone under a key in use replaces that zone, so start yours with your resource's name. `Zone.get(key)` returns a zone or `undefined`, `Zone.getAll()` lists them, and `Zone.destroy(key)` or `zone.destroy()` removes one.

Players cannot see a zone's bounds, though a hazard's fog and tint show to the players inside. To show them where one lies, send `zone.getShape()` to their clients and draw it with [Shapes](/guides/world/shapes/#showing-a-zone).

## Coming and going

`zoneEntered` fires with the zone and the entity that came in; the entity is `null` only when it was destroyed before your handler ran. `zoneExited` fires with the zone, the entity, a reason and the entity's id: the reason is `"left"` when it moved out, or out of the zone's world, and `"gone"` when it no longer exists, such as a player who disconnected, and then the entity is `null`. Every resource receives every zone's events, so check the key:

```js
// server/main.js
Events.on("zoneEntered", (zone, entity) => {
  if (zone.key === "market:square" && entity instanceof Player) entity.sendChat("Welcome to the market.");
});

Events.on("zoneExited", (zone, entity, reason) => {
  if (zone.key === "market:square" && reason === "left" && entity instanceof Player) entity.sendChat("Come again.");
});
```

The older names `zoneEnter` and `zoneExit` are still raised alongside them, with the same arguments. Listen to `zoneEntered` and `zoneExited` instead, and not to both, or your handler runs twice.

Zones are checked ten times a second. An entity already inside when you create the zone gets `zoneEntered` at the next check. An entity that moves through a zone between two checks still enters and leaves it, back to back, but one that moves more than 50 m between checks, such as a teleport, only counts where it lands.

`zone.getPlayers()` and `zone.getEntities()` list what was inside at the last check, and `zone.contains(point)` tests a point, ignoring worlds.

## A safe zone

A zone that turns PvP off inside it pairs the zone's events with a [PvP policy](/guides/pvp/hits-and-defeat/#the-policy-hook):

```js
// server/main.js
const SAFE = "market:safe";
const inSafeZone = new Set();

Zone.create(SAFE, { type: "sphere", center: { x: 12000, y: -4500, z: 200 }, radius: 3000 });

Events.on("zoneEntered", (zone, entity) => {
  if (zone.key === SAFE && entity) inSafeZone.add(entity.id);
});
Events.on("zoneExited", (zone, entity, reason, entityId) => {
  if (zone.key === SAFE) inSafeZone.delete(entityId);
});

Pvp.setPolicy((hit) => (inSafeZone.has(hit.casterId) || inSafeZone.has(hit.victimId) ? false : undefined));
```

The positions a zone tests are those players' games report, so treat what a zone tells you about a player like any other position they send.

## Hazards

A hazard makes a zone act on the players inside it: it takes their health over time, lays fog over their view and tints their camera, unless something protects them. Give one with the `hazard` option of `Zone.create`, or later with `zone.setHazard(hazard)`. A hazard needs `"player"` in the zone's `track`, which it has by default.

```js
// server/main.js
const SWAMP = "bog:fumes";

Zone.create(
  SWAMP,
  { type: "cylinder", center: { x: -8200, y: 31000, z: -150 }, radius: 6000, height: 2000 },
  {
    hazard: {
      damagePerSecond: 5,
      tickRate: 2,
      fog: { density: 0.3, color: { r: 0.3, g: 0.45, b: 0.15 } },
      tint: { color: { r: 0.85, g: 1, b: 0.8 }, saturation: 0.6, vignette: 0.4 },
      fade: 3,
      protection: { consumables: { Edurus: 120 } },
    },
  },
);
```

Each player's own client applies the hazard: the damage, as the game's own damage over time, and the fog and tint. Fog and tint show for everyone inside, protected or not, while the damage only reaches players who are exposed.

| Field | Meaning |
| --- | --- |
| `damagePerSecond` | Health lost per second while exposed, through the game's damage over time, with its hit reactions and mitigation. 0, the default, hurts nobody: the zone only shows its fog and tint and raises its events |
| `tickRate` | Seconds between damage ticks, from 0.1 to 10, 1 by default |
| `blockedByShields` | Whether a raised Protego, and the super armour an Edurus dose gives, stop the damage. By default they do not: the hazard goes through them as direct hits each tick |
| `fx` | A MultiFX2 effect the damage plays on the player, such as `"/Game/VFX/Particles/Magic/Incendio/Target_Attached/VFX_DA_MultiFX2_OnFire"`; none by default |
| `protection` | The items and consumables that keep a player safe; see [Protection](#protection) |
| `fog` | Fog laid over the game's own for a player inside; none by default |
| `tint` | A camera tint for a player inside, as a post-process layer; none by default |
| `fade` | Seconds the fog and tint take to come and go, from 0 to 30, 1 by default |

Colours in a hazard are `{ r, g, b }`, each from 0 to 1. The fog takes:

| Field | Meaning |
| --- | --- |
| `density` | From 0 to 10, 0.05 by default; the open world sits near 0.01 |
| `color` | Its inscattering colour, a sickly green by default |
| `maxOpacity` | The most it may hide, from 0 to 1, 1 by default |
| `startDistance` | Centimetres from the camera before it starts, 0 by default |
| `heightFalloff` | How fast it thins with height; 0 or less, the default, keeps the game's own |

The tint takes a `color` that multiplies the scene, white (no tint) by default, a `vignette` from 0 to 1, 0 by default, and a `saturation` from 0 (grey) to 2, 1 by default.

`zone.setHazard(hazard)` replaces the whole hazard, so pass every field you want to keep, and `null` takes it off. Players inside hear of the change at the next check. It returns `false` once the zone is destroyed, and throws a `TypeError` for a malformed hazard. `zone.getHazard()` reads the hazard back with every default filled in, or `null` when there is none.

### Protection

A player is exposed while they are inside and not protected. Three things protect them:

- `protection.items`: item ids. Holding any one of them in the inventory protects the player for as long as they hold it.
- `protection.consumables`: item ids, each with a number of seconds. Using one, as `playerInventoryConsumed` reports, protects the player from this zone's hazard for that long, whether they are inside yet or not. A second dose never shortens the time left.
- `zone.protect(player, seconds)`: protects a player for up to 86400 seconds, replacing whatever time they had left, inside or not yet; 0 ends it now. Held items still protect on top. It returns `false` once the zone is destroyed.

`zone.protectedFor(player)` reads the seconds left from a consumable or `protect`, 0 when there are none; it does not count held items. `zone.isExposed(player)` tells you whether the last check found the player inside and unprotected.

```js
// server/main.js
const SWAMP = "bog:fumes";

// A blessing from the shrine keeps a player safe in the fumes for ten minutes.
Events.onClient("shrine:bless", (player) => {
  Zone.get(SWAMP)?.protect(player, 600);
});
```

### Exposure events

`zoneHazard` fires with the zone, the player, whether they are now exposed and their id, each time a player's exposure changes: `true` once they are inside and unprotected, `false` when they leave, become protected or the hazard is taken off. The player is `null` only for one who disconnected inside. Destroying the zone sends none, just as it sends no `zoneExited`.

```js
// server/main.js
const SWAMP = "bog:fumes";

Events.on("zoneHazard", (zone, player, exposed) => {
  if (zone.key !== SWAMP || !player) return;
  player.sendChat(exposed ? "The fumes sting your lungs." : "You can breathe again.");
});
```

### On the client

`LocalPlayer.getHazards()` lists the hazard zones the local player stands in, as the server last reported them, and is empty outside them. Each `LocalHazard` carries the server zone's `zoneId`, the same as `zone.id` on the server, whether it is `exposed`, its `damagePerSecond`, and whether it lays `fog` and `tint`. Use it for a warning of your own on the HUD:

```js
// client/main.js
setInterval(() => {
  const hurting = LocalPlayer.getHazards().some((hazard) => hazard.exposed && hazard.damagePerSecond > 0);
  if (hurting) Game.notify("You are breathing poison.");
}, 5000);
```

## Lifetime

A resource's zones are destroyed when it stops, without `zoneExited`. Destroying a zone, or replacing it under the same key, sends no `zoneExited` either. Zone ids are never reused while the server runs.

## Where to go next

- [Virtual worlds](/guides/core-concepts/virtual-worlds/) for which world a zone sees.
- [PvP rules and relations](/guides/pvp/rules-and-relations/) for deciding who may fight where.
