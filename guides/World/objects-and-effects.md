---
title: Objects and effects
description: Place props from the game's meshes and Blueprints, move, resize, recolour, animate and time them, give them a sound or ride them on each other, and add visual effects that stay put or follow an entity, keyed so you can replace or remove them later, and change the material parameter collections the game's materials read on a client.
sidebar:
  order: 510
---

The server can place two kinds of thing that every nearby player sees: world objects, built from the game's meshes and Blueprints, and effects, built from its particle systems. Both are created under a key of your choosing: creating again with the same key replaces the old one, and the key removes it later. Keys are shared by every resource, so start yours with your resource's name.

## World objects

```js
// server/main.js
WorldObject.create("market-barrel-1", "/Game/Environment/BanditCamps/Interactables/SM_Int_BCProps_Barrel_001_W.SM_Int_BCProps_Barrel_001_W", {
  x, y, z,
  yaw: 45,
  promptText: "[F] Search the barrel",
});
```

`WorldObject.create(key, model, options)` takes the model as a static or skeletal mesh's asset path, `/Game/<folder>/<Mesh>.<Mesh>`, a Blueprint's class path, `/Game/<folder>/BP_Name.BP_Name_C`, or a numeric id from the Mod's catalog of world-object meshes, and throws for anything else. It returns the object, or `undefined` if it could not be created.

