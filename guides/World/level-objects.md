---
title: Level objects and native prompts
description: Hide the game's own furniture, props and walls for every player, turn off the F prompts the game offers on its chests, doors and pages, hear when a player presses F on them, and give your own spots the game's prompt.
sidebar:
  order: 517
---

The game's levels are full of placed objects: furniture, props, walls, and the chests, doors, notices and benches it offers an F prompt on. The server cannot move or delete them, but it can hide any of them for every player and turn their prompts off. A client can list them, find the one a player is looking at, and hear F on them.

## Keys

A placed object is named by a key that is the same on every client: `"<level>:<actor>"` for a whole actor, such as a house's furniture set `"SUB_GEN_A_POP_One"` in its level, or `"<level>:<actor>.<component>#<instance>"` for one copy of an instanced mesh, such as one chair of a row. Only objects placed in the game's own levels have keys. Characters, controllers, a level's info actors and anything spawned at runtime have none.

A client finds keys three ways:

- `World.lineTrace` reports the key of the placed object it hits as `levelObject`, so a trace from the camera names what the player is looking at. [Line traces](/guides/world/line-traces/) explains tracing.
- `LevelObjects.near(options)` lists the placed objects around the local player, or around `options.center`, nearest first, each with its key, level, actor, class and distance. `radius` (1000 cm by default), `limit`, `visible` (only what is on screen, or only what is not), `hidden` and `instances` narrow it.
- `LevelObjects.objects(level)` lists every placed actor of a loaded level, and `LevelObjects.describe(key)` reads one.
- `LevelObjects.seats(options)` lists the chairs, benches and beds nearby, one row per place the game would sit a character, with the spot the game starts its sit from (`position`), the way a sitter faces (`yaw`) and the furniture's kind, such as `"chair1p"` or `"bed"`.

```js
// client/main.js
function lookedAtObject() {
  const ray = Camera.screenToRay(0.5, 0.5); // through the middle of the screen
  if (!ray) return null;
  const { origin, dir } = ray;
  const hit = World.lineTrace(origin, { x: origin.x + dir.x * 2000, y: origin.y + dir.y * 2000, z: origin.z + dir.z * 2000 });
  return hit?.levelObject ?? null;
}
```

## Hiding objects

`LevelObjects.hide(key)` on the server hides an object for every player, players who arrive later included. Each client hides it and turns its collision off, now and whenever its level streams back in. `LevelObjects.show(key)` brings it back, and `LevelObjects.isHidden(key)`, `LevelObjects.list(level)` and `LevelObjects.count()` read what is hidden. `LevelObjects.showAll(level)` brings back everything, or one level's.

```js
// server/main.js
Events.onClient("my-builder:hide", (player, key) => {
  if (!isBuilder(player) || typeof key !== "string") return;
  if (!LevelObjects.hide(key)) player.sendChat("That could not be hidden.");
});
```

What may be hidden is the server's call: clients refuse only characters, controllers, info actors and runtime objects. `hide` returns `false` only when the server already hides 50000 objects or the level's list is full. To keep a builder's changes across restarts, save the keys and hide them again when the resource starts.

On the client, `LevelObjects.isHidden(key)` and `LevelObjects.hidden(level)` read what the server hides, as the client last heard.

## Turning off the game's prompts

`LevelObjects.disableInteraction(key)` on the server takes the F prompt off one of the game's interactables for every player: a chest, a door, a page, a bench. The object stays where it is and looks the same; only its prompt is gone, now, whenever its level streams back in, and whenever the game would turn it back on. `LevelObjects.enableInteraction(key)` gives it back, and `isInteractionDisabled`, `disabledInteractions(level)` and `enableAllInteractions(level)` read and reset them.

The client lists the prompts around a player with `LevelObjects.interactions(options)`: every actor the game offers F on, plus the ones the server turned off, nearest first, with the key the server takes (`null` for an actor spawned at runtime, which no key names). `options.enabled` keeps only what offers its prompt now, or only what does not.

```js
// client/main.js
function promptsNearby() {
  return LevelObjects.interactions({ radius: 600 })
    .filter((it) => it.key !== null)
    .map((it) => it.key);
}
```

[Loot](/guides/world/loot/) refuses what the game's own chests and pickups hand out. Turning their prompts off keeps players from opening them at all.

## Hearing F on the game's objects

`objectInteracted` fires on a player's client when they press F on one of the game's interactables that hears the press itself: chests, doors, locks, notices, portkeys and the like. It fires as the object is told, before it reacts, whether or not it then does anything. `interaction.actor` gives the object's name and class on this client, `interaction.levelObject` its key when it is a placed level object, `interaction.entity` the replicated entity when it is one, and `interaction.position` where it stands.

```js
// client/main.js
Events.on("objectInteracted", (interaction) => {
  if (interaction.levelObject) Events.emitServer("my-world:used", interaction.levelObject);
});
```

Actor names differ between clients, so send `levelObject` or `position` to the server rather than `actor.name`. What a client reports is its own claim: check it on the server before it changes anything.

## Giving your own spot the game's prompt

A client can spawn the game's own interact Blueprint where you want a prompt, such as in front of a shop counter, and have the game draw its own prompt there, in the player's language. `Blueprints.spawn` places it on this client only, and `Blueprints.setCallout(handle, { title, action })` names it: `title` is shown as written, and `action` is one of the game's own verbs (`"Use"`, `"Open"`, `"Talk"`, `"Read"`, `"Sit"` and so on), translated by the game. The press arrives as `objectInteracted`:

```js
// client/main.js
const PROMPT = "/Game/Gameplay/Blueprints/Utilities/BP_Interact_SetStat.BP_Interact_SetStat_C";
const prompts = new Map(); // handle -> shop id

function placePrompt(shopId, title, x, y, z, yaw) {
  if (!Blueprints.preload(PROMPT)) return;
  const handle = Blueprints.spawn(PROMPT, x, y, z, { yaw });
  if (!handle) return;
  if (!Blueprints.setCallout(handle, { title, action: "Talk" })) {
    Blueprints.destroy(handle);
    return;
  }
  prompts.set(handle, { shopId, x, y });
}

Events.on("objectInteracted", (interaction) => {
  if (interaction.actor.class !== "BP_Interact_SetStat_C") return;
  for (const [handle, prompt] of prompts) {
    if (Math.hypot(interaction.position.x - prompt.x, interaction.position.y - prompt.y) < 50) {
      Events.emitServer("my-shops:open", prompt.shopId);
      return;
    }
  }
});
```

Set the title with `setCallout` rather than through a Blueprint variable: a Blueprint that marks its title translatable shows a variable's text as a missing translation. `setCallout` returns `false` when the actor has no prompt or the world is between levels, so spawn the prompt once the player is in the world. `Blueprints.preload` loads the class ahead of its first spawn; the first load can take most of a second, so do it when the resource starts.

The prompt is the game's own, so it shows the way the game's prompts do: to a player close by who faces it from the front. Turn it toward where players come from. A spawned Blueprint lives until `Blueprints.destroy`, a world reload, the player leaving or the resource stopping.

## Where to go next

- [Line traces](/guides/world/line-traces/) for finding what a player looks at.
- [Doors](/guides/world/doors/) for the game's doors and locks, which the server controls directly.
- [Loot](/guides/world/loot/) for the game's own chests and pickups.
- [World objects](/guides/world/objects-and-effects/) for placing your own meshes and Blueprints for every player.
