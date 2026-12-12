---
title: Houses and common rooms
description: Keep the house points every player's hourglasses fill to, decide which of the game's own awards count, open or shut each house's common-room entrance for everyone, bar it for one player until they give a password, let staff up the girls' dormitory staircases, and raise the dueling table in the Defence Against the Dark Arts classroom.
sidebar:
  order: 527
---

The server keeps the four houses' points and decides who gets into each common room. Every player's game follows what it holds: the hourglasses in the Reception Hall fill to the server's standings, and each common-room entrance opens or stays shut as the server says.

## House points

`HousePoints` holds the standings, the same for every player. Every house starts at 0, and every player's game uses them, so the four hourglasses fill to them for everyone.

```js
// server/main.js
Events.on("chatCommand", (player, message, command, args) => {
  if (command !== "points" || !isProfessor(player)) return;
  const [name, amount] = args;
  const house = HousePoints.houses.find((h) => h.toLowerCase() === String(name).toLowerCase());
  const delta = Number(amount);
  if (!house || !Number.isInteger(delta)) {
    player.sendChat("Usage: /points <house> <amount>");
    return;
  }
  const total = HousePoints.add(house, delta);
  Chat.sendToAll(`${delta >= 0 ? delta : -delta} points ${delta >= 0 ? "to" : "from"} ${house}. ${house} now has ${total}.`);
});
```

| Call | What it does |
| --- | --- |
| `HousePoints.houses` | The four houses, spelt as the game spells them |
| `HousePoints.get(house)` | One house's standing |
| `HousePoints.all()` | Every house's standing, as `{ Gryffindor, Hufflepuff, Ravenclaw, Slytherin }` |
| `HousePoints.set(house, points)` | Sets one house's standing. `false` outside ±1000000 |
| `HousePoints.add(house, delta)` | Adds to one house, or takes away with a negative `delta`, and returns the new standing, clamped to ±1000000 |
| `HousePoints.setAll(points)` | Sets several houses in one change. Houses left out keep theirs, and a value outside ±1000000 returns `false` and changes nothing |

Houses are named in any case. Standings start at 0, so a resource that keeps them across restarts saves them and puts them back with `setAll` when it starts:

```js
// server/main.js
HousePoints.setAll(loadSavedStandings());
```

### When standings change

Every change raises `housePointsChanged(house, points, previous)`, with the house's new standing and the one before it. The older `housePointsChange` is raised alongside it with the same arguments; listen to `housePointsChanged`. [Time and weather](/guides/world/time-and-weather/#the-great-halls-banners) hangs the leading house's banners from it.

### Awards from the game

The game awards and takes points itself, in classes, quests and its story. On a server, a player's game does not change the standings: it asks, and the server raises `housePointsRequest(player, request)`:

| Field | Meaning |
| --- | --- |
| `house` | The house the game named |
| `delta` | Points to add, or negative to take away |
| `source` | `"award"` for gameplay such as classes and quests. `"houseCup"` for the story's end-of-year rig, which hands the player's house a 150-point lead |

An ordinary award of up to 100 points counts unless a handler returns `false` synchronously. This keeps the story's rig out of the standings:

```js
// server/main.js
Events.on("housePointsRequest", (player, request) => {
  if (request.source === "houseCup") return false;
});
```

It is the player's game asking, so treat it as a [request](/guides/core-concepts/authority/#what-clients-report) your server decides.

### On the client

A client's `HousePoints.get(house)` and `HousePoints.all()` read the standings as its game sees them: the server's on a server, else the game's own, and `null` with neither.

## Common-room entrances

The game opens each house's common-room entrance to the members of that house. The server can hold an entrance open or shut for everyone, or keep it shut for one player. [Doors](/guides/world/doors/#common-rooms) covers the other way round, `player.commonRooms`, which opens other houses' entrances to a player such as a member of staff.

### For everyone

`World.setCommonRoomEntrance(house, state)` holds a house's entrance on every player's game, with its own animation, sound and collision: the Gryffindor portrait, the Hufflepuff barrel, the Ravenclaw eagle door or the Slytherin wall.

| `state` | Entrance |
| --- | --- |
| `"open"` | Opens and stays open, for everyone |
| `"closed"` | Closes and stays shut, for the house's own members and professors too |
| `"game"` (the default) | Goes back to its own trigger: it opens for whoever the trigger admits, a player already standing in it included, and otherwise closes |

```js
// server/main.js
function lockDown() {
  World.setCommonRoomEntrance("Gryffindor", "closed");
  World.setCommonRoomEntrance("Hufflepuff", "closed");
  World.setCommonRoomEntrance("Ravenclaw", "closed");
  World.setCommonRoomEntrance("Slytherin", "closed");
}
```

