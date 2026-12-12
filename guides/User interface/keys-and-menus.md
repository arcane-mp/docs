---
title: Keys and menus
description: Bind keyboard and mouse keys, offer keybinds players change on the game's Controls page, take keys away from the game, lock the game's controls or single moves while players use your interface, keep the game's own menus and settings closed or open them for the player, and follow or take over the player's spell sets.
sidebar:
  order: 630
---

Client scripts can listen for keys of their own, offer keys the player rebinds, take keys and controls away from the game while players use an interface, keep the game's own menus from opening so the keys behind them can open yours, and follow what the player does with their spells.

## Binding keys

`Key.bind(key, handler)` runs `handler` when a key is pressed. Pass `"up"` or `"both"` before the handler to run it when the key is released, or on both:

```js
// client/main.js
Key.bind("f2", () => Events.emitServer("menu:open"));

Key.bind("lshift", "both", (key, state) => {
  Events.emitServer("sprint", { held: state === "down" });
});
```

The handler receives the key's name and `"down"` or `"up"`. A key name stands for a key's position, named as on a US keyboard, so `y` is the same physical key on every layout. Names ignore case:

| Keys | Names |
| --- | --- |
| Letters and digits | `a` to `z`, `0` to `9` |
| Function keys | `f1` to `f12` |
| Number pad | `numpad0` to `numpad9`, or `num0` to `num9` |
| Modifiers | `shift`, `lshift`, `rshift`, `ctrl` or `control`, `lctrl`, `rctrl`, `alt`, `lalt`, `ralt` |
| Arrows | `up`, `down`, `left`, `right` |
| Others | `space`, `enter` or `return`, `escape` or `esc`, `tab`, `backspace`, `capslock`, `insert`, `delete`, `home`, `end`, `pageup`, `pagedown` |
| Mouse buttons | `mouse1` to `mouse5` |
| Mouse wheel | `wheelup`, `wheeldown` |

