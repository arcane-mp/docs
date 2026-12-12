---
title: Emote wheel
description: Fill the eight slots of an emote wheel drawn on the game's own radial wheel, open it on a key the player can rebind, play an animation for the slot they pick, and pass the pick on to your scripts and the server.
sidebar:
  order: 635
---

The emote wheel is an eight-slot wheel drawn on the game's own radial wheel, the one its item button opens, with the game's look and sounds and selection by stick or cursor. Client scripts fill its slots with the `EmoteWheel` global, open and close it, and hear which slot the player picked. A slot can play an animation on the player that other players see too, or only tell your script it was picked.

## Filling the slots

`EmoteWheel.define(slot, definition)` fills a slot. Slot 0 is at the top, and the others follow clockwise to 7.

```js
// client/main.js
const WAVE = "/Game/Pawn/Student/Abilities/PartialBody/Waving/ABL_Waving.ABL_Waving_C";
const CROUCH = "/Game/Animation/Human/Hu_Crouch_RF_Idle_anm.Hu_Crouch_RF_Idle_anm";

EmoteWheel.define(0, {
  name: "Wave",
  description: "Wave at whoever is watching.",
  animation: { ability: WAVE, channel: "PartialBody" },
});

EmoteWheel.define(4, {
  name: "Crouch",
  animation: { clip: CROUCH },
});

// No animation: picking it only tells your script.
EmoteWheel.define(2, { name: "Call for help" });
```

| Field | |
| --- | --- |
| `name` | Shown under the wheel while the slot is highlighted, up to 64 characters |
| `description` | Shown below the name, up to 256 characters |
| `icon` | A row of the game's icon table, `UI_DT_Icons`, by the name the game's own interface looks it up by |
| `animation` | What picking the slot plays on the player. Without one, picking only raises [`emoteWheelSlotSelected`](#reacting-to-a-pick) |

An animation is either a clip or an ability, never both:

| Field | |
| --- | --- |
| `clip` | An animation clip's object path, played as `LocalPlayer.playClip` plays it |
| `loop` | Clip only: whether it loops. `true` by default |
| `hold` | Clip only, when `loop` is `false`: whether the last frame holds. `true` by default |
| `rate` | Clip only: its rate, 1 by default |
| `ability` | An ability's class path, ending `_C`, played as `LocalPlayer.playAbility` plays it |
| `channel` | Ability only: `"FullBody"`, the default, or `"PartialBody"` |

The animation reaches other players as `playClip` and `playAbility` do, so everyone around sees the emote without a server call. [Seating the player](/guides/players/walking-players/#seating-the-player) shows `playClip` on its own.

`define` returns `{ ok, reason }`. When the definition is refused, `ok` is `false` and `reason` is one of `invalid-slot`, `invalid-name`, `invalid-description`, `unknown-icon`, `invalid-animation` or `resource-required`:

```js
// client/main.js
const result = EmoteWheel.define(1, { name: "Bow", icon: bowIcon });
if (!result.ok) console.warn(`emote slot 1 refused: ${result.reason}`);
```

A definition takes effect the next time the wheel opens.

### One wheel for every resource

There is one wheel on the client, shared by every resource. `define` fills or replaces a slot whoever defined it before, so resources that share the wheel should keep to slots of their own. `EmoteWheel.list()` returns every resource's defined slots, each with its `slot`, `name`, `description`, `icon` or `null`, `animation` as `"clip"`, `"ability"` or `null`, and `resource`, the resource that defined it.

`EmoteWheel.undefine(slot)` empties a slot your resource defined, and returns `false` for any other. The slots a resource defined go when it stops.

## Opening and closing

The wheel shows only while your script holds it open. Open it when a key goes down and close it when the key comes up, as the game does with its own wheel. A [keybind](/guides/user-interface/keys-and-menus/#keybinds-players-can-change) lets the player choose that key on the game's Controls page:

```js
// client/main.js
Keybinds.define("emotes", { label: "Emote wheel", category: "Social", key: "f6" });

Events.on("keybindPressed", (id) => {
  if (id === "emotes") EmoteWheel.open();
});

Events.on("keybindReleased", (id) => {
  if (id === "emotes") EmoteWheel.close();
});
```

`EmoteWheel.open()` shows the wheel, leaving out the empty slots. It returns `false` when the wheel is open already, when the player has no character in play, or while the game's own item wheel is up. In the air, the wheel shows dimmed and picks nothing, as the game's does. It closes by itself, picking nothing, if the game opens its own wheel or the player's character goes.

`EmoteWheel.close()` hides the wheel and picks the slot under the stick or cursor: it plays that slot's animation, raises `emoteWheelSlotSelected`, and returns the slot picked, or `null`. `EmoteWheel.close({ select: false })` hides it without picking anything, for when something else needs the screen. `EmoteWheel.isOpen()` says whether the wheel is shown.

To put the wheel on the key of the game's own tool wheel, keep the tool wheel shut with `Game.setToolWheelEnabled(false)`, as [The game's own menus](/guides/user-interface/keys-and-menus/#the-games-own-menus) describes.

## Reacting to a pick

`emoteWheelSlotSelected(selection)` fires when the local player picks a defined slot, once its animation, if it has one, has started. `selection` holds the `slot`, its `name`, and `played`, whether the animation started.

A slot without an animation is an action of your own. To show it to other players, send it to the server:

```js
// client/main.js
Events.on("emoteWheelSlotSelected", (selection) => {
  if (selection.slot === 2) Events.emitServer("emotes:help");
});
```

```js
// server/main.js
const lastCall = new Map();

Events.onClient("emotes:help", (player) => {
  const now = Date.now();
  if (now - (lastCall.get(player.id) ?? 0) < 30000) return;
  lastCall.set(player.id, now);
  Events.emitAllClients("emote", { playerId: player.id, text: "*calls for help*" });
});
```

The server receives the pick as a request from the client, which any client can send as often as it likes, so check and limit it before acting on it. [Authority](/guides/core-concepts/authority/) covers handling what a client sends. Here each client shows the line over the player's name, as [On the client](/guides/user-interface/hud-and-nametags/#on-the-client) does with its `emote` event.

## Emotes chosen by the server

The wheel lives on the client, so when the server decides which emotes a player has, for example ones they unlocked, it sends their slots and the client defines them:

```js
// server/main.js
function sendEmotes(player, emotes) {
  player.emit("emotes:set", JSON.stringify(emotes));
}

sendEmotes(player, [
  { name: "Wave", animation: { ability: "/Game/Pawn/Student/Abilities/PartialBody/Waving/ABL_Waving.ABL_Waving_C", channel: "PartialBody" } },
  { name: "Call for help" },
]);
```

```js
// client/main.js
Events.on("emotes:set", (emotes) => {
  // Empty this resource's slots first; undefine leaves other resources' slots alone.
  for (let slot = 0; slot < 8; slot++) EmoteWheel.undefine(slot);
  emotes.forEach((emote, slot) => EmoteWheel.define(slot, emote));
});
```

## Where to go next

- [Keys and menus](/guides/user-interface/keys-and-menus/) for keybinds and for keeping the game's own wheels shut.
- [HUD, prompts and nametags](/guides/user-interface/hud-and-nametags/) for lines over players' names.
- [Walking and seating players](/guides/players/walking-players/) for poses and clips played from a script.