A loaded entrance follows at once, wherever the players are, and one that streams in later comes in that way. While an entrance is held, `player.commonRooms` does not open it. The house is matched in any case, and an unknown house or state returns `false`. `World.commonRoomEntrances` reads every house's setting back.

### Barring one player

`player.commonRoomsBarred` lists the common rooms whose entrance stays shut for one player, their own house's included: it does not open as they walk up, though it still opens for anyone else it admits. It wins over `player.commonRooms`, but `World.setCommonRoomEntrance(house, "open")` still opens it for everyone. Assign `[]` to lift it.

A client's `World.commonRoomEntrances()` tells, for each house, whether its player stands in the entrance's trigger, the spot where it decides whom to let in. That is the moment to ask for a password:

```js
// client/main.js
let waitingAt = null;

setInterval(() => {
  const entrances = World.commonRoomEntrances();
  const house = Object.keys(entrances).find((name) => entrances[name].near && !entrances[name].open) ?? null;
  if (house && house !== waitingAt) Events.emitServer("commonRoom:arrived", { house });
  waitingAt = house;
}, 500);
```

```js
// server/main.js
const PASSWORDS = {
  Gryffindor: "caput draconis",
  Hufflepuff: "helga hufflepuff",
  Ravenclaw: "wit beyond measure",
  Slytherin: "pure blood",
};

function barOwnCommonRoom(player) {
  if (player.house !== "Unaffiliated") player.commonRoomsBarred = [player.house];
}

Events.onClient("commonRoom:arrived", (player, payload) => {
  const house = payload?.house;
  if (typeof house === "string" && player.commonRoomsBarred.some((barred) => barred === house)) {
    player.sendChat("The entrance waits for a password. Say it with /password.");
  }
});

Events.on("chatCommand", (player, message, command, args) => {
  if (command !== "password" || player.house === "Unaffiliated") return;
  if (args.join(" ").toLowerCase() === PASSWORDS[player.house]) {
    player.commonRoomsBarred = [];
  } else {
    player.sendChat("Nothing happens.");
  }
});
```

Call `barOwnCommonRoom` once a player's house is set, such as when they join. The bar lifts when they give their house's password, and the entrance then opens for them as it would for any member of their house.

Each entry of `World.commonRoomEntrances()` on the client has:

| Field | Meaning |
| --- | --- |
| `state` | The server's setting for it: `"game"`, `"open"` or `"closed"` |
| `loaded` | Whether it is in play on this client |
| `open` | Whether it stands open or is opening, or `null` when it is not loaded |
| `near` | Whether the local player stands in its trigger |

### Dormitories

The game's dormitory staircases check a player's pronoun, and the girls' staircases turn into a slide under a wizard. `player.dormitories` lists the staircases a player may climb besides their own pronoun's, such as for staff:

```js
// server/main.js
function giveStaffAccess(player) {
  player.dormitories = ["witch"];
}
```

`"witch"` keeps the girls' staircases from turning into a slide under them, on every player's game. The game never closes the boys' staircases, so `"wizard"` changes nothing. Their [gender](/guides/players/appearance/#house-and-gender) is unchanged, and `[]` takes the access away.

## The Headmaster's office

`World.setHeadmasterOffice(office)` raises or lowers the gargoyle staircase to the Headmaster's office for every player, and `World.headmasterOffice` reads it back. [Time and weather](/guides/world/time-and-weather/#the-headmasters-office) covers it.

## The dueling table

`World.setDuelingTable(table)` raises the dueling table in the Defence Against the Dark Arts classroom for every player, and `World.duelingTable` reads it back:

| `table` | Classroom |
| --- | --- |
| `"long"` | The full dueling table of the first Defence Against the Dark Arts class, with the desks pushed aside |
| `"short"` | Its short table, raised the same way |
| `"game"` (the default) | The table put away and the desks back |

```js
// server/main.js
function openDuelingClub() {
  World.setDuelingTable("long");
}

function closeDuelingClub() {
  World.setDuelingTable("game");
}
```

A player whose game has the classroom loaded sees the change play out as the class's cutscene does: the desks slide aside to the walls and the table rises out of the floor, in about 4 seconds, and `"game"` plays it backwards. A player whose classroom loads later finds it in place. Every player's game applies the setting again whenever its world loads or the classroom streams in. Any other value returns `false`.

## Where to go next

- [Doors](/guides/world/doors/#common-rooms) for opening other houses' common rooms to a player.
- [Appearance](/guides/players/appearance/#house-and-gender) for setting a player's house and pronoun.
- [Time and weather](/guides/world/time-and-weather/) for the Headmaster's office, the meals and the Great Hall's banners.
- [Duels and wand links](/guides/pvp/duels-and-wand-links/) for duels to hold on the table.
