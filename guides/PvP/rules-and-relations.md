---
title: Rules and relations
description: Decide which players may fight each other with server-wide rules, pairs, PvP flags and teams, read the relation between any two players on the server or a client, hide players from some players only, and put players in the game's stealth stance.
sidebar:
  order: 470
---

The server decides which players may hurt each other. It combines four things: the rules for the whole server, pairs of players you set, each player's PvP flag and each player's team. The answer for two players is their relation, and every player's game applies it: spells pass through players who are not hostile, and only hostile players can be locked on to.

Out of the box nobody can hurt anybody. PvP starts when a script sets rules or pairs.

## The rules

`Pvp.configure(patch)` changes the rules you name and returns all of them, as a `PvpRules` object; `Pvp.getRules()` reads them:

| Rule | Default | Meaning |
| --- | --- | --- |
| `enabled` | `true` | The master switch. Off, nobody is hostile, pairs included. |
| `who` | `"none"` | Who is hostile without a pair: `"none"`, `"flagged"` (both flagged), `"teams"` (both on a team) or `"everyone"` |
| `friendlyFire` | `false` | Whether players on the same team may hurt each other |
| `aim` | `"lock"` | `"lock"` lets players lock on to hostile players; `"skillshot"` does not, though spells still hit |
| `defeat` | `"death"` | What losing does: the game's own `"death"`, or a `"kneel"` that the player gets up from |
| `curses` | `"on"` | `"off"` stops the Killing, Cruciatus and Imperius curses doing anything to players; `"crosshair"` also lets them reach players fought in skill-shot, as [Curses](#curses) explains |
| `kneelHp` | 1 | The health at which a kneel defeat starts, and the health a kneeling player is held at |
| `kneelSeconds` | 4 | How long a [kneel](/guides/pvp/hits-and-defeat/#how-long-a-kneel-lasts) lasts; `0` keeps the player kneeling until `player.endKneel()` |
| `flagCombatLockSeconds` | 15 | How long after a hit, given or taken, a player who drops their flag stays flagged, and stays in a fight for [spell cooldowns](/guides/pvp/hits-and-defeat/#spell-cooldowns) |
| `spawnProtectionSeconds` | 5 | How long a player killed in PvP cannot be hurt once they are back up; their own hit ends it |
| `damageScale` | 1 | Multiplies every spell's [damage](/guides/pvp/hits-and-defeat/#damage) |
| `moddedSpellCap` | 100 | The most a hit by a [modded spell](/guides/players/custom-spells/#modded-spells) can cost, before `damageScale` |
| `cooldowns` | `"full"` | `"full"` gives spells their whole [cooldown](/guides/pvp/hits-and-defeat/#spell-cooldowns) in a PvP fight; `"fast"` keeps the game's out-of-combat recharge |

```js
// server/main.js
Pvp.configure({ who: "everyone", aim: "skillshot", curses: "off" });
```

An unknown rule or a value of the wrong kind throws, and nothing changes then. A number out of range is clamped into it. `pvpRulesChanged` fires with the rules whenever they change.

### Curses

The game casts Avada Kedavra, Crucio and Imperio only at a target the caster has locked on to. A player fought with `"skillshot"` aim cannot be locked on to, so with `curses: "on"` the curses reach only players fought with `"lock"`.

`curses: "crosshair"` works like `"on"`, and also lets a curse take a hostile player the caster fights in skill-shot, while the caster's crosshair is on them and the caster holds no lock. Lock-on still never picks that player.

```js
// server/main.js
Pvp.configure({ who: "everyone", aim: "skillshot", curses: "crosshair" });
```

## How a relation is decided

For two players, in this order:

1. With `enabled` off, they are not hostile.
2. A pair that says whether they are hostile decides it.
3. Otherwise `who` decides: nobody, both flagged, both on a team, or everyone.
4. Two players on the same team are not hostile unless `friendlyFire` is on.

A pair's `aim` and `defeat`, when it sets them, replace the rules' for those two players.

`Pvp.relation(a, b)` returns the relation between two players, as `{ hostile, aim, defeat, reason }`. `reason` says what decided it, such as `"pair"`, `"sameTeam"`, `"notFlagged"` or `"rule"`.

Virtual worlds already keep players apart: players in different worlds cannot see each other, so they cannot hit each other.

### On the client

Each player's game works out the same relation the server does, for every player it has streamed in. `Pvp.relation(playerId)` returns the local player's relation to another, as `{ hostile, aim, defeat, reason }`, or `null` while that player is not streamed in. `pvpRelationChanged(relation)` fires when the client works out its relation to a player for the first time and whenever it changes, but not when the player streams out. Its `relation` is a `PvpRelationChange`:

| Field | Meaning |
| --- | --- |
| `playerId` | The other player's id |
| `hostile` | Whether either may hurt the other |
| `aim` | How the local player aims at them: `"lock"` or `"skillshot"` |
| `defeat` | What a defeating hit does: `"death"` or `"kneel"` |
| `reason` | Which rule decided it: `"disabled"`, `"self"`, `"pair"`, `"rule"`, `"peaceful"`, `"notFlagged"`, `"noTeam"` or `"sameTeam"` |

```js
// client/main.js
// The players the local player may fight right now, for a HUD of your own.
const foes = new Set();

Events.on("pvpRelationChanged", (relation) => {
  if (relation.hostile) foes.add(relation.playerId);
  else foes.delete(relation.playerId);
});
```

## Pairs

`Pvp.setPair(a, b, options)` sets how two players relate, whatever the rules, with `hostile`, `aim` and `defeat`. Leave out a field to keep the rules' answer for it, and pass `null` to clear the pair:

```js
// server/main.js
function challenge(first, second) {
  if (!Pvp.setPair(first, second, { hostile: true, defeat: "kneel" })) {
    first.sendChat("No duel can start right now.");
  }
}
```

`setPair` returns `false` for a player who is not connected, a player paired with themselves, or a new pair when 32 already exist across the server. A pair lasts through deaths and ends when either player disconnects.

## Flags

With `who: "flagged"`, players who have turned PvP on can fight each other. `player.setPvpFlag(true)` flags a player and `player.getPvpFlag()` reads it. Dropping the flag within `flagCombatLockSeconds` of a hit is put off until that time is up: `setPvpFlag(false)` then returns how long is left as `pendingMs`, and `pvpFlagChanged` fires with the player and their flag when it changes.

```js
// server/main.js
Pvp.configure({ who: "flagged" });

Events.on("chatCommand", (player, message, command) => {
  if (command !== "pvp") return;
  const result = player.setPvpFlag(!player.getPvpFlag());
  if (result.pendingMs) player.sendChat(`You are still in combat. PvP turns off in ${Math.ceil(result.pendingMs / 1000)} s.`);
  else player.sendChat(result.flagged ? "PvP is on." : "PvP is off.");
});
```

## Teams

`player.setPvpTeam(name)` puts a player on a team, named by any string of up to 32 bytes, and `null` takes them off it. `player.getPvpTeam()` reads it. With `who: "teams"`, players on different teams are hostile and players without a team are hostile to nobody, which suits spectators.

```js
// server/main.js
function startTeamMatch(red, blue) {
  Pvp.configure({ who: "teams", friendlyFire: false });
  for (const player of red) player.setPvpTeam("red");
  for (const player of blue) player.setPvpTeam("blue");
}
```

## Who sees whom

`player.setVisible(false)` hides a player from everyone else, and `player.setVisibleFor(viewer, visible)` decides it for one viewer, over what `setVisible` says:

- `false` hides the player from that viewer;
- `true` shows them to that viewer while `setVisible(false)` hides them from everyone else;
- `null` goes back to `setVisible`.

Both hide the same things: the body, the wand, a held prop, the broom or creature the player rides, their nametag, their minimap blip and their collision, so two players pass through each other while either cannot see the other. The player's own view does not change. Both belong to the server, so the hidden player's client cannot undo them, and players who arrive later see the same. An override goes when either player leaves, and one player can have overrides for up to 1024 viewers; one more throws a `RangeError`.

`player.isVisibleFor(viewer)` says whether a viewer sees a player: the override for that viewer, or else `setVisible`. A player always sees themselves.

```js
// server/main.js
// An invisibility cloak: its wearer vanishes for everyone but their own team.
function putOnCloak(wearer) {
  wearer.setVisible(false);
  const team = wearer.getPvpTeam();
  if (team === null) return;
  for (const other of PlayerManager.getAll()) {
    if (other.id !== wearer.id && other.getPvpTeam() === team) wearer.setVisibleFor(other, true);
  }
}

function takeOffCloak(wearer) {
  wearer.setVisible(true);
  for (const other of PlayerManager.getAll()) {
    if (other.id !== wearer.id) wearer.setVisibleFor(other, null);
  }
}
```

## Stealth stance

`player.setStealth(true)` puts a player in the game's stealth stance, the crouch the Disillusionment charm brings, and `setStealth(false)` lets them stand. It is only the posture: there is no invisibility or shimmer, and nothing changes for NPCs. The player walks, runs and casts as under the charm, sprints in the game's crouched sprint, and every other player sees it.

The stance holds across respawns and map loads until you release it or the player disconnects, and nothing the player does ends it. While they swim or ride, the game's own poses play, and the stance comes back once they are on foot. A crawl space crouches them its own way while they are in it.

`player.isStealth()` says whether a player is in the stance, by `setStealth` or by the charm, as their game last reported it. It reads `false` while they ride or a crawl space crouches them. `playerStealthChanged` fires with the player and their new stance whenever that changes, whatever changed it, within a server tick of their game's report; nothing fires as they connect or disconnect. Both come from the player's own game.

```js
// server/main.js
Events.on("chatCommand", (player, message, command) => {
  if (command === "sneak") player.setStealth(!player.isStealth());
});

Events.on("playerStealthChanged", (player, stealth) => {
  player.sendChat(stealth ? "You crouch low." : "You stand up.");
});
```

## What lasts

The rules, the [policy](/guides/pvp/hits-and-defeat/#the-policy-hook) and spell damage belong to the server: they stay when your resource stops, and any resource can change them, so let one resource own them and set them back as it stops. Pairs end with either player's connection. Flags and teams belong to a player's connection, so a player who reconnects comes back unflagged and without a team.

## Where to go next

- [Hits and defeat](/guides/pvp/hits-and-defeat/) for how a hit lands, what it costs and what losing does.
- [Duels and wand links](/guides/pvp/duels-and-wand-links/) for one-on-one fights.
- [Virtual worlds](/guides/core-concepts/virtual-worlds/) for keeping groups of players apart altogether.
