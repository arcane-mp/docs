---
title: Overview
description: What an ArcaneMP resource is, where its code runs, and which guide to open first.
sidebar:
  order: 1
---

ArcaneMP resources run JavaScript in one of two environments:

- **Server resources** run in Node.js and own authoritative game state.
- **Client resources** run in a sandboxed V8 context and control local presentation and input.

Use the navigation to browse the globals available to the selected environment. The same declarations that generate this reference can be loaded by an editor for autocomplete and type checking.

## Finding your way

**Start here:**

- [Run a local server](/guides/getting-started/local-server/) — a server on your own machine to join and reload resources on while you work.
- [Your first resource](/guides/getting-started/first-resource/) — the manifest, script roles, shipping Unreal content, load order, sharing code between resources, and cleaning up.
- [Use an AI assistant](/guides/getting-started/ai-assistants/) — one link that gives an assistant the whole documentation, installing it as a skill, and checking the code it writes.
- [Use TypeScript](/guides/getting-started/typescript/) — autocomplete and type checking for the whole API, in plain JavaScript or by compiling TypeScript.
- [Debugging](/guides/getting-started/debugging/) — where output and errors go on each side, what an error does to a resource, the engine's stat pages and console variables, measuring the frame rate, values kept on the player's PC, the clipboard, and what a bug report needs.
- [Common mistakes](/guides/getting-started/common-mistakes/) — mistakes the server does not report: comparing player handles, mistyped model paths, entities left in world 0, acting before a player arrives, and labels over a page.

**The ideas everything builds on:**

- [Authority](/guides/core-concepts/authority/) — what the server owns, what clients run and report, and how to handle what a client sends.
- [Events](/guides/core-concepts/events/) — listeners, the client/server bridge, the runtime event catalog, and the trust boundary.
- [State bags](/guides/core-concepts/state-bags/) — your own keys and values on players and other entities, replicated to the clients that need them.
- [Virtual worlds](/guides/core-concepts/virtual-worlds/) — separate copies of the world for arenas, events and spectators.

**Players:**

- [Join and spawn](/guides/players/join-and-spawn/) — admitting players, with join tickets, the events of a visit, spawn points, deaths and respawns, keeping a player from harm, and leaving.
- [Travel between places](/guides/players/travel/) — teleports, fast travel and Floo flames, loading another map, and the places the game builds from several maps.
- [Walking and seating players](/guides/players/walking-players/) — walking players to a point or after another player, crouching them or dropping them limp, seating them, landing a scripted flight, and following the local player's jumps, dodges and sprints.
- [Chat and commands](/guides/players/chat-and-commands/) — sending chat, taking over the chat relay, slash commands, and replacing the chat on the client.
- [Inventory](/guides/players/inventory/) — the server-owned inventory, atomic changes, stack sizes, mount holders, saving inventories, items the game hands out, using tools, and gear capacity and stats.
- [Appearance](/guides/players/appearance/) — saving and restoring looks, the character creator, clothes and cosmetics, house, size, disguises, animal forms and flying them, a shoulder animal, props, facial expressions, skin effects, material parameters such as glowing eyes, wand glow and blink smoke, and player collision.
- [Activities](/guides/players/activities/) — the game's own animated activities, from flying a Magic Kite Battle kite to opening a Howler, from the server or a client script.
- [Progression](/guides/players/progression/) — levels and experience, which spells players can cast, talents, and every talent in the game.
- [Game progress](/guides/players/game-progress/) — the puzzles, story beats, Merlin trial beacons, map discovery and Floo flames a player's game keeps, read and given back by the server.
- [Field Guide progress](/guides/players/field-guide/) — reading a character's collections and challenges, saving and restoring them between visits, and following progress as it is made.
- [Custom spells](/guides/players/custom-spells/) — spells of your own built on the game's, their casts, how PvP prices them and modded spells, casting and refusing spells from a client script, the game's abilities, and lessons of your own.

**NPCs and creatures:**

- [NPCs](/guides/npcs-and-creatures/npcs/) — spawning enemies, who runs their AI, controlling their health, targets and size, and switching their behaviour off.
- [Moving NPCs and creatures](/guides/npcs-and-creatures/movement/) — paths of waypoints for NPCs, beasts and characters, having them follow players and each other, idles, and arrival events.
- [Beasts and characters](/guides/npcs-and-creatures/beasts-and-characters/) — tame or wild beasts players care for, catch and ride, wounding and reviving them, a creature form's attacks, and townspeople, ghosts, house-elves and other characters with looks, clips, wands and props.
- [Catching beasts](/guides/npcs-and-creatures/catching-beasts/) — the Nab-Sack, refereeing catches, keeping a player's bag across reconnects, and releasing beasts.

**PvE:**

