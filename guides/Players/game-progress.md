---
title: Game progress
description: Keep what a player uncovers in the game's own world between visits, the puzzles and story beats its save data records, the beacons such as Merlin trials they complete, the fog they clear from the world map and the Floo flames they light, give it all back when they return, and send owl post of your own and follow which letters they read.
sidebar:
  order: 341
---

Hogwarts Legacy records a player's progress through its world in their save: the puzzles they have solved, the story beats they have reached, the Merlin trials and other beacons they have completed, the world map they have uncovered. A join loads without the player's save, so every visit starts from a fresh world: solved puzzles come up unsolved, and the map is fogged again.

The player's game reports each piece of progress to the server as they make it. A server that keeps progress between visits stores those reports per account or character and gives them back the next time the player connects.

| Progress | Reported by | Given back with |
| --- | --- | --- |
| [Save data rows](#puzzles-and-story-beats) | `playerSaveDataWritten` | `player.setSaveData` |
| [Beacons](#beacons) | `playerBeaconCompleted` | `player.setBeaconComplete` |
| [The world map](#the-world-map) | `playerMapDiscoveryChanged` and `player.getMapDiscovery()` | `player.setMapDiscovery` |
| [Floo flames](/guides/players/travel/#floo-flames) | `playerFastTravelUnlocked` | `player.setFastTravelUnlocked` |

Everything given back lasts for the connection, and every call throws for a player who is not connected.

## Puzzles and story beats

The game keeps a list of small records, its misc save data: a puzzle solved, a story beat reached. Each row has an `owner`, `"Player"` for the player's own story and puzzles, a `name` and a `value`. `playerSaveDataWritten(player, owner, name, value)` fires whenever the player's game writes one.

`player.setSaveData(owner, name, value)` writes a row into the player's game, now and after every load, for this connection. The puzzles and story beats that read these rows as they begin play come up unsolved after a join: Arithmancy doors, flying-key cabinets, moth frames and the Room of Admittance door among them. Writing back what `playerSaveDataWritten` reported keeps them solved. `"1"` is the value of a solved puzzle, and `null` stops writing a row.

```js
// server/main.js
Events.on("playerSaveDataWritten", (player, owner, name, value) => {
  saveRow(player, owner, name, value);
});

Events.on("playerConnected", async (player) => {
  const rows = await loadRows(player);
  if (!player.connected) return;
  for (const row of rows) player.setSaveData(row.owner, row.name, row.value);
});
```

`saveRow` and `loadRows` stand for your own store. Keep the latest value for each owner and name. `playerSaveDataWritten` does not fire for the rows `setSaveData` writes, so restoring them does not save them again. A level that is already standing reads a row the next time it loads, so give rows back as the player connects, before their world loads.

## Beacons

Some of the game's puzzles ask whether their beacon is complete: Merlin trials, Levioso statues, Incendio braziers and the like. `playerBeaconCompleted(player, name)` fires when the player's game counts one as completed, including the ones already done when their world loads.

`player.setBeaconComplete(name)` keeps a beacon completed in the player's game for this connection. A beacon registers as its level loads and is completed as it appears, so you can give the names back as soon as the player connects. `setBeaconComplete(name, false)` stops holding one.

```js
// server/main.js
Events.on("playerBeaconCompleted", (player, name) => {
  saveBeacon(player, name);
});

Events.on("playerConnected", async (player) => {
  const beacons = await loadBeacons(player);
  if (!player.connected) return;
  for (const name of beacons) player.setBeaconComplete(name);
});
```

Store the names as a set, since the event also reports the beacons that were already complete when the world loaded.

## The world map

The world map's fog of war lifts as the player explores. `player.getMapDiscovery()` returns how much of the map they have uncovered, as opaque text of about 5 KB to store per character. It is `null` until their world first loads. It covers the Overland world map only: dungeons keep their own fog.

`playerMapDiscoveryChanged(player)` fires when the player uncovers more of the map in their own game, at most every few seconds while they explore. Read the new state with `getMapDiscovery()` and save it. It does not fire for `setMapDiscovery`, nor for the map their world loads with.

`player.setMapDiscovery(discovery)` sets how much of the map the player has uncovered, for this connection. Pass a value `getMapDiscovery()` returned to restore it, `true` to lift all the fog, or `false` to fog everything. Their game applies it once their world has loaded, and they keep exploring from there. `getMapDiscovery()` reflects a `setMapDiscovery` call at once.

```js
// server/main.js
Events.on("playerMapDiscoveryChanged", (player) => {
  const discovery = player.getMapDiscovery();
  if (discovery) saveMapDiscovery(player, discovery);
});

Events.on("playerConnected", async (player) => {
  const saved = await loadMapDiscovery(player);
  if (saved && player.connected) player.setMapDiscovery(saved);
});
```

`playerMapDiscoveryChanged` replaces `playerMapDiscoveryChange`. The old name is still raised alongside it with the same arguments, but listen to the new one.

## Floo flames

The Floo flames a player lights are progress too, and they are kept the same way: save what `playerFastTravelUnlocked` reports and light the flames again with `player.setFastTravelUnlocked`. [Floo flames](/guides/players/travel/#floo-flames) covers it, along with `playerFastTravelRequest` for refusing a fast travel the player picks on their map.

## Owl post

A client script can send the local player owl post of its own. `Mail.compose(body, options)` delivers a real owl letter with your text, a sender's name and a portrait, and the letter is listed in the Field Guide with the game's own. `options.from` names the sender, the player's own character name by default, and `options.anonymous` overrides it. The other options, `key`, `live`, `silent` and `read`, are in the reference. `compose` writes to the game's save state.

`Mail.status()` reads the post back as text: the unread count and the sizes of the inbox and the archive. `Mail.inboxStates()` returns JSON text listing every letter, archived ones included, as `{ key, read, archived }`.

The game keeps whether a letter was read only for the session. To keep it past a rejoin, save it yourself: `mailRead(key, sender)` fires on the client as the player reads a letter, theirs or the game's, with the sender's id rather than their display name. It does not fire for a letter that loads, is restored or is composed already read.

```js
// client/main.js
Events.on("post:letter", (letter) => {
  Mail.compose(letter.body, { from: letter.from });
});

Events.on("mailRead", (key, sender) => {
  Events.emitServer("post:read", { key, sender });
});
```

## What a client can claim

Every report on this page comes from the player's own game, so a modified client can claim a solved puzzle, a completed beacon, a lit flame or an uncovered map. Saving those claims only gives the player back what their game said. Before you reward one, check it against what the server knows, as [Authority](/guides/core-concepts/authority/) explains.

## Where to go next

- [Travel between places](/guides/players/travel/) for fast travel, Floo flames and other maps.
- [Field Guide progress](/guides/players/field-guide/) for the Field Guide's collections and challenges.
- [Progression](/guides/players/progression/) for levels, spells and talents.
- [Join and spawn](/guides/players/join-and-spawn/) for the events of a visit.
