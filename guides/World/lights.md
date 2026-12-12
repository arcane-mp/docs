---
title: Lights
description: Place point and spot lights from the server that every nearby player renders, start from the game's own fixtures, set their colour, brightness, reach and shadows, aim them, make them ride a player or an object, and give them a lifetime and a virtual world.
sidebar:
  order: 513
---

`Light` puts a light into the world from the server: a lamp over a shop door, a fire's glow, a spotlight on a stage, a glow that follows a player. Every player in range renders it. A light is a point light, which shines all round, or a spot light, which shines in a cone along its forward axis.

## Creating a light

```js
// server/main.js
const hearth = Light.create("inn:hearth", "point", {
  x, y, z,
  color: "#ffb36b",
  temperature: 2000,
  intensity: 20,
  radius: 800,
  sourceRadius: 15,
});
```

`Light.create(id, kind, options)` creates a light under an id of your choosing and returns it. Creating again under the same id replaces the light, and `Light.destroy(id)` removes it by its id. It throws for an option of the wrong type, an unknown kind or an unknown preset. Every option can be left out, and numbers are clamped to their ranges.

| Option | Meaning |
| --- | --- |
| `x`, `y`, `z` | Its position, in world centimetres |
| `pitch`, `yaw`, `roll` | Its rotation, in degrees. A light shines along its forward axis, and an angle left out counts as 0 |
| `preset` | One of the game's own fixtures. See [Presets](#presets) |
| `color` | Linear `{ r, g, b }` from 0 to 1, or a `"#RRGGBB"` string: white by default |
| `temperature` | A colour temperature in Kelvin, from 1700 to 12000, which tints the colour. 0, the default, leaves it untinted. The game's flames sit at 1850 to 2300 |
| `intensity` | Its brightness in candelas, from 0 to 100000: 8 by default. The game's fixtures run from a candle's 1 to a street lamp's 60 |
| `radius` | How far it reaches, in centimetres, from 1 to 100000: 1000 by default |
| `sourceRadius` | The radius of the sphere it shines from. A wider source softens shadows and highlights |
| `softSourceRadius` | Widens only the edge of its shadows |
| `sourceLength` | Stretches the source into a tube along its forward axis |
| `innerCone`, `outerCone` | A spot light's cone. See [Spot lights](#spot-lights) |
| `volumetric` | How strongly it lights volumetric fog, from 0 to 100: 1 by default |
| `specular` | The strength of its highlights, from 0 to 1: 1 by default. 0 lights diffuse only |
| `enabled` | Whether it is on: `true` by default |
| `shadows`, `shadowQuality`, `priority` | What it costs to draw. See [Shadows and cost](#shadows-and-cost) |
| `drawDistance`, `fadeRange`, `streamRange` | How far away it is seen. See [Shadows and cost](#shadows-and-cost) |
| `ttl`, `virtualWorld`, `map` | Its lifetime and where it exists. See [Lifetime and worlds](#lifetime-and-worlds) |

## Presets

`Light.presets()` lists the game's own light fixtures, from a candle to a street lamp, each with its `name`, `intensity`, `radius`, `temperature` and `sourceRadius`. To see what they are, list them once:

```js
// server/main.js
for (const preset of Light.presets()) {
  console.log(`${preset.name}: ${preset.intensity} cd, ${preset.radius} cm, ${preset.temperature} K`);
}
```

A light's `preset` option takes one of those names. Its values are applied before the other options, so a preset gives a light the look of the game's own fixture and the options you pass alongside it change what you want different.

## Changing a light

Most options are also properties of the light, which you can read and set: `color`, `temperature`, `intensity`, `radius`, `sourceRadius`, `softSourceRadius`, `sourceLength`, `innerCone`, `outerCone`, `volumetric`, `specular`, `enabled`, `shadows`, `shadowQuality`, `priority`, `drawDistance`, `fadeRange` and `streamRange`. `color` reads back as `{ r, g, b }` and also takes a `"#RRGGBB"` string.

`light.set(options)` changes several at once, and moves the light by `x`, `y` and `z` and turns it by `pitch`, `yaw` and `roll`, unless it is attached. It returns `false` for a light that no longer exists.

This turns every lamp of a street on or off together:

```js
// server/main.js
const lamps = streetLampPositions.map((pos, i) =>
  Light.create(`street:lamp:${i}`, "point", { ...pos, temperature: 2200, intensity: 40, radius: 1500 }),
);

function setStreetLamps(on) {
  for (const lamp of lamps) {
    if (lamp) lamp.enabled = on;
  }
}
```

`light.kind` is fixed when it is created. `LightManager.getAll()` lists every live light.

## Spot lights

A spot light shines in a cone along its forward axis. `innerCone` is the angle from the axis, in degrees, inside which it is at full strength, 0 by default, and `outerCone` the angle at whose edge it falls to nothing, 44 by default.

Aim it with `pitch`, `yaw` and `roll`, or with `light.lookAt(target)`, which turns a placed light to shine at a world position. `lookAt` returns `false` while the light is attached, or when the target is where the light is.

```js
// server/main.js
const stage = Light.create("hall:stage", "spot", {
  x: 1200, y: 300, z: 900,
  intensity: 400,
  radius: 2500,
  innerCone: 12,
  outerCone: 20,
});

function spotlight(player) {
  stage?.lookAt(player.position);
}
```

## Riding an entity

`light.attachTo(entity, offset, rotation)` makes a light ride a player, NPC, creature, world object or character, on every client, until `light.detach()`. `offset` is in centimetres in the entity's own frame, so the light turns with it, and `rotation` is in degrees relative to the entity, to aim a spot light. The light is destroyed with the entity, for example when a player leaves. `detach()` leaves it where the entity is, and `light.attachedTo` is the entity's id, or 0.

```js
// server/main.js
function lightWand(player) {
  const glow = Light.create(`glow:${player.id}`, "point", { color: "#cfe0ff", intensity: 6, radius: 600 });
  if (!glow) return undefined;
  glow.setVirtualWorld(player.virtualWorld, player.location()?.areaId);
  glow.attachTo(player, { x: 40, y: 20, z: 60 });
  return glow;
}
```

`attachTo` returns `false` for an entity that does not exist or is of another kind.

## Shadows and cost

Each light costs players' games something to draw, and how far it reaches, how far it is drawn and whether it casts shadows decide how much.

| Option | Meaning |
| --- | --- |
| `shadows` | Whether it casts shadows: `false` by default. Lights with shadows cost the most to draw, so give shadows to few |
| `shadowQuality` | The lowest shadow quality setting, `"low"`, `"medium"`, `"high"`, `"epic"` or `"cinematic"`, at which a player sees its shadows: `"low"`, everyone, by default |
| `priority` | Its rank in the game's light budget, as the game's own fixtures carry one: `"low"`, `"normal"`, the default, `"high"`, or `"always"`, which takes it out of the budget |
| `drawDistance` | How far from the camera players still draw it, in centimetres: 4000, the game's own, by default. 0 never stops drawing it. Changing it creates the light again on players' games |
| `fadeRange` | The distance over which it fades out before `drawDistance`: 300 by default |
| `streamRange` | How close a player must be to receive it, in centimetres, from 100 to 100000: 10000 (100 m) by default. A change takes effect at the next interest refresh |

## Lifetime and worlds

`ttl` has the server destroy the light after that many seconds. 0, or leaving it out, keeps it until you destroy it, and `light.ttl` reads it back. `light.destroy()` and `Light.destroy(id)` remove it for everyone.

A light starts in the virtual world and map its `virtualWorld` and `map` options name: world 0 of Overland by default. `map` is an area id as `player.location().areaId` names it, with `"Overland"` or `""` for the shared map. `light.setVirtualWorld(world, map)` moves it later, and `light.virtualWorld` reads its world. See [Virtual worlds](/guides/core-concepts/virtual-worlds/).

## On the client

There is no client call to create a light. Each player's game renders the lights the server places, and the client's `Light` only reads them.

## Where to go next

- [Objects and effects](/guides/world/objects-and-effects/) for props and effects, such as a fire to put under a light.
- [Time and weather](/guides/world/time-and-weather/) for the shared clock, to light lamps at dusk.
- [Virtual worlds](/guides/core-concepts/virtual-worlds/) for who sees what.
