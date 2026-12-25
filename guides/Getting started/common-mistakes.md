---
title: Common mistakes
description: Mistakes the server does not report, such as comparing two player handles, a mistyped model path or an entity left in the wrong world, with what you see, why it happens and the code that works.
sidebar:
  order: 140
---

Most mistakes in a resource log an error, and [Debugging](/guides/getting-started/debugging/) covers where to read it. The ones on this page are quieter: the code runs, the server logs nothing, and the result is wrong. Look for what you see in the table, then read the section.

| What you see | Section |
| --- | --- |
| A check on a player is never true, or a message meant for the others also reaches its sender | [Comparing two players](#comparing-two-players) |
| A player sent to the world `player.id` is in another world | [Using a player's id as a world](#using-a-players-id-as-a-world) |
| An object never appears, and the server logs nothing | [A mistyped model path](#a-mistyped-model-path) |
| An NPC or object is missing in a dungeon or a private world | [An entity left in world 0](#an-entity-left-in-world-0) |
| Code meant for the arrival runs before the player lands | [Acting before the player arrives](#acting-before-the-player-arrives) |
| The ground disappears after a trip, and the player falls | [A camera left behind](#a-camera-left-behind) |
| Signs and names show on top of your menu | [Labels over a page](#labels-over-a-page) |
| A change to `package.json` does nothing | [Restarting after a manifest change](#restarting-after-a-manifest-change) |

## Comparing two players

Two handles for the same player are not always the same JavaScript object. `===`, `Array.includes`, and a `Set` or `Map` keyed by the player can all miss a player who is there. Compare and store `player.id` instead:

```js
// server/main.js
const ready = new Set(); // player ids

function markReady(player) {
  ready.add(player.id);
}

function tellOthers(sender, text) {
  for (const player of PlayerManager.getAll()) {
    if (player.id !== sender.id) player.sendChat(text);
  }
}

Events.on("playerDisconnected", (player) => {
  ready.delete(player.id);
});
```

An id lasts for one connection. To recognize a player who comes back, store their [`accountId`](/guides/core-concepts/authority/).

## Using a player's id as a world

It is tempting to give each player a private world with `player.setVirtualWorld(player.id)`. World numbers stop at `4294967295`, which is the global world, and a player's id can be higher than that. The call does not refuse it: the number wraps around, and the player lands in another world. Count your own worlds instead:

```js
// server/main.js
let nextWorld = 1;

function enterPrivateWorld(player) {
  const world = nextWorld++;
  player.setVirtualWorld(world);
  return world;
}
```

## A mistyped model path

`WorldObject.create` throws when a path is malformed, but the server cannot tell whether a well-formed path leads to a real asset. It returns an object as usual, and players see nothing. The client is the one that logs the problem, in `logs/ArcaneMP.log`:

```text
[UE4Reflection] [warning] Asset load failed: /Game/Props/SM_Chiar.SM_Chiar
```

Search that file for `Asset load failed` whenever something you created is invisible. A script can check too, as [Objects and effects](/guides/world/objects-and-effects/) shows with `spawnFailed`.

## An entity left in world 0

NPCs, objects and effects start in world 0 of Overland, even when the player they are for is somewhere else. Move each one after you create it:

```js
// server/main.js
function placeGuard(player, spot) {
  const guard = NPC.create("Goblin_Grunt", { x: spot.x, y: spot.y, z: spot.z });
  guard?.setVirtualWorld(player.virtualWorld, player.location()?.areaId);
  return guard;
}
```

The second argument is the map, which matters in a dungeon. See [Placing entities](/guides/core-concepts/virtual-worlds/#placing-entities).

## Acting before the player arrives

The calls that move a player return at once, before the player has moved. `playerFastTravelCompleted` is early too: it fires when the game accepts the trip. For anything that needs the player to be there, use `travelToMapAsync` or `teleportAsync` and check the status:

```js
// server/main.js
async function sendToArena(player, spot) {
  try {
    const trip = await player.teleportAsync(spot.x, spot.y, spot.z);
    if (trip.status === 0) player.sendChat("The duel begins!");
  } catch {
    // The player left before they arrived.
  }
}
```

[Travel between places](/guides/players/travel/) compares the four calls.

## A camera left behind

The game loads the world around the camera, not around the player. If a camera you activated still shows the old place after a trip, the ground at the new one can unload under the player, who then falls out of the world. Give the view back before you move the player:

```js
// client/main.js
Events.on("arena:leave", () => {
  if (Camera.active) Camera.restore({ duration: 0 });
  Events.emitServer("arena:camera-ready");
});
```

Move the player when the server receives `arena:camera-ready`, and activate a new camera after they arrive if you still need one.

## Labels over a page

A `TextLabel` is drawn on top of web views, so a sign in the world can cover your menu. Have the client say when a full-screen page opens and closes, and hide your labels for that player meanwhile:

```js
// client/main.js
function setMenuOpen(view, open) {
  if (open) Web.showView(view);
  else Web.hideView(view);
  Events.emitServer("menu:open", { open });
}
```

```js
// server/main.js
const signs = []; // only labels that every player sees

Events.onClient("menu:open", (player, payload) => {
  const open = payload?.open === true;
  for (const sign of signs) sign.setVisibleFor(player, !open);
});
```

Leave labels with a `showTo` or `hideFrom` list out of `signs`. `setVisibleFor(player, true)` also adds the player to `showTo` while it is set, and takes them off `hideFrom`, so closing the menu can show them a label meant for someone else.

## Restarting after a manifest change

`restart` runs a resource again without reading its `package.json`. After you add a script or a file to the manifest, use `ensure`, which reads it first:

```text
ensure my-gamemode
```

See [Run a local server](/guides/getting-started/local-server/) for the other console commands.
