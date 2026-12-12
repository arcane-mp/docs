---
title: Fighting NPCs
description: How several players fight one NPC together, what the server decides and what clients report, choosing which player runs an NPC, damage, spell-hit and death events on both sides, putting NPCs on a player's side or a team, damage multipliers, and bosses.
sidebar:
  order: 430
---

Any number of players can fight the same [NPC](/guides/npcs-and-creatures/npcs/). Each sees it attack them and can hurt it, the NPC keeps one health bar, and its death credits the players who fought it.

## How a fight works

One player's game, the NPC's owner, runs the NPC's AI and the game's own combat code. Every other player sees a copy that follows the owner's.

- **The NPC attacking another player:** its swing, spell or thrown weapon is passed through the server to the player it targets. That player's own game works out the hit from its copy of the NPC, so damage depends on the victim's level, gear and multipliers. No damage number travels between players.
- **Another player hurting the NPC:** their game measures the damage it did to its copy and reports it to the server, which passes it to the owner to apply. Shield breaks, killing blows, status effects and hit reactions travel the same way, and everyone sees the NPC's real health on its health bar.
- **The owner changing mid-fight:** the new owner takes over where the old one left off. The NPC keeps its health, its fight, a raised shield and running effects.

The server checks that relayed attacks come from the NPC's owner and caps how many arrive. It drops NPC hits on players who are invulnerable.

## Choosing the owner

The server picks an NPC's owner itself, as [Who runs the AI](/guides/npcs-and-creatures/npcs/#who-runs-the-ai) describes. `NPC.setOwner(playerId)` has one player's client run an NPC's AI instead, usually the player it fights, so its attacks land natively on their screen. The NPC stays with them while they stay in its virtual world within 400 m, and is then released; `null` releases it at once, and 0 gives it back as well. It returns `false` when the NPC is dead, or the player is not in its world within 300 m. `npc.ownerId` reads the owner.

The reference declares `setOwner` on the `NPC` class itself, as a static call that takes only the player, although what it describes is the owner of one NPC. Check that declaration in the reference for your version before you write the call.

## Damage and death

`npcDamaged` fires with the NPC's id, the id of the player credited with the hit, the amount and, when another NPC dealt it, that NPC's id. It fires for every hit any player lands, the owner's player included, and for hits between NPCs. A player is credited with their own hits, and the [leader](#leaders-and-teams) of an NPC with that NPC's; a hit by an NPC without a leader credits nobody, as `null`. `npcDied` fires with the NPC's id, its enemy id, the id of the player who killed it, or `null`, and the ids of every player who damaged it:

```js
// server/main.js
function onlinePlayer(id) {
  return PlayerManager.getAll().find((player) => player.id === id);
}

Events.on("npcDied", (npcId, enemyId, killerId, damagerIds) => {
  const killer = killerId === null ? undefined : onlinePlayer(killerId);
  if (killer) killer.sendChat(`You defeated ${enemyId}.`);
  for (const id of damagerIds) {
    if (id !== killerId) onlinePlayer(id)?.sendChat(`You helped defeat ${enemyId}.`);
  }
});
```

- The killer is the last player to damage the NPC within 15 seconds of its death.
- `npcDied` arrives half a second after the death; the NPC's handle still works in the handler, with `alive` false. `npc.kill()` raises it with no killer, and `npc.destroy()` raises nothing.
- The ids are network ids. A player may have left by the time you read one, so look them up among the online players.

These are reports from players' games. `npcDamaged` amounts are what the attacker's game measured, capped at 10,000 a hit and 20,000 a second per player, and can be more than the NPC actually lost. Health and death come from the owner's game. A changed game can claim damage it did not do, so be careful what you hang on them.

### Spell hits

`npcSpellHit` fires with the caster's id, the NPC's id, the spell and its damage whenever a player's spell strikes a server NPC, whether or not the hit cost it health; `npcDamaged` reports what it did. The spell is named as `pvpHit` names it: a [defined spell](/guides/players/custom-spells/) by its id, any other by its record's path. The damage is what the caster's game priced the hit at, 0 for a spell that deals none.

That makes it the event for a spell whose effect is a script's, such as one whose hit [does nothing by itself](/guides/players/custom-spells/#parts):

```js
// server/main.js
// The Hex spell roots the NPC it strikes for three seconds.
Events.on("npcSpellHit", (casterId, npcId, spell) => {
  if (spell !== "Hex") return;
  const npc = NPCManager.getAll().find((candidate) => candidate.id === npcId);
  if (!npc?.alive) return;
  npc.movementFrozen = true;
  setTimeout(() => {
    npc.movementFrozen = false;
  }, 3000);
});
```

Like the other events here, it is the caster's game's report, so check it before acting on it.

### On the client

A client script can watch fights as its own player's game sees them. After `CombatEvents.arm()`, `damageReceived` fires when an NPC or the local player takes damage, and `spellHit` when a spell hits an actor; a spell hit on the local player fires even without arming. Their `targetNpcId` and `victimNpcId` name a replicated NPC, and are 0 for anything else. `CombatEvents.isInstalled()` says whether the hook is in. [Events](/guides/core-concepts/events/#armed-combat-events) lists their arguments. They stay on that player's client, for a display of your own; the server hears of the fight through the events above.

