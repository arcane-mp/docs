---
title: Level objects and Blueprints
description: Hide the game's own placed furniture, props and walls for every player or for one virtual world, turn off the game's F prompts on chests, doors and benches, find the objects, seats and interaction points around a player, hear when a player presses F on one, keep the game's repairable objects broken or repaired alike for everyone, and spawn a mod's Blueprints and meshes on one player's game.
sidebar:
  order: 517
---

The game's levels are full of placed objects: furniture, props, walls, chests and benches. `LevelObjects` reaches them by keys that are the same on every player's game. The server hides them, or turns their F prompts off, for everyone, and a client script finds them, along with the seats and interaction points around its player.

The client's `Blueprints` goes the other way: it spawns a mod's Blueprints and meshes on that one player's game and drives them from a client script.

## Keys

A key names one placed object:

| Key | Names |
| --- | --- |
| `<level>:<actor>` | A whole actor |
| `<level>:<actor>.<component>#<instance>` | One copy of an instanced mesh, such as one chair of a row |

Actor names are each player's game's own and differ between players, but keys do not, so a client can send a key to the server and the server can hand it to every client. Keys come from:

- `LevelObjects.near`, `LevelObjects.objects` and `LevelObjects.describe` on the client, covered in [Finding objects](#finding-objects).
- `levelObject` on a [line trace](/guides/world/line-traces/)'s hit, covered in [What the player is looking at](#what-the-player-is-looking-at).
- `levelObject` on [`objectInteracted`](#when-a-player-presses-f).

Characters, controllers, the level's info actors and anything spawned at runtime have no key and cannot be hidden.

## Finding objects

`LevelObjects.near(options)` returns the placed objects within a radius of the local player, nearest first, each with its distance. It is empty before the player spawns.

```js
// client/main.js
Key.bind("k", "down", () => {
  for (const obj of LevelObjects.near({ radius: 500, visible: true, limit: 10 })) {
    console.log(`${obj.key} ${obj.class} mesh=${obj.mesh} ${Math.round(obj.distance ?? 0)} cm away`);
  }
});
```

| Option | Meaning |
| --- | --- |
| `radius` | Centimetres, up to 20000: 1000 by default. It is measured to the nearest point of an actor's bounds, 0 inside them, or to an instance's origin |
| `center` | Where to measure from: the local player by default |
| `visible` | `true` keeps only what drew on screen in the last quarter second, in view and not hidden behind something, and `false` only what did not. An instance counts as on screen when any instance of its mesh drew. Both by default |
| `hidden` | `true` keeps only what the server hides on this client, `false` only what shows. Both by default |
| `instances` | Also lists each instance of an instanced mesh under its own key: `false` by default |
| `limit` | At most this many, from 1 to 500: 100 by default |

Each object comes back as a `LevelObjectInfo`:

| Field | Meaning |
| --- | --- |
| `key` | What the server's `LevelObjects.hide` takes |
| `level`, `actor`, `class` | The level's map name, and the actor's name and class |
| `component`, `instance` | For one instance's key, the instanced component and the instance |
| `mesh` | The static mesh it draws, the root's for an actor, or `null` |
| `position` | The actor's root, or the instance's origin |
| `bounds` | An actor's world-space box, as `center` and `extent`, half its size |
| `instanced` | An actor's instanced meshes, each with its `component`, its `count` of instances, numbered from 0, and its `mesh` |
| `hidden` | Whether this client has it hidden right now |
| `distance` | From `near`: centimetres from where the search was centred |

`LevelObjects.objects(level)` lists every placed actor this client could hide in a loaded level, such as `"SUB_GEN_A_POP_One"`, a Hogsmeade house's furniture, and is empty while that level is not loaded. `LevelObjects.describe(key)` returns the object a key names, or `null` while its level is not loaded on this client.

`World.isReady()` tells whether the playable world is ready on this client, and `World.currentLevelName()` returns the name of its current level. `World.setBoundaryPolicy(remove)` sets how this client enforces the game's boundary volumes, with `true` to remove them.

### What the player is looking at

A hit from `World.lineTrace` carries `levelObject`, the key of the placed object it hit, or one instance's key on an instanced mesh. It is `null` for an entity, for characters and for anything spawned at runtime.

`Camera.screenToRay(x, y)` gives the ray through a point of the player's view, in the same fractions from the top-left that `Camera.worldToScreen` returns: an `origin` just in front of the camera and a unit direction, `dir`. It is `null` without a view. Tracing along the ray through the middle of the screen finds what the player is pointing at:

```js
// client/main.js
function pickLevelObject(range = 5000) {
  const ray = Camera.screenToRay(0.5, 0.5);
  if (!ray) return null;
  const { origin, dir } = ray;
  const hit = World.lineTrace(origin, {
    x: origin.x + dir.x * range,
    y: origin.y + dir.y * range,
    z: origin.z + dir.z * range,
  });
  return hit ? hit.levelObject : null;
}

Key.bind("h", "down", () => {
  const key = pickLevelObject();
  if (key) Events.emitServer("builder:hide", { key });
});
```

The server then decides whether to hide it, as the next section shows. [Line traces](/guides/world/line-traces/) covers what else a hit says and the options that change what a trace stops on.

## Hiding objects

`LevelObjects.hide(key)` hides an object for every player. Each player's game hides it and turns its collision off, now and whenever its level streams back in:

```js
// server/main.js
Events.onClient("builder:hide", (player, payload) => {
  const key = payload?.key;
  if (!isBuilder(player) || typeof key !== "string") return;
  if (!LevelObjects.hide(key)) player.sendChat("Nothing more can be hidden there.");
});
```

What may be hidden is the server's call: players' games refuse only characters, controllers, the level's info actors and anything spawned at runtime. `hide` returns `false` only when the server already hides 50000 objects or the level's list is full.

- `LevelObjects.show(key)` brings a hidden object back, and returns `false` when it was not hidden.
- `LevelObjects.isHidden(key)` tells whether the server hides it.
- `LevelObjects.list(level)` returns every hidden key, sorted, or one level's when you name it.
- `LevelObjects.showAll(level)` brings back every hidden object, or one level's, and returns how many.
- `LevelObjects.count()` returns how many objects the server hides.

### In one virtual world

Each of those calls takes a virtual world after the key or level. With one, the object is hidden only for the players in that [virtual world](/guides/core-concepts/virtual-worlds/). Each world keeps its own list, apart from the every-world list that a call without a world, or with `null`, works on:

```js
// server/main.js
function clearHallForTrial(world, keys) {
  for (const key of keys) LevelObjects.hide(key, world);
}

function endTrial(world) {
  LevelObjects.showAll(null, world);
}
```

`show`, `isHidden`, `list` and `showAll` read and change only the list you name, so an object hidden in the every-world list is not brought back by `show(key, world)`.

### On the client

A client hides what the server lists. `LevelObjects.isHidden(key)` and `LevelObjects.hidden(level)` read the server's list as this client last heard it, and the `hidden` filter of `near` and the `hidden` field of each object tell what this client hides right now.

## Turning off the game's prompts

`LevelObjects.disableInteraction(key)` turns a placed actor's native F prompt off for every player: a chest, door, page or bench the game offers to interact with. It stays off whenever its level streams back in, and again whenever the game turns it back on. The actor stays as it was otherwise.

```js
// server/main.js
LevelObjects.disableInteraction(noticeBoard);
```

- `LevelObjects.enableInteraction(key)` gives the prompt back, and returns `false` when it was not off.
- `LevelObjects.isInteractionDisabled(key)` tells whether the server keeps it off.
- `LevelObjects.disabledInteractions(level)` returns every key whose prompt is off, sorted, or one level's.
- `LevelObjects.enableAllInteractions(level)` gives every prompt back, or one level's, and returns how many.

`disableInteraction` returns `false` only when 50000 prompts are already off or the level's list is full. It has no virtual world: a prompt is off for every player.

### Finding interaction points

The keys come from `LevelObjects.interactions(options)` on a client. It lists the game's native F interaction points around the local player, nearest first: every actor registered with the game's Interact sense, plus the ones the server turned off. Only what is loaded on that client is listed, and it is empty before the player spawns.

```js
// client/main.js
Key.bind("j", "down", () => {
  for (const point of LevelObjects.interactions({ radius: 800 })) {
    console.log(`${point.key} ${point.action} enabled=${point.enabled} disabled=${point.disabled}`);
  }
});
```

| Option | Meaning |
| --- | --- |
| `radius` | Centimetres to the actor's origin, up to 20000: 2000 by default |
| `center` | Where to measure from: the local player by default |
| `enabled` | `true` keeps only what offers its prompt now, `false` only what does not. Both by default |
| `limit` | At most this many, from 1 to 500: 100 by default |

Each point has its `key`, its `actor` and `class`, its `position` and `distance`, and `action`, the verb its prompt shows, such as `"Open"`, `"Loot"`, `"Sit"` or `"Talk"`, or `null`. `enabled` is whether it offers its prompt on this client right now, and `disabled` whether the server keeps it off. `key` is `null` for an actor spawned at runtime, such as an NPC or a dropped item, which no key names and which the server cannot turn off.

`LevelObjects.isInteractionDisabled(key)` and `LevelObjects.disabledInteractions(level)` read the server's list as this client last heard it.

## Seats

`LevelObjects.seats(options)` lists the chairs, benches and beds near the local player, nearest first, with one row for each place the game would sit a character:

```js
// client/main.js
const seat = LevelObjects.seats({ radius: 600, limit: 1 })[0];
if (seat) Events.emitServer("seat:nearest", { key: seat.key, position: seat.position, yaw: seat.yaw });
```

It takes `radius`, 1500 cm by default, `center` and `limit`, 20 by default, and ignores `visible`, `hidden` and `instances`. The scan is cached for 5 seconds, or until a level streams.

| Field | Meaning |
| --- | --- |
| `key` | The furniture's key, its station and the place's index, the same on every client |
| `position` | Where the game starts its sit, in world centimetres |
| `yaw` | The way a sitter faces, in degrees |
| `bed` | A bed rather than a seat |
| `kind` | The furniture as the game types it, in lowercase, such as `"bench2x2p"`, `"chair1p"`, `"stooltall"`, `"officedesk"` or `"bed"`; `"none"` when untyped |
| `prop` | The furniture mesh, or `null` for a place that sits a body on the level's own geometry |
| `dist` | Centimetres from where the search was centred |

## When a player presses F

A client raises `objectInteracted` when its player presses F on one of the game's own interactables that hears the press as `InteractionInitiated`: chests, doors, locks, notices, portkeys and the like. It is raised as the object is told, before it reacts, and whether or not it then does anything. An interactable that takes F another way raises nothing.

```js
// client/main.js
Events.on("objectInteracted", (interaction) => {
  if (interaction.levelObject) Events.emitServer("touched", { key: interaction.levelObject });
});
```

| Field | Meaning |
| --- | --- |
| `actor` | The object's `name` and `class`. Names are this client's own and differ between clients: send `levelObject` or `entity` instead |
| `levelObject` | The key of a placed level object, or `null` for an entity and anything spawned at runtime |
| `entity` | The `type` and `id` of the replicated entity whose body it is, or `null` |
| `position` | Where the object stands |

It is the player's game reporting, so treat what it sends as a claim, as [Authority](/guides/core-concepts/authority/) explains.

## Broken and repaired objects

The game's repairable objects, such as statues and suits of armour, break and mend in each player's game separately. A client's `Breakables` applies one state for each that the server keeps. There is no server call for it, so your resource carries the state between clients and the server with its own events:

```js
// client/main.js
Events.on("resourceStart", (resourceName) => {
  if (resourceName !== "my-gamemode") return;
  Breakables.arm();
  Events.emitServer("repairs:sync");
});

Events.on("breakableState", (uid, state) => Events.emitServer("repairs:report", { uid, state }));
Events.on("repairs:all", (states) => Breakables.applyStates(states));
Events.on("repairs:state", (change) => Breakables.setState(change.uid, change.state));
```

```js
// server/main.js
const repairs = new Map();

Events.onClient("repairs:sync", (player) => {
  const states = [...repairs].map(([uid, state]) => ({ uid, state }));
  player.emit("repairs:all", JSON.stringify(states));
});

Events.onClient("repairs:report", (player, change) => {
  if (!change || typeof change.uid !== "number") return;
  if (change.state !== "broken" && change.state !== "repaired") return;
  repairs.set(change.uid, change.state);
  Events.emitAllClients("repairs:state", { uid: change.uid, state: change.state });
});
```

- `Breakables.arm()` watches the game's own repair-done and fully-broken events, and raises `breakableState(uid, state, cls)` when the local player breaks or repairs an object, with `state` `"broken"` or `"repaired"`. `Breakables.isInstalled()` tells whether that watch is live. The player's game reports it, so treat it as a claim.
- `Breakables.setState(uid, state, instant)` records the server's state for one object and applies it if the object is loaded, with the game's repair animation unless `instant` is `true`. It is applied again whenever the object's part of the world streams in.
- `Breakables.applyStates(states, instant)` records a whole list of `{ uid, state }`, applied instantly unless `instant` is `false`, and returns how many applied to loaded objects.
- `Breakables.clear()` forgets every recorded state. `Breakables.rescan()` indexes every loaded part of the world again, applies what is recorded and returns how many states are recorded.

`uid` is the game's own id for the object, the same on every client. `Breakables.list(radius)` lists the loaded repairables nearest first, or all of them with a `radius` of 0 or none, each with its `uid`, `name` and class, `cls`, whether it is `broken` or `repairing` now, its distance, `dist`, and its position.

## Blueprints on one player's game

`Blueprints` spawns Blueprint actors from a mod's pak on this client only, and drives them by reflection: it calls their functions, reads and writes their variables, and hears their events. Nobody else sees them. To place a Blueprint every nearby player sees, create a [world object](/guides/world/objects-and-effects/#blueprint-objects) from the server instead. A resource can bring its own pak as [Unreal content](/guides/getting-started/first-resource/#unreal-content).

```js
// client/main.js
const SHRINE = "/Game/Mods/MyMod/BP_Shrine.BP_Shrine_C";
Blueprints.preload(SHRINE);

let shrine = 0;

function placeShrine(at) {
  shrine = Blueprints.spawn(SHRINE, at.x, at.y, at.z, {
    yaw: 90,
    props: { Charges: 3 },
    watch: ["OnActivated"],
  });
  if (!shrine) console.log("The shrine did not spawn.");
}

Events.on("blueprintEvent", (handle, functionName, params) => {
  if (handle !== shrine || functionName !== "OnActivated") return;
  Events.emitServer("shrine:used", { left: Blueprints.get(shrine, "Charges") });
});
```

`Blueprints.preload(classPath)` loads a class ahead of its first spawn and returns whether it loaded and is a Blueprint actor. The load is synchronous and can take most of a second the first time, so do it when the resource starts.

`Blueprints.spawn(classPath, x, y, z, options)` spawns one at a world position, given as three numbers or one `{ x, y, z }`, and returns a handle, or 0 when the class did not load, is not a Blueprint actor, or a `props` or `watch` entry was refused. Its options are a `yaw` in degrees, `props`, variables set before its construction script and BeginPlay run, and `watch`, functions to hear from before those run, which is the only way to hear them. It lives until `Blueprints.destroy(handle)`, `Blueprints.destroyAll()`, a world reload, a disconnect, or the resource stopping. `Blueprints.isValid(handle)` tells whether its actor is still alive.

A handle belongs to the resource that spawned it: no other resource can use it.

### Calling functions and variables

| Call | What it does |
| --- | --- |
| `Blueprints.call(handle, functionName, args)` | Calls a function or custom event on the Blueprint or a parent class, with its inputs by parameter name. An input left out is its default-constructed value. It returns the outputs by name, the return value as `ReturnValue`, or `null` when the handle, the function or an argument was refused, or the function is an event the Blueprint does not implement |
| `Blueprints.get(handle, property)` | Reads a variable, or `undefined` when it is missing or of a type the bridge does not carry |
| `Blueprints.set(handle, property, value)` | Writes a variable in place, with no setter or RepNotify running. `false` when the variable is missing, the value is of another type or a number does not fit |

Values are booleans, numbers, strings for FString, FName and FText, `{ x, y, z }` for a vector or a rotator, read as pitch, yaw and roll, and a handle for a reference to another Blueprint this resource spawned.

### Hearing its events

`Blueprints.watch(handle, functionName)` raises `blueprintEvent(handle, functionName, params)` each time the engine dispatches that function on the actor: engine events, timers, input and Event Dispatcher bindings. `params` holds its parameters by name, read after the call. A call one Blueprint graph makes into another is not dispatched that way, and is not heard. `watch` returns `false` when the handle or function is unknown, the function is an event the Blueprint does not implement, or 64 watches are already held.

### Its interact prompt

`Blueprints.setCallout(handle, callout)` changes the game's own interact prompt on a spawned Blueprint that carries one, such as `/Game/Gameplay/Blueprints/Utilities/BP_Interact_SetStat.BP_Interact_SetStat_C`. A prompt already on screen updates.

```js
// client/main.js
const STAND = "/Game/Gameplay/Blueprints/Utilities/BP_Interact_SetStat.BP_Interact_SetStat_C";

const stand = Blueprints.spawn(STAND, x, y, z);
if (stand) Blueprints.setCallout(stand, { title: "Owl Post", action: "Enter" });
```

`title` is shown as written, and `action` is one of the game's own verbs, such as `"Open"`, `"Talk"` or `"Read"`, which the game translates. A field you leave out keeps its value. Set the title here rather than through a Blueprint variable: a Blueprint that marks its title translatable shows a variable's text as a missing translation. It returns `false` when the handle is unknown, the actor has no prompt, neither field was given, or the world cannot take the change, around a level load.

### Meshes

`Blueprints.spawnMesh(meshPath, x, y, z, options)` spawns a static or skeletal mesh on this client only: a prop or a creature only this player sees. Its options are a `yaw`, a uniform `scale`, 1 by default, and an `animation` a skeletal mesh plays, looping unless `loop` is `false`. It returns a handle, or 0 when the mesh or animation did not load or the world refused. Destroy it as you would a Blueprint; it has no functions or variables to reach.

```js
// client/main.js
const owl = Blueprints.spawnMesh("/Game/RiggedObjects/Creatures/Owl/SK_EagleOwl.SK_EagleOwl", x, y, z, { yaw: 180 });
```

## Where to go next

- [Objects and effects](/guides/world/objects-and-effects/) for props, Blueprints and effects every nearby player sees.
- [Line traces](/guides/world/line-traces/) for finding what a line through the world hits.
- [Doors](/guides/world/doors/) for locking and opening the game's doors.
- [Virtual worlds](/guides/core-concepts/virtual-worlds/) for who sees what.