| Option | Meaning |
| --- | --- |
| `x`, `y`, `z` | Its position, in world centimetres |
| `pitch`, `yaw`, `roll` | Its rotation, in degrees |
| `scale` | Its size; 1 is native. One number, or `{ x, y, z }` to stretch each axis, where an axis left out is 1. Each axis runs from 0.001 to 1000 in size, a negative one mirrors, and collision follows |
| `collision` | Whether it has collision: `true` by default |
| `promptText` | A floating line, seen only within `promptRange`, usually inviting players to interact |
| `promptHeight` | Where the prompt floats, in centimetres above the object's origin: 150 by default |
| `promptRange` | How close a player must be to see the prompt, in centimetres: 250 by default |
| `fx`, `fxSocket` | An effect's path to attach to the object as it spawns, and the socket on its mesh to attach it to |
| `sound`, `soundSocket` | A Wwise event each player's game plays on its copy for as long as it has one, looping events included, and the socket on its mesh it plays from. Without a socket it plays from the object's root, or a skeletal mesh's `Head` bone when it has one. It stops when the copy streams out, the `ttl` runs out or the object is destroyed |
| `physics`, `massKg` | Makes a mesh object a [physics object](/guides/world/physics-objects/) that falls, rolls and can be thrown, and its mass |
| `simulated` | For a Blueprint, lets one player's game run it for everyone; see [Blueprint objects](#blueprint-objects) |
| `streamRange` | How close a player must be to receive the object, in centimetres: 50000 (500 m) by default, from 100 to 200000 |
| `drawDistance` | How far away players who have the object still draw it, in centimetres; 0 draws it at any distance. Without it, a mesh is drawn at any distance and a Blueprint keeps the game's own distances |
| `animation`, `material`, `materials` | Its [look](#animation-and-material) |
| `motion` | Sends it off [by itself](#objects-that-move-by-themselves) |
| `ttl`, `startFx`, `endFx`, `shrinkOut` | Its [lifetime](#timed-objects) |

The prompt is only text; handling the interaction it invites is up to your resource. `WorldObject.destroy(key)` removes an object by its key, `object.destroy()` removes one through its handle, and `WorldObjectManager.getAll()` lists every live object. `object.modelPath` reads back the model it shows, whichever form you created it with. `object.modelId` is its catalog id, or 0 when its mesh travels as a path, and `WorldObject.modelCount` is how many world-object models the catalog holds.

`object.streamRange` and `object.drawDistance` change those two later, and a negative `drawDistance` goes back to the default. Lower `streamRange` for small props nobody notices from afar, so distant players are not sent them, and raise it for a landmark.

`object.setScale(scale)` resizes an object on every player's game, collision included, with one number, `{ x, y, z }`, or three numbers. It throws a `RangeError` for an axis outside the `scale` option's range and returns `false` when the object is gone. `object.getScale()` reads each axis, and `object.scale` one number, the X axis when they differ.

### Moving objects

Set `object.position` to move an object. It glides to the new place on every player's screen:

```js
// server/main.js
const lift = WorldObject.create("tower-lift", "/Game/Environment/BanditCamps/Interactables/SM_Int_BCProps_Barrel_001_W.SM_Int_BCProps_Barrel_001_W", { x: 0, y: 0, z: 0 });
let up = false;
setInterval(() => {
  up = !up;
  if (lift) lift.position = new Vector3(0, 0, up ? 800 : 0);
}, 5000);
```

`object.attachTo(parent, offset, rotation)` makes an object ride another world object, at an `offset` in centimetres and a `rotation` in degrees in the parent's frame, so it turns with it. Each player's game draws it on its own copy of the parent, so it stays exactly in place while the parent moves, and the server sends nothing for it meanwhile. It is destroyed with its parent, and `object.detach()` lets it go where it is, keeping the parent's motion. It returns `false` for a missing parent, the object itself, a parent that already rides this object, or a Blueprint created `simulated`. [Physics objects](/guides/world/physics-objects/#carrying-it) covers attaching one to a player.

### Letting one player through

`object.setCollisionFor(player, false)` lets one player walk through an object, and the bolts they fire fly through it, on every player's game; everyone else still meets it. `true` blocks them again, and the pass ends when they leave. It returns `false` for an object created with `collision: false`, a missing player, or a 65th pass. `object.hasCollisionFor(player)` tells whether it blocks them.

### Blueprint objects

A Blueprint object runs the game's own logic for that Blueprint. Placed normally, every player's game runs its own copy, so anything that moves by itself moves differently for each player. With `simulated: true`, the game of the nearest player runs it and everyone else follows, and it changes hands the way a [physics object](/guides/world/physics-objects/#who-simulates-it) does. The game's race ring, `/Game/Gameplay/BroomRaces/Blueprints/BP_RaceRing.BP_RaceRing_C`, and loose snitch, `/Game/Levels/WorldEvents/Blueprints/LooseSnitch/BP_Loose_Snitch.BP_Loose_Snitch_C`, are known to work; [Quidditch](/guides/quidditch/running-a-match/) builds a match from them. Other Blueprints spawn, but may not behave. To spawn a mod's Blueprint on one player's game only and call its functions from a client script, see [Blueprints on one player's game](/guides/world/level-objects/#blueprints-on-one-players-game).

### Animation and material

`animation` loops an animation on a skeletal mesh, such as one of the game's creatures. It has to be made for that mesh's skeleton: one made for another skeleton does not play. `material` puts one material on every slot of the mesh; without it, the mesh keeps its own. Both are asset paths, `/Game/<folder>/<Name>.<Name>`, and both apply only to meshes: a Blueprint keeps its own look.

`materials` puts a material on single slots instead, by slot index from 0 to 63, over `material`: `{ 0: path }`. An object takes up to 16. `object.setMaterial(slot, path)` changes one slot later, on every player's game, and `null` puts the mesh's own back. It returns `false` when 16 slots are already replaced or the object is gone. `object.getMaterials()` reads the replaced slots back.

`object.setMaterialParam(slot, name, value)` sets one parameter of a slot's material on every player's game, through a copy of whatever material the slot shows, or of every slot's with a `slot` of -1. `value` is a number for a scalar parameter, a colour for a vector one, as an sRGB `"#rrggbb"` or `"#rrggbbaa"` or a linear `{ r, g, b, a }`, a texture's path for a texture one, or `null` to drop it. A name the material does not have is ignored. It throws a `TypeError` for a malformed argument and returns `false` when 32 parameters are already set or the object is gone.

```js
// server/main.js
function highlight(object, on) {
  if (on) object.setMaterialParam(-1, "Hue Shift Percentage", 0.35);
  else object.clearMaterialParams();
}
```

`object.getMaterialParams()` lists the parameters set, each with its `slot`, `name` and `value`, colours as linear `{ r, g, b, a }`, and `object.clearMaterialParams()` drops them all.

### Pictures and pages on objects

A billboard puts a picture or a live web page on an entity, in place of one texture of its material: a poster, a shop sign or a scoreboard. Client scripts create them with `Billboards`, and each one shows only on that player's game, so create it on every client that should see it:

```js
// client/main.js
// The server sends the sign's id, which it reads as object.id.
Events.on("scoreboard:show", (data) => {
  Billboards.create("scoreboard", {
    entity: data.signId,
    parameter: "Diffuse Map",
    web: { url: "fw://resources/quidditch/ui/scoreboard.html", width: 1024, height: 512 },
  });
});
```

| Option | Meaning |
| --- | --- |
| `entity` | The network id of the object, player, NPC, beast or character that shows it |
| `parameter` | The texture parameter it replaces, such as `"Diffuse Map"` on a sign or `"Diffuse"` on a painting |
| `slot` | The material slot, 0 by default |
| `image` | A PNG, JPEG or BMP among your resource's client `files` |
| `web` | A page instead of an image: its `url`, with a `width` and `height` from 16 to 4096 pixels, 1024 by 512 by default |

`Billboards.update(key, changes)` changes some of these, and `Billboards.destroy(key)` puts the material back. Your billboards go when your resource stops.

A page on a billboard takes no input. It stops drawing while none of its billboards is on screen, and billboards of your resource with the same address and size share one page. A player's game opens at most 32 of these pages, and 16,777,216 pixels of them in total, the size of one 4096 by 4096 page. A billboard past that keeps its own material until there is room.

### Timed objects

`ttl` has the server destroy the object after that many seconds, up to 3600, as it does an effect. `shrinkOut` shrinks it away over its last seconds, and can be no longer than the `ttl`. `startFx` is an effect each player's game plays where the object appears, for players who receive it within half a second of its creation. `endFx` is one played where each player's copy is when the time runs out; destroying the object before then plays none.

### Objects that move by themselves

`motion: { speed, heading, followGround }` sends an object off in a straight line from where it was created, at `speed` centimetres a second along `heading`, a world yaw in degrees that defaults to the object's `yaw`. With `followGround`, it keeps to the ground beneath it instead of its starting height. It does not turn, so it faces its `yaw` all the way. The game's creature meshes are turned 90 degrees from their yaw, so create one with `yaw: heading - 90` to have it run head first.

Each player's game runs the motion itself, so nothing is sent while the object moves, and a player who comes into range mid-run sees it where everyone else does. The server's `object.position` stays at the starting point, so a [zone](/guides/encounters/zones/) sees the object there too. It keeps going until its `ttl` runs out, and setting `object.position` or `object.rotation` ends the run and leaves it where you put it. `create` throws for `motion` together with `physics` or `simulated`.

This summons a glowing stag that gallops off the way a player faces, then vanishes:

```js
// server/main.js
const STAG = "/Game/RiggedObjects/Characters/Creatures/Stag/SK_DeerStag.SK_DeerStag";
const GALLOP = "/Game/Animation/Creatures/Deer/Deer_BM_Gallop_anm.Deer_BM_Gallop_anm";
const GLOW = "/Game/VFX/MasterMaterials/MaterialInstance/VFX_MI_CIN_Glow_Patronus.VFX_MI_CIN_Glow_Patronus";
const PUFF = "/Game/VFX/UI/Patronus/VFX_NS_Patronus_Spawn.VFX_NS_Patronus_Spawn";
let summons = 0;

Events.on("chatCommand", (player, message, command) => {
  if (command.toLowerCase() !== "patronus") return;
  const heading = player.location()?.yaw ?? 0;
  const { x, y, z } = player.position;
  const stag = WorldObject.create(`patronus:${++summons}`, STAG, {
    x, y, z,
    yaw: heading - 90,
    collision: false,
    animation: GALLOP,
    material: GLOW,
    motion: { speed: 900, heading, followGround: true },
    ttl: 3,
    shrinkOut: 0.4,
    startFx: PUFF,
    endFx: PUFF,
  });
  stag?.setVirtualWorld(player.virtualWorld, player.location()?.areaId);
});
```

### On the client

A client script can see what its player's game made of an object. `World.worldObjectState(id)` takes the object's id, the one the server uses, and returns `null` while this client has no copy of it. Among its fields:

| Field | Meaning |
| --- | --- |
| `actorLive`, `spawnFailed` | Whether its mesh is in the world here, and whether loading or spawning it failed for good |
| `position`, `actorPosition` | Where the server has it, and where the copy here is, trailing it a little, or `null` |
| `owner`, `simulating`, `attached` | Whether this client simulates or holds it, whether it is simulating here now, and whether it rides a carrier |
| `animating`, `material`, `slotMaterials` | Whether its `animation` plays here, and what its first slot and every slot show |
| `running`, `age`, `expired` | Whether its `motion` runs here, the seconds since the server created it, and whether its `ttl` ran out here |
| `soundPlaying` | Whether its `sound` plays on the copy here |

```js
// client/main.js
function checkObject(id) {
  const state = World.worldObjectState(id);
  if (!state) console.log(`Object ${id} has not reached this client.`);
  else if (state.spawnFailed) console.log(`Object ${id} could not spawn: check its model path.`);
}
```

## Effects

```js
// server/main.js
const campfire = "/Game/VFX/Niagara/Basic/Fire/TorchFires/VFX_NS_Fire_Uni_Campfire_Low.VFX_NS_Fire_Uni_Campfire_Low";

Fx.create("camp-fire", campfire, { x, y, z });
Fx.create("spawn-flash", flashPath, { x, y, z, scale: 2, ttl: 5 });
```

`Fx.create(key, path, options)` takes a Niagara or Cascade system asset path and throws for a malformed one. Its options are a position, a rotation in degrees (`pitch`, `yaw`, `roll`), a `scale`, a `ttl`, and a [`streamRange` and `drawDistance`](#stream-range-and-draw-distance). The `ttl` is the number of seconds before the server removes the effect on its own. Without a `ttl`, an effect lasts until you remove it with `Fx.destroy(key)` or `effect.destroy()`.

`Fx.catalog()` lists effects known to work, each with a category such as fire, explosions, smoke, weather, water, ambient or magic, a name and its path. It is a starting point rather than a limit: any well-formed effect path spawns. `FxManager.getAll()` lists every live effect. On a client, `Fx.state(id)` reads one as that client applied it, or `null` before it streams in and once it is gone.

### Stream range and draw distance

`streamRange` and `drawDistance` work as they do for [world objects](#world-objects), in centimetres:

| Option | Meaning |
| --- | --- |
| `streamRange` | How close a player must be to receive the effect: 50000 (500 m) by default, from 100 to 200000 |
| `drawDistance` | How far away players who have the effect still draw it. 0 draws it at any distance. Without it, the effect keeps the game's own culling for that system |

`effect.streamRange` and `effect.drawDistance` read and change them later. A `streamRange` out of range is clamped, and a negative `drawDistance` goes back to the default, which reads back as -1.

A set `drawDistance` also takes a Niagara effect out of the game's scalability culling, which would otherwise cut it off sooner, so it keeps running while out of view. Give one to a few landmark effects, such as a beacon seen across the valley, not to hundreds. The game only applies this as the effect starts, so changing `drawDistance` between the default and a set distance restarts the effect on players' screens.

This lights a beacon that reaches players 1.5 km away and draws at any distance, and a hearth that is only sent to players within 30 m:

```js
// server/main.js
const campfire = "/Game/VFX/Niagara/Basic/Fire/TorchFires/VFX_NS_Fire_Uni_Campfire_Low.VFX_NS_Fire_Uni_Campfire_Low";

Fx.create("tower-beacon", campfire, { x, y, z, scale: 4, streamRange: 150000, drawDistance: 0 });
Fx.create("hearth", campfire, { x, y, z, streamRange: 3000 });
```

### Attaching effects

`effect.attachTo(entity, offset)` makes an effect follow a player, NPC, beast, world object or character, turning with it, at an `offset` in centimetres from its centre. It is destroyed with the entity, for example when a player leaves. `effect.detach()` leaves it where it is, and `effect.attachedTo` is the entity's id, or 0.

```js
// server/main.js
function lightTorch(player) {
  const torch = Fx.create(`torch:${player.id}`, campfire, { scale: 0.3 });
  if (!torch) return undefined;
  torch.setVirtualWorld(player.virtualWorld, player.location()?.areaId);
  torch.attachTo(player, { x: 30, y: 25, z: 70 });
  return torch;
}
```

An attached effect does not take its entity's virtual world or map, so set them to match.

`effect.setColor(name, color)` sets one of a Niagara effect's colour parameters, by the parameter's name, for everyone. Components run from 0 to 1, and values above 1 glow. An effect can carry up to four colours, and Cascade effects ignore them.

## Material parameter collections

Many of the game's materials read shared values from a material parameter collection, so one write changes every material that reads it at once. A client script writes them with its own `Fx` global, in that player's world only: `Fx.setCollectionParameter(collection, name, value)` takes the collection's asset path, the name of a parameter it declares, and a number for a scalar parameter or a colour `{ r, g, b, a }` for a vector one, where `a` is 1 when you leave it out. It reaches the game's own materials and those of a mod's pak alike.

It returns `false` when the path is not a collection or the collection declares no parameter of that kind by that name, and throws a `TypeError` for a malformed value. `Fx.getCollectionParameter(collection, name)` reads a parameter as the world holds it now, or `null`.

```js
// client/main.js
const REVELIO = "/Game/VFX/MasterMaterials/ParameterCollections/VFX_MP_Revelio.VFX_MP_Revelio";

function scaleParameter(name, factor) {
  const value = Fx.getCollectionParameter(REVELIO, name);
  if (typeof value === "number") Fx.setCollectionParameter(REVELIO, name, value * factor);
}
```

The game may write the same parameter again itself, and the last write shows. A value you set holds until `Fx.resetCollectionParameters()`, a disconnect or the world reloading; stopping your resource does not put it back. `resetCollectionParameters` puts every parameter `setCollectionParameter` changed back to the value it had before this client's first write, and returns how many it put back.

## Lifetime

Objects and effects your resource creates are destroyed when it stops, along with its other entities. They are not saved: a resource that keeps placed props across restarts stores their keys, models and positions itself and creates them again when it starts.

Like other entities they start in [virtual world](/guides/core-concepts/virtual-worlds/#placing-entities) 0 of Overland; call `setVirtualWorld(world, map)` on one to show it to players in another world or map.

## Where to go next

- [Text labels](/guides/world/text-labels/) for text floating over a place or an entity.
- [Loot](/guides/world/loot/) for chests, moonstone deposits and foragables players can take items from.
- [Doors](/guides/world/doors/) for locking and opening the game's own doors.