## NPCs hurting players

`playerDamaged` fires with the player, the health a hit cost them, the NPC's id and its enemy id when a server NPC hits a player. The amount has every modifier of the player's own game in, since an enemy's damage scales to its victim. One NPC's hits within a frame arrive summed, and a hit that cost nothing, such as a blocked one, raises nothing. Hits between players raise [`pvpHit`](/guides/pvp/hits-and-defeat/) instead.

`playerDied` carries the NPC that killed the player, as `killerNpcId`: the server NPC whose hit was the last to cost them health, within the 10 seconds before they died. It is `null` for any other death, a fall after an NPC's hit included. Deaths in PvP raise `pvpDefeat` as well.

```js
// server/main.js
Events.on("playerDied", (player, killerNpcId) => {
  if (killerNpcId === null) return;
  const killer = NPCManager.getAll().find((npc) => npc.id === killerNpcId);
  player.sendChat(`You were defeated by ${killer ? killer.enemyId : "an enemy"}.`);
});
```

Both come from the player's own game, so check them before acting on them.

## Leaders and teams

An NPC fights for the side you put it on.

- `npc.setLeader(player)` puts it on a player's side. It never targets that player, and to every other player it is what its leader is under the [PvP rules](/guides/pvp/rules-and-relations/): an enemy only to a player its leader may fight. Its damage counts as its leader's, kills and rewards included. It despawns when its leader leaves, and `null` takes the leader away. `npc.leaderId` reads the leader, or 0.
- `npc.setTeam(team)` sets the game team it fights for, such as `"Goblin"` or `"Spider"`, so the game's own attitudes decide whom it attacks. `"Player"` makes it friendly to every player, and `null` gives it back its class's own team. A leader's side takes over while it has one. `npc.team` reads it, `""` for its class's own.
- `npc.setDisposition("friendly")` is shorthand for `setTeam("Player")`: the NPC fights wild enemies, never targets a player, and no player can hurt it. `"hostile"` clears its leader and its team. `npc.disposition` reads `"friendly"` while it fights for a leader or is on the players' team.

`setLeader` and `setTeam` return `false` for an NPC that has despawned.

`npc.relationTo(other)` says how the NPC and a player or another NPC stand, as `{ stance, reason, pvpReason }`. `stance` is `"ally"` when they never hurt each other, `"hostile"` when the PvP rules let them fight, and `"native"` when the game's own attitudes decide. `reason` is `"native"`, `"pvp"` or `"friendlyNpc"`, and `pvpReason` is the [relation's reason](/guides/pvp/rules-and-relations/#how-a-relation-is-decided) when both sides answer to players. It returns `null` when either has despawned.

```js
// server/main.js
// A goblin bodyguard who follows a player and fights whoever they may fight.
function hireBodyguard(player) {
  const { x, y, z } = player.position;
  const guard = NPC.create("Goblin_Grunt", { x: x + 200, y, z, preferredOwnerId: player.id });
  if (!guard) return undefined;
  guard.setLeader(player);
  guard.follow(player);
  return guard;
}
```

## Damage multipliers

Both sides of a fight between a player and a server NPC have multipliers, set on the server:

| Call | Scales |
| --- | --- |
| `npc.setDamageGivenMultiplier(n)` | The damage the NPC deals to players |
| `npc.setDamageTakenMultiplier(n)` | The damage players deal to the NPC |
| `player.setDamageGivenMultiplier(n)` | The damage the player deals, to NPCs and in [PvP](/guides/pvp/hits-and-defeat/#damage) |
| `player.setDamageTakenMultiplier(n)` | The damage the player takes from NPCs and in PvP |

The final damage is the attacker's given multiplier times the victim's taken multiplier, on top of the game's own gear, potions and difficulty. `null` restores 1, and a negative value throws. `damageGivenMultiplier` and `damageTakenMultiplier` read them back.

An NPC's multipliers carry over hand-offs and travel. A player's last until they reconnect. They do not touch fights between NPCs or falls.

```js
// server/main.js
// An escort nobody can hurt, whose quest fails if it dies some other way.
const escort = NPC.create("Goblin_Grunt", { x, y, z, disposition: "friendly" });
escort?.setDamageTakenMultiplier(0);
escort?.setMaxHealth(4000);
```

## Health

Server NPCs never get their health back by themselves, and the owner finishes off any NPC at or below 12% of its max health. Players do get theirs back; [Health recovery](/guides/pvp/hits-and-defeat/#health-recovery) covers turning that off for a hardcore mode.

## Bosses

Bosses keep the game's health phases. A troll such as `Troll_Crate` stops taking damage at two thirds and one third of its health for a moment, as in single player, before the fight goes on. `npc.kill()` always lands, phases or not.

## Where to go next

- [Rewards and loot](/guides/pve/rewards-and-loot/) for what an NPC's death pays.
- [Combat arenas](/guides/pve/arenas/) for waves of server NPCs that players fight together.
- [NPCs](/guides/npcs-and-creatures/npcs/) for spawning NPCs and switching their behaviour off.
- [Rules and relations](/guides/pvp/rules-and-relations/) for who may fight whom, which an NPC with a leader follows.
