---
title: Discord presence
description: Set what Discord shows on the player's profile while they play, its lines, images, timer, party and secrets, stage it and publish it in one update, clear it, and read who the player is signed in to Discord as.
sidebar:
  order: 640
---

Discord shows what a player is doing on their profile while they play, as a rich presence. Client scripts set it with the `Discord` global. It lives on each player's client, so the server decides what a player's presence should say and tells their client, as with anything else the client draws.

## Staging and publishing

Each `Discord` setter only stages a value. Nothing reaches Discord until `Discord.update()` publishes everything staged, as one update. Updates are rate-limited, so stage every field first and publish once:

```js
// client/main.js
const joinedAt = Math.floor(Date.now() / 1000);

Events.on("presence:set", (payload) => {
  Discord.setDetails(payload.details);
  Discord.setState(payload.state);
  Discord.setStartTimestamp(joinedAt);
  Discord.setLargeText("Hogwarts");
  if (!Discord.update()) console.log("Discord is not available");
});
```

```js
// server/main.js
function setPresence(player, details, state) {
  player.emit("presence:set", JSON.stringify({ details, state }));
}
```

`update` returns `false` when Discord is unavailable, and `Discord.isAvailable()` tells you beforehand whether Discord is connected and can show a presence.

`Discord.setPresence(options)` merges a whole batch of fields into what is staged and publishes it at once, returning `false` when Discord is unavailable. `Discord.reset()` empties the staged fields without publishing anything, and `Discord.clear()` takes down what scripts published and empties the staged fields too.

## The activity

| Setter | Stages |
| --- | --- |
| `setType(type)` | The activity's verb: `"playing"`, `"streaming"`, `"listening"` or `"watching"`, or Discord's number for one |
| `setName(name)` | The activity's name |
| `setDetails(details)` | The top line |
| `setState(state)` | The bottom line |
| `setStartTimestamp(seconds)` | A Unix time in seconds that Discord counts the elapsed time from; 0 clears it |
| `setEndTimestamp(seconds)` | A Unix time in seconds that Discord counts down to; 0 clears it |
| `setInstance(instance)` | Whether the activity is an instanced session |
| `setSupportedPlatforms(flags)` | The platforms it supports, as a bitmask: Desktop 1, Android 2, iOS 4 |

Timestamps are in seconds, so divide `Date.now()` by 1000.

## Images

The presence has a large image and a small one, each named by an asset key and each with a tooltip. `setLargeImage(assetKey)` and `setLargeText(text)` stage the large one, and `setSmallImage(assetKey)` and `setSmallText(text)` the small one. `Discord.setAssets({ largeImage, largeText, smallImage, smallText })` stages any of the four at once, merging them into what is staged.

## Party and secrets

A party groups the players in one activity:

| Setter | Stages |
| --- | --- |
| `setPartyId(id)` | The party's grouping identifier |
| `setPartySize(current, max)` | How many are in the party, and how many it holds |
| `setPartyPrivacy(privacy)` | Who may join: `"private"` or `"public"`, or Discord's number for one |
| `setParty({ id, size, privacy })` | Any of these at once, with `size` as `[current, max]` |

```js
// client/main.js
Events.on("party:changed", (party) => {
  Discord.setParty({ id: party.id, size: [party.members.length, 4], privacy: "private" });
  Discord.update();
});
```

`setMatchSecret(secret)`, `setJoinSecret(secret)` and `setSpectateSecret(secret)` stage opaque secrets, and `Discord.setSecrets({ match, join, spectate })` stages any of them at once. A join secret is what enables invitations.

## Who the player is on Discord

`Discord.getUserId()` returns the Discord user id the player is signed in with, and `Discord.getUsername()` their username. Both return an empty string until Discord has signed them in.

Like everything else a client says about itself, these are claims. The server sees what the client reports as `player.discordId` and `player.discordName`, and neither proves who a player is: [Recognising a player](/guides/core-concepts/authority/#recognising-a-player) explains what does.

## Where to go next

- [Events](/guides/core-concepts/events/) for sending the client what its presence should say.
- [Authority](/guides/core-concepts/authority/) for what a client's claims are worth.