- [Fighting NPCs](/guides/pve/fighting-npcs/) — how several players fight one NPC, which player runs it, damage, spell-hit and death events, putting NPCs on a side, damage multipliers, and bosses.
- [Rewards and loot](/guides/pve/rewards-and-loot/) — what an NPC's death pays and to whom.
- [Combat arenas](/guides/pve/arenas/) — the Overland's two combat arenas run on the server: starting them, their waves and events, and what they pay.

**Encounters:**

- [Encounter policy](/guides/encounters/encounter-policy/) — whether Overland's camps and roaming encounters are off or run by the server.
- [Camps](/guides/encounters/camps/) — server-run enemy camps, how they come back, and when they are cleared.
- [World events](/guides/encounters/world-events/) — the roaming encounters, their cooldowns, starting or resetting one yourself, and the giant squid.
- [Zones](/guides/encounters/zones/) — areas the server watches for players and other entities coming and going, and hazards that hurt, fog and tint the players inside.

**PvP:**

- [Rules and relations](/guides/pvp/rules-and-relations/) — which players may fight: the rules, pairs, flags and teams, reading relations, hiding players from some players, and the stealth stance.
- [Hits and defeat](/guides/pvp/hits-and-defeat/) — how a hit lands, what it costs, the policy hook, kneeling and death, an opponent's health bar, staggers, and spell cooldowns.
- [Duels and wand links](/guides/pvp/duels-and-wand-links/) — one-on-one duels and the game's beam contest.

**World:**

- [Time and weather](/guides/world/time-and-weather/) — the shared clock, calendar, season and weather, holiday decor, the Headmaster's office, the Great Hall's meals and banners, and one client's own sky.
- [Crowds](/guides/world/crowds/) — bringing back the game's own students, townsfolk and shopkeepers on a client, keeping chosen NPCs out, and thinning the crowd by area.
- [Objects and effects](/guides/world/objects-and-effects/) — placing, moving and animating props from the game's meshes and Blueprints, their sounds, objects riding each other, pictures and web pages shown on them, visual effects that can follow an entity, and material parameter collections.
- [Text labels](/guides/world/text-labels/) — text the server floats over a place or an entity for every nearby player: its look, markup, attaching it, and who sees it.
- [Lights](/guides/world/lights/) — point and spot lights placed by the server, from the game's own fixtures, aimed or riding an entity, their shadows and cost, lifetime and world.
- [Physics objects](/guides/world/physics-objects/) — objects that fall, roll and fly, pushing and throwing them, and letting players carry them.
- [Level objects and Blueprints](/guides/world/level-objects/) — hiding the level's own objects, turning off their prompts, finding objects, seats and interaction points nearby, hearing F on them, and Blueprints spawned on one player's game.
- [Doors](/guides/world/doors/) — holding the game's doors locked or open for everyone, padlock levels, sharing the locks players open, deciding who gets in, and opening other houses' common rooms to a player.
- [Gates](/guides/world/gates/) — portcullises, the rune gate, goblin camp gates, crawl grates and Arithmancy doors, held for everyone or set for one player.
- [Houses and common rooms](/guides/world/houses-and-common-rooms/) — house points, common room entrances and passwords, the dormitory staircases, and the duelling table.
- [Loot](/guides/world/loot/) — server-owned chests, moonstones and foragables, per-player contents, switching off the game's own loot and the Field Guide's collectables, and running its deposits and foragables from the server.
- [Hogwarts Express](/guides/world/hogwarts-express/) — running the train from the server, stopping it at Hogsmeade, its events, and the Foundations timetable.
- [Line traces](/guides/world/line-traces/) — finding what a line through the world hits first, from a client script.
- [Shapes](/guides/world/shapes/) — drawing rings, spheres, boxes, cylinders, polygons and lines in the world from a client script, to show zones or debug traces, and invisible colliders from the server that stop players and spells.

**Room of Requirement:**

- [Rooms](/guides/room-of-requirement/rooms/) — loading rooms under ids of your own, letting players decorate them, and saving what they build.
- [Doors and visits](/guides/room-of-requirement/doors-and-visits/) — where each player's door leads, taking players in, visitors, and who is where.
- [Wings, vivariums and recipes](/guides/room-of-requirement/unlocks/) — opening a room's expansions, vivarium biomes and lighting, and giving players the conjuration recipes.
- [Vivarium beasts](/guides/room-of-requirement/vivariums/) — the beasts a room keeps in its vivariums, refereeing players' moves, harvests and breeds, and saving the beasts with the room.
- [Brewing and herbology](/guides/room-of-requirement/brewing-and-herbology/) — the room's potion stations, planters and looms, cauldrons and herb plots the server owns, and what a player's game believes about them.

**User interface:**