Each notch of the mouse wheel fires `"down"`, then `"up"`. An unknown name throws. A key pressed while Alt is held does not fire, so Alt+Tab never reaches your handlers. Bindings fire only while the player is in the game and nothing else has their input: not while the game is in the background or loading, while the chat is open, while a [web view](/guides/user-interface/web-views/) has focus, or while the controls are [locked](#locking-the-controls). A binding does not take the key from the game, which still acts on it, so pick keys the game leaves free or [take the key from the game](#taking-keys-from-the-game).

A binding belongs to the resource that made it and goes when that resource stops. `Key.unbind(key, state, handler)` removes your bindings for a key, all of them when you leave out the state and handler.

`Key.isDown(key)` reads whether a key is held, behind the same checks, and is always `false` for the wheel, which is never held. `Key.getLabel(key)` returns what the player's own layout prints on that key, such as `Z` for `y` on a German keyboard, so a [prompt](/guides/user-interface/hud-and-nametags/#interaction-prompts) names the key the player sees.

## Keybinds players can change

A `Key.bind` key is the one your script names. A keybind is a key the player chooses: `Keybinds.define(id, options)` adds a row to the game's own Controls page, and the player rebinds it there like the game's own keys. Your rows sit in a group per category, under a header with the server's name.

```js
// client/main.js
Keybinds.define("trade", { label: "Offer a trade", category: "Trading", key: "f7" });
Keybinds.define("emotes", { label: "Emote wheel", category: "Social", key: "f6" });

Events.on("keybindPressed", (id) => {
  if (id === "trade") Events.emitServer("trade:open");
  if (id === "emotes") EmoteWheel.open();
});

Events.on("keybindReleased", (id) => {
  if (id === "emotes") EmoteWheel.close();
});
```

| Option | |
| --- | --- |
| `label` | The row's text, up to 64 bytes |
| `category` | The group the row sits in, up to 64 bytes |
| `key` | The default key, named as `Key.bind` names keys |

The id is your resource's own name for the keybind, up to 64 bytes. The default key is read as its place on a US keyboard, and the game moves it to the player's layout as it does its own keys. Once the player picks a key in Controls, theirs wins over the default. The player's keys are kept on their machine for this server, never in the game's own `Input.ini`.

Calling `define` again with the same id redefines the keybind. It throws a `TypeError` for a missing or wrong-typed field or an unknown key name, and a `RangeError` for a field over 64 bytes, a key the Controls page cannot offer (`escape`, `f9`, `f12`, `f13` to `f24` and the wheel), or a 257th keybind on the client.

`keybindPressed(id)` fires when the player presses the keybind's key, and `keybindReleased(id)` when they let go, only in the resource that defined it. They read keys as `Key.bind` does, so nothing fires while the chat, a web view or one of the game's own screens has the keyboard. A keybind leaves the game's own handling of its key alone, so a key the game also uses does both, unless you [take it from the game](#taking-keys-from-the-game).

`Keybinds.getKey(id)` returns the key that fires a keybind now, named as `Key.bind` names keys: the player's primary key, or else their alternative. Pass it to `Key.getLabel` for the text to show. It returns `null` when neither is bound to a key `Key.bind` can name, and throws a `TypeError` for an id your resource has not defined.

```js
// client/main.js
const key = Keybinds.getKey("trade");
Game.notify(key ? `Press ${Key.getLabel(key)} to offer a trade.` : "Pick a key for Offer a trade in Controls.");
```

`Keybinds.undefine(id)` removes a keybind and its row. The player's key for it stays kept for when you define it again. A resource's keybinds end when it stops.

## Taking keys from the game

`Game.setKeySwallowed(key, true)` takes a key the game uses away from it: the game never sees its presses, while `Key.bind` handlers and ArcaneMP's own interface still do. Use it to put an action of your own on a key without the game reacting too. The key is named as `Key.bind` names it, and the mouse wheel cannot be swallowed.

```js
// client/main.js
// H opens this resource's help panel, and only that.
Game.setKeySwallowed("h", true);
Key.bind("h", () => toggleHelp());
```

Each resource holds a key once, however often it calls, and the key stays swallowed while any resource holds it. Passing `false` gives back only your own hold. Holds go when the resource stops or reloads and when the player disconnects, so nothing has to be paired. `Game.swallowedKeys()` lists every key held now, each with the resources holding it in `holders`.

## Locking the controls

`Game.lockControls(true)` shows the cursor and stops the player's character from responding to input, and `Game.lockControls(false)` gives control back. Each resource keeps a count: pair every `true` with one `false`, and the controls stay locked while any resource holds one. Stopping a resource releases what it held. `Game.areControlsLocked()` tells you whether anything holds a lock.

A focused web view locks the controls and shows the cursor by itself while it has focus, so there is no need to lock them around `Web.focusView`.

To stop the character without showing the cursor, as in a cutscene, use `LocalPlayer.stopPlayerInput()`. Movement, casting and the other controls stop, while the camera still turns. `LocalPlayer.restorePlayerInput()` hands them back. Each resource holds input once, however often it calls `stopPlayerInput`, and input stays stopped while anything holds it, another resource or a server [walk](/guides/players/walking-players/#input-during-a-walk) included. `restorePlayerInput` gives back only your own hold, and returns `true` if input runs again. A hold carries over respawns, and goes when your resource stops or reloads and when the player disconnects.

### Jump, sprint and dodge

`LocalPlayer.setJumpEnabled(false)` makes the jump button do nothing, `LocalPlayer.setSprintEnabled(false)` the sprint button, and `LocalPlayer.setDodgeEnabled(false)` the dodge button: the dodge roll, the combat dodge and the Swift talent's blink. A sprint already running stops at once, while a jump already in the air lands normally and a dodge under way finishes. All three use the game's own locks, the ones it sets itself during its scripted walks and lockouts, so giving yours back never frees a move the game has locked itself.

Each resource holds each one once, however often it calls, and the button stays off while any resource holds it. Passing `true` gives back only your own hold. Holds carry over respawns and travel, and go when the resource stops or reloads and when the player disconnects.

`LocalPlayer.isJumpEnabled()`, `LocalPlayer.isSprintEnabled()` and `LocalPlayer.isDodgeEnabled()` return `false` while any resource holds them off. `LocalPlayer.jumpState()`, `LocalPlayer.sprintState()` and `LocalPlayer.dodgeState()` also list the resources holding them in `holders`, and say in `locked` whether the game's lock is on right now, whoever turned it on.

```js
// client/main.js
// No sprinting, jumping or dodging while the stamina bar is empty.
setInterval(() => {
  const tired = stamina() <= 0;
  LocalPlayer.setSprintEnabled(!tired);
  LocalPlayer.setJumpEnabled(!tired);
  LocalPlayer.setDodgeEnabled(!tired);
}, 100);
```

### Gravity

A client script that flies the player by moving them with `LocalPlayer.setPosition` and their collision off, as in [Landing a scripted flight](/guides/players/walking-players/#landing-a-scripted-flight), leaves them falling as far as the game can tell. A falling player who holds still for 5 seconds more than 10 m from the last ground they stood on counts as stuck in a fall and dies, and gravity's pull between your moves adds to the fall their landing counts.

`LocalPlayer.suspendGravity()` takes the local player's gravity away, so neither happens, and `LocalPlayer.restoreGravity()` gives it back. Like the holds above, each resource holds it once, gravity stays off while any resource holds it, and the hold carries over respawns and goes when the resource stops or reloads and when the player disconnects. `suspendGravity` always returns `true`, and takes effect once the player has a character if they have none yet. `restoreGravity` returns `true` when gravity is back, and `false` while another resource still holds it.

```js
// client/main.js
function startFlight() {
  LocalPlayer.suspendGravity();
  LocalPlayer.setCollision(false);
}

function endFlight() {
  LocalPlayer.resetFall();
  LocalPlayer.setCollision(true);
  LocalPlayer.restoreGravity();
}
```

## The game's own menus

Each of these switches keeps one of the game's menus from opening, so a resource can put its own interface on the keys behind it:

| Call | Keeps shut |
| --- | --- |
| `Game.setPauseMenuEnabled(false)` | The Field Guide, the game's pause menu, with every page hotkey and the escape key |
| `Game.setMenuPageEnabled(page, false)` | One page of the Field Guide; the rest keeps working |
| `Game.setActionScreenEnabled(false)` | The action screen, where players edit their spell sets |
| `Game.setToolWheelEnabled(false)` | The tool wheel, along with its quick-item slot on the HUD |

The pages are `"inventory"`, `"gear"`, `"talents"`, `"quests"`, `"map"`, `"mail"`, `"collections"`, `"challenges"` and `"settings"`. A page kept shut is greyed out, skipped when paging and ignored by its hotkey.

```js
// client/main.js
// This resource keeps inventories itself, so the game's inventory page stays out of reach.
Game.setMenuPageEnabled("inventory", false);
Game.setToolWheelEnabled(false);
```

Each resource holds a switch once, however often it calls it, and a menu stays shut while any resource holds it. Passing `true` gives back only your own hold. Holds go when the resource stops or reloads and when the player disconnects, so there is nothing to undo. A menu that is already open when you shut it stays open until the player closes it.

Each switch has a reader that returns `false` while any resource keeps that menu shut, and a state call that also names the resources holding it, for finding out which one does:

| Switch | Reader | State |
| --- | --- | --- |
| `setPauseMenuEnabled` | `Game.isPauseMenuEnabled()` | `Game.pauseMenuState()` |
| `setMenuPageEnabled` | `Game.isMenuPageEnabled(page)` | `Game.menuPageState(page)` |
| `setActionScreenEnabled` | `Game.isActionScreenEnabled()` | `Game.actionScreenState()` |
| `setToolWheelEnabled` | `Game.isToolWheelEnabled()` | `Game.toolWheelState()` |

A state call returns `enabled`, as the reader does, `holders`, and `locked`: whether the game's own lock that the switch works through is set right now, whoever set it. The game sets some of these itself. It raises the pause menu's lock during cut cameras, and hides a Field Guide page whose story unlock has not happened yet, so a page can read `locked` with nobody in `holders`.

### Opening a page for the player

A resource that keeps the Field Guide shut to draw its own pause menu can still send the player to one of the game's pages. `Game.openMenuPage(page)` opens the Field Guide on that page, as the page's own hotkey would, and works while `setPauseMenuEnabled(false)` is held, by your resource or another. That hold stays in place throughout: ESC and the page hotkeys stay shut, and there is nothing to pair once the player closes the page. ESC from the opened page goes straight back to the game. From it the player can move to every page no resource keeps shut with `setMenuPageEnabled`, and ESC from those returns to the Field Guide's index as usual.

`fieldGuideClosed` fires once each time the Field Guide closes, however it was opened: ESC, a page hotkey, the map or `openMenuPage`. It comes within a quarter second of the close, or once the player is back in the world when the close came with a travel.

```js
// client/main.js
// This resource draws its own pause menu, with a button that opens the game's settings.
Game.setPauseMenuEnabled(false);

let inGameSettings = false;

function openGameSettings() {
  const { requested, reason } = Game.openMenuPage("settings");
  if (!requested) {
    Game.notify(`The settings cannot open right now (${reason}).`);
    return;
  }
  hidePauseMenu();
  inGameSettings = true;
}

Events.on("fieldGuideClosed", () => {
  if (inGameSettings) showPauseMenu();
  inGameSettings = false;
});
```

`openMenuPage` returns `{ requested, reason }`. `requested` only means the game's own open ran: the game can still refuse it silently past these checks, for a dead player or a screen still loading. When it is `false`, `reason` names the refusal:

| Reason | |
| --- | --- |
| `bad-page` | Not a page name |
| `page-held` | A resource keeps that page shut |
| `already-open` | The Field Guide or another of the game's screens is up |
| `game-locked` | The game would refuse its own pause menu now: a cut camera, a dialogue, a cinematic, or a menu in mid-transition |
| `not-in-gameplay`, `no-pawn`, `no-state-tree`, `call-failed` | The other refusals |

It throws only when the page is not a string.

### The settings menus

`Game.setSettingsCategoryEnabled(category, false)` leaves one of the game's own categories out of its Settings page, both its icon and its page, so players cannot change what it holds. The categories are `display`, `graphics`, `audio`, `gameplay`, `controller` (Control Options), `keyboard` (PC Control Options), `accessibility` and `interface` (User Interface). An unknown name throws. The ArcaneMP and Server categories always stay.

```js
// client/main.js
Game.setSettingsCategoryEnabled("gameplay", false);
```

The change shows the next time Settings opens: Settings already on screen keeps its categories until the player leaves it. Holds work as they do for the menus above, per category, and `Game.isSettingsCategoryEnabled(category)` returns `false` while any resource holds that category out.

ArcaneMP's own settings live in that ArcaneMP category. `Game.setF9MenuEnabled(true)` also makes F9 open them as a menu of their own. It is off by default, which leaves F9 free for `Key.bind`. F9 also opens the menu while a resource keeps the Field Guide or its settings page shut, so the player can always reach their microphone and leave. `Game.isF9MenuEnabled()` returns `true` while F9 opens the menu, and a `Key.bind` handler for F9 never sees it then, so check it before putting an action of your own on F9. Holds work as above: the key stays the menu's while any resource holds it, and passing `false` gives back your own hold.

### Closing the game

`Game.quit()` closes the game for the player, as the menu's Quit does. The server is told the player left, so `playerDisconnected` follows at once, and the game ends without returning to the menu. Nothing after the call runs, so send anything the server must know first:

```js
// client/main.js
Events.emitServer("session:leaving", JSON.stringify({ reason: "quit" }));
Game.quit();
```

### The player's accessibility settings

`Settings.getAccessibility()` reads the game's Accessibility page. Its one field, `arachnophobia`, is the game's Arachnophobia Mode, the pause menu's own checkbox, which changes how spiders look and sound. `Settings.setAccessibility(patch, options)` writes it and applies at once, as the checkbox does, and returns how many keys it applied. Pass `{ persist: true }` to write the player's saved settings, as a settings panel would; without it the change is for this run only, though the game also saves on its own schedule.

This is the player's choice. Write it only from a settings panel the player opened, and never switch Arachnophobia Mode off for a player who turned it on. Other settings the player owns are covered by [The player's volume](/guides/camera-and-sound/audio/#the-players-volume) and, for the HUD, [The player's HUD settings](/guides/user-interface/hud-and-nametags/#the-players-hud-settings).

## The player's spells

A resource that draws its own spell bar, or keeps the action screen shut, can follow the player's spells from a client script.

The spell bar holds up to four sets of four spells, and the player switches between them with F1 to F4, the mouse wheel or a controller. `Spells.currentLoadout()` returns the set the HUD shows and casts from, 0 to 3, or `null` when it cannot be read. `spellLoadoutChanged(loadout, previous)` fires whenever that set changes, whatever changed it. It only reports switches, so read `currentLoadout()` as your script starts. `Spells.loadout(index)` reads the spells in a set.

```js
// client/main.js
Events.on("spellLoadoutChanged", (loadout) => {
  const set = Spells.loadout(loadout);
  if (set) Game.notify(`Spell set ${loadout + 1}: ${set.slots.filter(Boolean).join(", ")}`);
});
```

`localSpellCast(spellPath)` fires as the player casts a spell. Lumos and Disillusionment stay on until the player casts them again or something else ends them, and `localSpellStopped(spellPath)` fires as one goes off, with the path its `localSpellCast` gave.

For the spells cooling down, see [Reading cooldowns on the client](/guides/pvp/hits-and-defeat/#reading-cooldowns-on-the-client).

### Taking over the set keys

`Spells.setLoadoutKeysEnabled(false)` stops the game's set keys from switching sets: F1 to F4 and 5 to 8 by default, or whichever keys the player bound to the four sets. The keys still reach `Key.bind`, so your resource can put its own menus on them. `Spells.setLoadoutWheelEnabled(false)` does the same for the mouse wheel, whose notches still reach `Key.bind` as `wheelup` and `wheeldown`. The two are separate, so take only the one you need.

```js
// client/main.js
// F1 to F4 open this resource's quick menus, and the wheel zooms its map.
Spells.setLoadoutKeysEnabled(false);
Spells.setLoadoutWheelEnabled(false);

["f1", "f2", "f3", "f4"].forEach((key, index) => Key.bind(key, () => openQuickMenu(index)));
Key.bind("wheelup", () => zoomMap(1));
Key.bind("wheeldown", () => zoomMap(-1));
```

Neither stops `Spells.setCurrentLoadout`, which selects a set from a script (see [Custom spells](/guides/players/custom-spells/)), nor the set row of the action screen, which `Game.setActionScreenEnabled(false)` shuts. Holds work as they do for the menus: each resource holds each switch once, it stays held while any resource holds it, and holds go when the resource stops or reloads and when the player disconnects. `Spells.isLoadoutKeysEnabled()` and `Spells.isLoadoutWheelEnabled()` return `false` while any resource holds them.

## Where to go next

- [Web views](/guides/user-interface/web-views/) for drawing the menus that replace the game's.
- [HUD, prompts and nametags](/guides/user-interface/hud-and-nametags/) for prompts that tell players which key to press.
- [Emote wheel](/guides/user-interface/emote-wheel/) for a wheel of your own on a keybind.
