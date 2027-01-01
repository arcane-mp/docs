---
title: Voice chat
description: Who hears whom in proximity voice chat, how far voices carry, whispering and shouting, muting players, the voice settings each player controls, and hearing spoken incantations on the microphone.
sidebar:
  order: 720
---

Players talk to the people near them, holding push-to-talk, which is V by default. The server's `Voice` global decides how far voices carry and who may talk or listen, and each client's `Voice` controls that player's own microphone and volume. Ranges are world centimetres.

## Who hears whom

A player hears someone talking when:

- the talker is within their voice's range, measured between the two characters;
- the two can see each other's [virtual worlds](/guides/core-concepts/virtual-worlds/), so separate worlds are separate conversations;
- the talker is not muted, the listener is not deafened, neither has turned voice chat off, and the listener has not muted the talker.

A voice is at full volume close by and fades to silence at the edge of its range. A talker also has to be near enough for the listener's game to have them loaded, so a range beyond that distance adds nothing. There is no limit on how many people a player hears at once.

## How far voices carry

Each player talks on a tier: whisper, normal or shout. ArcaneMP starts them at 8 m, 25 m and 60 m:

| Tier | Number | Range |
| --- | --- | --- |
| Whisper | 0 | 800 |
| Normal | 1 | 2500 |
| Shout | 2 | 6000 |

| Call | Does |
| --- | --- |
| `Voice.setRange(range)` | Sets the normal range, which every player without a range of their own uses |
| `Voice.setTierRange(tier, range)` | Sets one tier's range; 0 makes it carry the normal range |
| `Voice.setPlayerRange(player, range)` | Gives one player a range of their own, whatever their tier; 0 takes it away |
| `Voice.setPlayerTier(player, tier)` | Moves a player to a tier |

`getRange()`, `getTierRange(tier)`, `getPlayerRange(player)` and `getPlayerTier(player)` read them back.

`Voice.setRange` with 0 or less does not restore ArcaneMP's 25 m: it sets 25 cm, which silences everyone. Pass `2500` to go back.

```js
// server/main.js
// Whoever holds the stage is heard across the hall.
function giveStage(player) {
  Voice.setPlayerRange(player, 6000);
}

function takeStage(player) {
  Voice.setPlayerRange(player, 0);
}
```

### Whispering and shouting

ArcaneMP gives players no key for changing tier, so a resource that wants them to whisper or shout binds one on the client. `Voice.setTier(tier)` asks the server to move the player, and the server raises `playerVoiceTierChange` with the player and their new tier:

```js
// client/main.js
const TIER_NAMES = ["Whispering", "Talking", "Shouting"];

Key.bind("f3", () => {
  const tier = (Voice.getTier() + 1) % 3;
  Voice.setTier(tier);
  Game.notify(`${TIER_NAMES[tier]}.`);
});
```

`Voice.setPlayerTier` from the server does not raise the event.

## Muting players

| Call | Does |
| --- | --- |
| `Voice.setPlayerMuted(player, muted)` | Nobody hears the player |
| `Voice.setPlayerDeaf(player, deaf)` | The player hears nobody |
| `Voice.setLocalMute(listener, target, muted)` | One player stops hearing another |

`isPlayerMuted`, `isPlayerDeaf` and `isLocallyMuted` read them back. Changes take effect within a quarter of a second. The muted player is not told, and their voice events keep firing, so tell them yourself.

```js
// server/main.js
// The dead tell no tales.
Events.on("playerDied", (player) => Voice.setPlayerMuted(player, true));
Events.on("playerDownedEnded", (player) => Voice.setPlayerMuted(player, false));
```

All of these belong to the player's connection: they last until the player disconnects, and are gone when they come back. They also outlast the resource that set them, so undo them when your resource stops if it should not leave players muted.

## Who is talking

`playerVoiceStart` and `playerVoiceStop` fire on the server with the player as they start and stop talking, and `Voice.isPlayerTalking(player)` reads it. Silence is not sent, so a pause of more than about 0.3 seconds stops and starts again, and no `playerVoiceStop` fires when a player disconnects mid-sentence.

Clients cannot see who else is talking, so the server tells them. This marks talkers on their nametags:

```js
// server/main.js
Events.on("playerVoiceStart", (player) => Events.emitAllClients("voice:talking", { playerId: player.id, talking: true }));
Events.on("playerVoiceStop", (player) => Events.emitAllClients("voice:talking", { playerId: player.id, talking: false }));
```

```js
// client/main.js
Events.on("voice:talking", (update) => {
  if (update.talking) Nametags.setLabel(update.playerId, "(speaking)", 0);
  else Nametags.clearLabel(update.playerId);
});
```

`Voice.isPlayerVoiceEnabled(player)` tells you whether a player left voice chat on in their settings. It is their preference, not a permission: mute or deafen to enforce anything.

## On the client

Players find their voice chat and microphone settings in the game's Settings, under the ArcaneMP category. A client's `Voice` controls the player's own voice chat from a script:

| Call | Does |
| --- | --- |
| `Voice.setEnabled(enabled)` | Turns voice chat on or off for this player |
| `Voice.setVolume(volume)` | Sets how loud others are, where 1 is normal and 4 the most |
| `Voice.setPlayerVolume(player, volume)` | Sets how loud [one other player](#one-players-volume) is, from 0 for silent to 4, where 1 is normal |
| `Voice.setHearingRange(range)` | Narrows how far this player hears; it cannot widen the server's ranges |
| `Voice.setPushToTalkKey(key)` | Changes push-to-talk, using the [key names](/guides/user-interface/keys-and-menus/#binding-keys) `Key.bind` takes |
| `Voice.setPushToTalkReleaseDelay(ms)` | Keeps sending for up to 2000 ms after the key is released, 100 by default |
| `Voice.setTransmitMode(mode)` | `"pushToTalk"`, or `"voiceActivity"` to send whenever the microphone is loud enough |
| `Voice.setActivationThreshold(level)` | How loud, from 0 to 1, voice activation needs; `Voice.getInputLevel()` reads the microphone for a level meter |
| `Voice.setNoiseSuppression(enabled)` | Filters steady background noise |
| `Voice.setAutomaticGain(enabled)` | Brings the microphone to a [common level](#microphone-level); on by default |
| `Voice.setInputDevice(name)` | Picks a microphone from `Voice.getInputDevices()`, or the default for an empty name |

Each has a getter: `Voice.isEnabled()`, `getVolume()`, `getHearingRange()`, which reads 0 while the server's ranges apply unreduced, `getPushToTalkKey()`, `getPushToTalkReleaseDelay()`, `getTransmitMode()`, `getActivationThreshold()`, `isNoiseSuppressionEnabled()`, `isAutomaticGainEnabled()`, `getPlayerVolume(player)` and `getInputDevice()`. `Voice.getRange()` reads the server's normal range and `Voice.getTier()` the player's tier, and `Voice.hasMicrophone()` tells you whether the player has a microphone working. `voiceStart` and `voiceStop` fire on the client as the player starts and stops talking, and `Voice.isTalking()` reads it.

Push-to-talk sends nothing while the chat is open, a [web view](/guides/user-interface/web-views/#focus-and-input) has focus, the controls are locked or the game is in the background. Voice activation keeps sending through all of them.

Nothing here is saved: the settings last until the game closes, and follow the player to other servers they join meanwhile. A volume set for one player is the exception: it ends when either of them disconnects. A resource with a voice settings panel saves the player's choices itself and applies them again when they join.

Voice chat plays outside the game's sound engine, so the game's volume settings and the `Audio` calls do not change it.

### Microphone level

Automatic gain brings each player's microphone to about the same level before it is sent, so quiet players can be heard and loud ones do not drown them out. It follows how loud someone speaks over a few seconds, so a shout is still louder than a whisper. A very quiet microphone takes several seconds of speech to reach its level each time the game starts or the microphone changes.

Voice activation and `Voice.getInputLevel()` still go by the microphone as it is, before the change. With noise suppression off, turning up a quiet microphone also turns up its background noise.

### One player's volume

`Voice.setPlayerVolume(player, volume)` changes how loud the local player hears one other player, on top of `Voice.setVolume` and the distance. Nobody else hears a difference. `player` is a player or their network id, and the id also works for someone too far away to be loaded.

```js
// client/main.js
// The server sends the other player's id, which it reads as player.id.
Events.on("voice:quieter", (data) => {
  Voice.setPlayerVolume(data.playerId, Voice.getPlayerVolume(data.playerId) / 2);
});
```

In a large crowd, the server can send farther players as one mix. Someone heard only in that mix keeps their normal volume, even when you set theirs to 0. To silence a player everywhere, mute them on the server.

## Spoken incantations

The client's `Speech` global hears players say spell incantations into the voice chat microphone. It casts nothing: your resource listens for the incantations it wants and decides what each one does. Recognition runs on the player's machine and sends nothing anywhere.

The incantations come from a fixed list built into the client. `Speech.incantations()` returns their ids, each the spell's name as [`Spells.loadout()`](/guides/players/progression/) names it. Some are said differently from their id: `Expulso` is said "Bombarda", `Imperius` "Imperio" and `Wingardium` "Wingardium Leviosa".

`Speech.listen(ids)` listens for the ids you give, replacing your resource's list, and throws a `TypeError` for an id `incantations()` does not list. `Speech.stop()`, or `Speech.listen([])`, stops. Your resource's list ends when it stops.

When the player says one, the client raises `incantation` with `{ id }` for each resource whose list holds that id, at most a few times a second. It carries only the id: no audio, no text and no score.

```js
// client/main.js
const WANTED = ["Expulso", "Wingardium"];
Speech.listen(WANTED.filter((id) => Speech.incantations().includes(id)));

Events.on("incantation", (spoken) => Events.emitServer("spell:spoken", spoken));
```

An incantation forwarded to the server is the client's claim, like anything a client sends, so check it there before it does anything:

```js
// server/main.js
const SPOKEN = new Set(["Expulso", "Wingardium"]);

Events.onClient("spell:spoken", (player, spoken) => {
  if (!spoken || typeof spoken.id !== "string" || !SPOKEN.has(spoken.id)) return;
  player.sendChat(`You said ${spoken.id}.`);
});
```

A player on push-to-talk is heard only while they transmit, and one on voice activation whenever a resource listens. `Speech.isAvailable()` tells you whether the client can hear incantations now: the speech model is installed and loaded, and the voice chat microphone is open. It is `false` with voice chat off or no microphone, so keep another way to cast for those players.

## Where to go next

- [Virtual worlds](/guides/core-concepts/virtual-worlds/) for separating groups of players, their voices included.
- [Audio](/guides/camera-and-sound/audio/) for the game's own sounds.