- [Web views](/guides/user-interface/web-views/) — HTML interfaces in the game, messages between the page and your scripts, and the player's microphone and camera.
- [Avatar preview](/guides/user-interface/avatar-preview/) — the player's own live figure framed in a web page, for gear panes and wardrobes, on a backdrop that can match the page.
- [HUD, prompts and nametags](/guides/user-interface/hud-and-nametags/) — hiding the game's HUD, the player's own HUD settings, interaction prompts, and what players' nametags show.
- [Map markers](/guides/user-interface/map-markers/) — markers, search circles and routes on the map, the player's own waypoint, player blips, the game's own map icons, the minimap, and top-down captures for a map of your own.
- [Keys and menus](/guides/user-interface/keys-and-menus/) — key bindings, keybinds players change on the game's Controls page, taking keys from the game, locking the controls, keeping the game's own menus and settings shut or opening them, and following the player's spell sets.
- [Emote wheel](/guides/user-interface/emote-wheel/) — filling the game's emote wheel with your own emotes and reacting to the player's pick.
- [Discord presence](/guides/user-interface/discord-presence/) — setting the player's Discord rich presence from a client script: its lines, images, timer, party and secrets.

**Camera and sound:**

- [Camera](/guides/camera-and-sound/camera/) — taking over the view with shots, paths and orbits, mouse look, fades and handing it back, world points on the screen, screenshots, and the game's own camera: its distance, field of view, view distance, first person and broom free look.
- [Post-processing](/guides/camera-and-sound/post-processing/) — grading a player's view with photo-mode presets, settings and full-screen materials, faded in and out.
- [Audio](/guides/camera-and-sound/audio/) — the game's sounds from the server or a client, on places, players and world objects, soundbanks, music, and muting the game's own dialogue and sound events.
- [Voice chat](/guides/camera-and-sound/voice-chat/) — who hears whom, voice ranges and tiers, muting, each player's voice settings, and spoken incantations.

**Mounts and races:**

- [Brooms and mounts](/guides/mounts-and-races/brooms-and-mounts/) — giving players brooms and creatures, mounting and dismounting, broom speed and flight overrides, keeping a rider on the broom, aiming from a broom, riding a world object, and keeping riders out.
- [Races](/guides/mounts-and-races/races/) — the game's broom races on tracks of your own, each racer's rings and finish, for several players, timed by the server.

**Quidditch:**

- [Running a match](/guides/quidditch/running-a-match/) — hoops, a quaffle players carry and throw, bludgers and the snitch, all run on the server.

**Running a server:**

- [Hosting a server](/guides/hosting-a-server/run-a-server/) — installing on Windows or Linux, Foundations, ports, the masterlist, and updates.
- [Server configuration](/guides/hosting-a-server/configuration/) — every `server.json` key, command-line flags, passwords, required mods and reading a player's mods, respawning, downloads from a CDN or cache, telemetry, and the information API.
- [Docker and game panels](/guides/hosting-a-server/docker/) — the public server image, Compose, and the Pterodactyl and Pelican egg.
- [Player guide](/guides/hosting-a-server/player-guide/) — the page to send your players: installing the client, joining, ArcaneMP's settings in the game, updates and bug reports.

## Server example

```js
Events.on("playerConnected", (player) => {
  player.sendChat(`Welcome to the castle, ${player.nickname}!`);

  const npc = NPC.create("Goblin_Grunt", { x: 250, y: 120, z: 0 });
  if (npc) {
    npc.setMaxHealth(500);
  }
});
```

## Server-authoritative inventory

Server resources load and save inventory however they choose. The framework only owns the connected session shadow and its projection into the native client:

```js
Events.on("playerConnected", (player) => {
  loadInventory(player, (items) => {
    player.inventory.replace(items, (error) => {
      if (error) player.kick(`Inventory sync failed: ${error.code}`);
    });
  });
});

function reward(player, itemId, count) {
  player.inventory.give(itemId, count, {}, (error, result) => {
    if (error) {
      console.error(error.code, error.message);
      return;
    }
    console.log(`inventory revision ${result.revision} sent`);
  });
}
```

`player.inventory.list()`, `count()`, and `has()` read only server memory. Client inventory state never grants items to the server inventory.

## Client example

```js
Events.on("season", (payload) => {
  Game.notify(`The season is now ${payload.name}`);
});

const pos = LocalPlayer.getPosition();
if (pos) {
  console.log(pos.x, pos.y, pos.z);
}

Key.bind("f6", () => {
  if (Camera.active) {
    Camera.clearLookAt();
    Camera.restore({ duration: 0.5, curve: "easeOut" });
    return;
  }

  const target = LocalPlayer.getPosition();
  const view = Camera.capture();
  if (!target || !view) return;
  Camera.activate({ position: { x: target.x + 300, y: target.y, z: target.z + 100 }, rotation: view.rotation });
  Camera.orbit(target, { radius: 300, height: 100, speed: 25 });
});
```

> Server and client declarations must be loaded separately. A global shown in one environment is not automatically available in the other.
