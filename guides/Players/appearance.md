---
title: Appearance
description: Save and restore how players look, open the character creator, change their clothes and hood, add cosmetics on top of them, change their house, size, disguise and animal form, fly a winged form, put an animal on their shoulder, hold several props and fit them, find a bone, set their facial expression, skin effect and wand glow, and choose whether players collide.
sidebar:
  order: 330
---

A player's look is their body, face, hair, voice and name. Their own game builds it and sends it to the server, which checks it and shows it to everyone else. The server can read a look, keep it and hand it back, and it controls a player's house, size, disguise, animal form, the props they hold and the cosmetics, animals and effects shown on them. Clothes are gear in the player's [inventory](/guides/players/inventory/).

## The look

`player.getLook()` returns the player's look as plain ids:

| Field | Meaning |
| --- | --- |
| `format`, `version` | Always `"arcanemp-look"`, and the version of the format. Looks saved before 1.12 say `"hogwartsmp-look"`, which is still read. |
| `gender` | `"male"` or `"female"` |
| `presets` | The creator's choice for each category, such as `{ hairStyle: "HairFemale040" }`. `hairColour`, `browColour` and `eyeColour` are either a preset or a picked `"#rrggbb"` colour, and `browColour` can also be `"hair"`, to follow the hair |
| `gear` | What the player wears, as the game's appearance ids |
| `faceGear`, `house`, `scale`, `voice`, `name`, `hood`, `wandStyle` | Present when set: glasses, house colours, size, voice, character name, hood and wand style |
| `scaleMode` | How `scale` is applied, `"full"` or `"visual"`, as [`setScale`](#size) takes it. Absent means `"full"` |
| `boneScales` | The body sliders, `Head`, `Hands` and `Feet`, each a scale that the creator ranges from 0.75 to 1.25. A slider the look leaves out is 1, and other names do nothing |
| `facialHair` | The beard or moustache, such as `"M_Facial_zBase_FullBeard"`. Absent or `""` is clean-shaven. |
| `facialHairColor` | `"hair"` to match the hair, or a `"#rrggbb"` colour. Absent, the facial hair keeps its own colour. |
| `pronoun` | `"witch"` or `"wizard"`: the creator's Witch or Wizard pick, which decides the dormitory the game lets the player into. Absent, it follows the body: a female body is a witch. |

`playerAppearanceChanged` fires with the player, their new look and its revision whenever the look changes, and `player.appearanceRevision` counts those changes for the current visit. A player's game sends at most two looks a second.

## Saving and restoring looks

The server writes nothing down, and every player joins looking like the game's default character. To give players their own look back, save it as it changes and restore it once their loading screen is gone. Before then the player has no body to apply it to:

```js
// server/main.js
const restored = new Set(); // ids of players whose saved look is back on

Events.on("loadingFinished", async (player) => {
  const saved = await loadLook(player);
  if (!player.connected) return;
  if (!saved) {
    restored.add(player.id);
    return;
  }
  player.setLook(saved, (error) => {
    if (error) console.warn(`could not restore ${player.nickname}'s look: ${error.code}`);
    restored.add(player.id);
  });
});

Events.on("playerAppearanceChanged", (player, look) => {
  if (!look || !restored.has(player.id) || Object.keys(look.presets).length === 0) return;
  saveLook(player, JSON.stringify(look));
});

Events.on("playerDisconnected", (player) => restored.delete(player.id));
```

`loadLook` and `saveLook` stand for your own store. Three things the sample guards against:

- The first look a joining player sends is the default character, so saving every change would overwrite their saved look before you restore it.
- Until the player's game sends its first look, `getLook()` returns one with no presets. Do not save that either.
- `setLook` replaces the whole look rather than changing the fields you pass, so always pass a complete look, from `getLook`, the event or the creator.

`player.setLook(look, callback)` takes a look or its JSON text. The callback runs with `(error, result)` once the player's game has rebuilt their character, within 20 seconds, and `result.revision` is the revision it produced. Without a callback, a malformed look throws `INVALID_APPEARANCE`. The server checks a look's shape, not that its ids exist in the game, and the player's game leaves out ids it does not know, so read the look back if it matters.

A look's `gear`, `hood` and `house` show how other players see the player, but do not dress the player themselves. What they wear, their hood and the look a worn item shows all come from their [inventory](/guides/players/inventory/#saving-inventories), so restoring it restores them. When a player raises or lowers their hood, their look changes with it and other players see it. Restore the house with [`player.house`](#house-and-gender).

## The character creator

The client has no creator screen of its own: a resource builds one on the `Creator` API, as Foundations does, and the player sees each change on their own character as they make it.

- `Creator.begin()` starts an editing session and returns `false` if another resource already holds one, so check it before showing your screen. `Creator.isActive()` says whether any resource holds one.
- `Creator.getSchema()` lists every category and the ids it accepts, and `Creator.applyPatch({ hairStyle: id })` changes categories. `creatorChanged` fires with the new selections once a change applies.
- `Creator.commit()` keeps the changes, and the new look reaches the server as `playerAppearanceChanged`. `Creator.cancel()` puts the old look back.
- `CreatorPreview.setCamera(frame)` points a camera at the front of the player and `CreatorPreview.rotate(degrees)` turns them, until `CreatorPreview.restoreCamera()`.
- `Creator.exportLook()` returns the player's look on the client, and `Creator.importLook(look)` applies a whole look to them, from `exportLook`, the server's `getLook` or a stored copy.

```js
// client/main.js
Events.on("creator:open", () => {
  if (!Creator.begin()) return; // another resource is editing the look
  // ... show your creator screen
});

Events.on("creator:confirm", () => {
  Creator.commit();
  Events.emitServer("creator:done");
});

Events.on("creator:cancel", () => Creator.cancel());
```

A disguised player's game stops sending their look, so take off a [disguise](#disguises) before starting a session.

Facial hair is two categories, `facialHair` and `facialHairColor`, which take the look's own values. The schema lists the game's beards and moustaches and a few natural shades, `applyPatch` also takes any `"#rrggbb"` colour, and an empty id takes the facial hair off or gives it back its own colour. Offer them only when `Creator.getCapabilities().facialHair` is `true`, as older builds do not have them.

`hairColour` takes a `"#rrggbb"` colour too, in `applyPatch` and in a look's `presets`, beside the game's own hair colours. A later hair colour preset, or a full-body `preset`, replaces it. Offer a colour picker only when `Creator.getCapabilities().hairColourHex` is `true`. `browColour` and `eyeColour` take one the same way when `browColourHex` and `eyeColourHex` are `true`, and `browColour` also takes `"hair"`, to follow the hair.

The creator's dormitory choice, witch or wizard, reaches the look as `pronoun` when the player confirms. `Creator.getState().pronoun` reads the pick the game holds, when `Creator.getCapabilities().pronoun` is `true`.

The voice and the name are not preset categories, so `applyPatch` cannot set them. These calls set them, and pose the player, during a session:

- `Creator.setVoice({ tone, pitch })` sets the voice: `tone` 0 or 1 is the creator's first or second voice, and `pitch` runs from -2 to 2, with 0 the default. It returns whether anything was queued, and `creatorChanged` brings the result.
- `Creator.previewVoice()` plays the creator's sample line in the voice and pitch now set, as the game's own creator does at every voice change. It is queued after any `setVoice` before it, so call it right after one. Each call cuts off a sample still playing, so the newest voice is the one heard, up to half a second late while the old one fades. It plays even while an audio dialogue policy mutes the player. Offer it only when `Creator.getCapabilities().voicePreview` is `true`.
- `Creator.setName(first, last)` sets the character's name.
- `CreatorPreview.playIdle(classPath, channel)` holds a posing idle on the player while they edit: an Able ability, by its class path ending `_C`, on the `"FullBody"` channel by default or `"PartialBody"`. Only this client sees it, and the channel is released when the session ends. `CreatorPreview.freeze()` pauses the body's animation, but does not stop that idle.

```js
// client/main.js
Events.on("creator:voice", (data) => {
  if (Creator.setVoice({ tone: data.tone, pitch: data.pitch }) && Creator.getCapabilities().voicePreview) Creator.previewVoice();
});
```

`Creator.getState()` reads the voice and name back with the selections, best on `creatorChanged`.

`Creator.importLook(look)` checks the look's shape at once and returns `false`, with the reason in the log, for a malformed field: a gear id without `GA_`, an unknown category or a newer format version. `true` means the look is queued: the game applies it a moment later and leaves out ids it does not know, so watch `creatorChanged` for the result.

`Portrait.capture(request)` renders a picture of a player, or of a saved look, for a [web view](/guides/user-interface/web-views/). One capture runs at a time and takes a second or so: check `Portrait.busy()`, then `Portrait.lastImage()` returns it as a data URI. `Portrait.tune(settings)` sets the art direction once rather than per capture, such as the `fov`, the `backdropColor` or a `backdropGradient`, and returns the settings in effect. Its colours are `"#rrggbb"`, exactly the picture's pixel, or `[r, g, b]`, and a `backdropGradient` of `null` clears it.

## Clothes

What a player wears is gear in their inventory. `player.inventory.give(itemId, 1, { equipped: true })` hands them a piece already worn, and `player.gear.apply(changes, callback)` dresses them in gear they own, slot by slot:

```js
// server/main.js
function wearUniform(player) {
  player.gear.apply({ Outfit: "Outfit_001_Basic", Head: null }, (error) => {
    if (error) player.sendChat(`You do not own the uniform (${error.code}).`);
  });
}
```

`player.gear.slots()` lists the slots, `player.gear.equipped()` what is worn in each, and `player.gear.available(slot)` what the player owns for one. A gear change reaches the server as a new look, and `playerGearChanged` fires with the player.

### Hoods

On the client, `LocalPlayer.setHood(up)` raises or lowers the hood of the hooded garment the player wears, as the Equipment menu's toggle does. Other players see it, and the worn item's inventory row follows with its `hoodUp`. It returns `false` when the hood cannot be raised: no character, or nothing worn has a hood. Lowering always works.

`LocalPlayer.isHoodUp()` reads whether the hood is up. `LocalPlayer.hasHood()` says whether anything the player wears has a hood to raise, or `null` without a character, so a hood button can hide for robes without one:

```js
// client/main.js
Key.bind("h", () => {
  if (LocalPlayer.hasHood()) LocalPlayer.setHood(!LocalPlayer.isHoodUp());
});
```

## Cosmetics

`player.setCosmetic(slot, cosmetic)` shows a piece of gear, or a few meshes, on a player on top of what they wear. Everyone sees it, the player included, in their [avatar preview](/guides/user-interface/avatar-preview/) and in the character creator too. It is only drawn: their inventory, gear, stats and the game's menus are untouched, so a cosmetic suits a costume, a reward or a badge that is not an item the player owns.

A slot is a name of your choosing, such as `"Ears"`: 1 to 32 letters, digits and underscores, starting with a letter, and matched without regard to case. It needs no definition and exists while something is in it. The gear slots' own names, `Head`, `Face`, `Neck`, `Hand`, `Back` and `Outfit`, are refused. At most 8 slots hold something at once. Each slot takes one of these, or `null` to empty it:

| Cosmetic | Meaning |
| --- | --- |
| `{ gear }` | Wears the look of a piece of gear, by its GearID. Any of the game's gear works, whatever slot it belongs to. The game fits and animates it as it does worn gear, in the gear's own colours. A GearID the game does not know shows nothing |
| `{ meshes }` | Attaches 1 to 4 meshes, each held the way [`equipProp`](#holding-props) holds a prop: a `path`, a `socket`, `"head"` by default, and an optional `offset` and `materials` |
| `hides` | With either one, up to 8 other cosmetic slots that show nothing while this one is worn |

```js
// server/main.js
const QUAFFLE = "/Game/Gameplay/Nurturing/Creatures/Meshes/Toys/SM_Sanc_BeastToy_QuidditchQuaffle.SM_Sanc_BeastToy_QuidditchQuaffle";

function crownChampion(player) {
  player.setCosmetic("Cape", { gear: "Back_002_Rare" });
  player.setCosmetic("Crown", { meshes: [{ path: QUAFFLE, offset: { z: 25, scale: 0.5 } }], hides: ["Hat"] });
}

function uncrown(player) {
  player.setCosmetic("Cape", null);
  player.setCosmetic("Crown", null);
}
```

`player.getCosmetics()` returns every filled slot and what is in it, in the order the slots were filled, hidden ones included. It is empty when the player wears none or is not connected.

A cosmetic stays through respawns, travel, area changes and changes of look or gear. Some limits on what shows:

- Each gear cosmetic takes one of the few free places a body has, in the order the slots were filled, so on a crowded body the last ones may not show.
- Two cosmetics that hide each other both show nothing.
- None is drawn on the player while they wear a [disguise](#disguises), though their avatar preview, which never shows the disguise, keeps them. They hide with the player when the server hides them with `setVisible(false)`.

`setCosmetic` throws when the slot or the cosmetic is malformed, for a ninth slot, and for a player who is not connected.

## The default outfit

A player whose Outfit slot is empty wears the game's nightwear. `player.setDefaultOutfitVisible(false)` stops drawing it, with its underwear, socks and slippers, on every client, so the meshes of a [cosmetic](#cosmetics) can take its place. `player.isDefaultOutfitVisible()` reads it back.

The game has no bare body underneath, so whatever your meshes leave uncovered is not drawn at all. An outfit the player wears is never hidden, and a [disguise](#disguises) is drawn whole.

## House and gender

`player.house` reads or sets the player's house: `"Gryffindor"`, `"Hufflepuff"`, `"Ravenclaw"`, `"Slytherin"` or `"Unaffiliated"`, the default. Setting it changes their robes and crest.

`player.gender` is the player's Witch or Wizard pronoun: `"female"` for a witch and `"male"` for a wizard, which the dormitory staircases check. It follows the [look](#the-look)'s `pronoun` whenever the player wears a look that has one. Setting it changes the pronoun in the player's game without rebuilding their character, and their next look carries it. It does not change their body, which follows the look's `gender`.

## Size

`player.setScale(scale, mode)` resizes a player for everyone, from 0.1 to 10 times. In the default `"full"` mode their collision and the target others lock on to grow with them, and their feet stay on the ground as they do; `"visual"` resizes only the body and what they wear. `player.getScale()` and `player.getScaleMode()` read it back.

```js
// server/main.js
function startGiantDuel(first, second) {
  first.setScale(3);
  second.setScale(3);
}
```

A look saved while a player is resized carries the size, and restoring it resizes them again.

## Disguises

`player.setTransmog(characterId)` makes a player look like one of the game's characters, to everyone including themselves, and `player.setTransmog("")` takes it off. The server accepts any well-formed id. `Character.isAllowed(characterId)` checks it against the characters [`Character.create`](/guides/npcs-and-creatures/beasts-and-characters/#characters) can place: the game's humans, and its ghosts, house-elves, goblins and the other characters with a look of their own. The game's ghosts work as disguises too, and a ghost disguise looks ghostly to the player as well. `player.getTransmog()` reads it back.

A disguise is not part of the look: `getLook` never includes it, and `setLook` takes it off.

## Animal forms

`player.setAnimalForm(form)` turns a player into one of the game's animals, on every client including their own. Their human body is hidden and the animal stands in its place, walking, trotting or galloping to match how fast the player moves. `player.setAnimalForm(null)` turns them back, and `player.getAnimalForm()` reads the form, or `null`.

`Player.animalForms()` lists every species a form takes, each with its `kind`: the beasts of [`Beast.catalog()`](/guides/npcs-and-creatures/beasts-and-characters/#beasts), `"beast"`, then the game's wild and farm animals, `"wildlife"`, then its enemy creatures by their enemy id, `"enemy"`: spiders, trolls, wolves, the Inferius and Dugbogs. Each entry also gives the species' `colors`, whether it takes flight poses in the air, `canFly`, and the [attacks](/guides/npcs-and-creatures/beasts-and-characters/#animal-attacks) an enemy's body can play. An enemy creature's copy is its body without its AI, so it neither fights nor counts as an enemy.

| Option | Meaning |
| --- | --- |
| `species` | Any species in `Player.animalForms()`, such as `"Niffler"`, `"KneazleOffspring"`, `"Owl"` or `"Troll_Forest"` |
| `look` | `"species"`, the default, or `"cat"`, which dresses a Kneazle as the castle's grey cat |
| `size` | The animal against its natural size: 1 by default, 2 for twice as big |
| `color` | The coat: one of the species' `colors` in `Player.animalForms()`. The cat look has its own ten: `"Default"`, the castle cat's grey, and `"Variation1"` to `"Variation9"`, which are black, calico, orange, Siamese, Somali, spotted, striped, tortoiseshell and Turkish Van |
| `gender` | `"male"` or `"female"` |

```js
// server/main.js
Events.on("chatCommand", (player, message, command, args) => {
  if (command !== "cat") return;
  if (player.getAnimalForm()) {
    player.setAnimalForm(null);
    return;
  }
  const size = args.length > 0 ? Number(args[0]) : 1;
  if (!(size > 0)) {
    player.sendChat("Usage: /cat [size], such as /cat 2 for a cat twice as big.");
    return;
  }
  player.setAnimalForm({ species: "Kneazle", look: "cat", size });
});
```

Every client draws the same coat and sex. Left out, `color` and `gender` stay as they are when a call keeps the species and look, as one that only changes the size does. For a new animal, the server picks a coat on the game's own spawn odds, and the sex follows the player's own [`gender`](#house-and-gender).

`setAnimalForm` throws a `RangeError` for a species `Player.animalForms()` does not list, for the cat look on anything but a Kneazle, for a colour the form does not have, for a `gender` other than the two, and for a size of 0 or less.

The player is still themselves under the beast. They move at a human's pace, and their collision, camera, hitbox and nametag are fitted to the animal. Their own game does not let them cast spells, and other players see no wand or held prop. A species that flies in the game, one with `canFly` in `Player.animalForms()`, takes its flight poses whenever the player is more than 1.2 m above the ground, but the form does not lift them there: see [Flying](#flying).

`getAnimalForm()` returns the `species`, the `look`, the `color` and `gender` worn, the `size` worn and the `scale`: how large the player is against a human. That scale is held to `setScale`'s range of 0.1 to 10. A size that would take it further is cut back to fit, and `size` reads back the size worn. [`setScale`](#size) and `getScale` keep working on the human meanwhile: a size set during the form is the one the player comes back at.

The form swaps the body at once, with no animation of its own. An animagus is yours to build around it: play the game's own human-to-cat clips with `LocalPlayer.playClip` and its morph effects before the swap, set `setDamageGivenMultiplier(0)` while a player is an animal if animals should not fight, leave a player who is down or riding as they are, and change players back when they die. The hidden human still rolls on the dodge key, and blinks with the Swift talent, so hold [dodge](/guides/user-interface/keys-and-menus/#jump-sprint-and-dodge) off on the player's client with `LocalPlayer.setDodgeEnabled(false)` while they are an animal, and pass `true` when they change back.

### Flying

A form gives a flier its poses, not flight. The game has no flight for a player on foot, so a client script flies the local player itself, the way a [scripted flight](/guides/players/walking-players/#landing-a-scripted-flight) does: it stops their controls, turns off their collision, and moves them a short step at a time, steered by the camera and the movement keys.

Every game, the player's own included, watches the ground under each flier. One more than 1.2 m up takes off and flies, glides while it sinks, hovers when it slows and faces the way it moves, and it lands once it comes back within 40 cm of the ground. Only the player's position crosses the network, so anything that lifts a flier gives it the same poses: a script like this one, a teleport or a launch.

The server checks that the form can fly and tells the player's client to take off or land:

```js
// server/main.js
const flying = new Set();

function setFlying(player, on) {
  if (on) flying.add(player.id);
  else flying.delete(player.id);
  const size = player.getAnimalForm()?.size ?? 1;
  player.emit("my-forms:fly", JSON.stringify({ on, speed: 900 * size }));
}

Events.on("chatCommand", (player, message, command) => {
  if (command !== "fly") return;
  const form = player.getAnimalForm();
  if (!form || !Player.animalForms().some((info) => info.id === form.species && info.canFly)) {
    player.sendChat("Only a winged form can fly.");
    return;
  }
  setFlying(player, !flying.has(player.id));
});

Events.on("playerDisconnected", (player) => flying.delete(player.id));
```

The client flies them, setting the position on every step, even while hovering. It also takes the player's gravity away for the flight. With collision off, gravity would drop the player through the ground, and to the game a flier is a player falling: one that hovers for 5 seconds more than 10 m above the last ground it stood on reads as stuck in a fall, which kills them:

```js
// client/main.js
const STEP_MS = 16;
const WALL_CM = 40;
let flight = null;

function groundBelow(at) {
  const hit = World.lineTrace(at, { x: at.x, y: at.y, z: at.z - 20000 });
  return hit && !hit.startPenetrating ? hit : null;
}

function step() {
  const view = Camera.capture()?.rotation ?? LocalPlayer.getControlRotation();
  if (!flight || !view) return;
  const yaw = (view.yaw * Math.PI) / 180;
  const pitch = ((((view.pitch + 180) % 360) - 180) * Math.PI) / 180;
  const ahead = (Key.isDown("w") ? 1 : 0) - (Key.isDown("s") ? 1 : 0);
  const side = (Key.isDown("d") ? 1 : 0) - (Key.isDown("a") ? 1 : 0);
  const lift = (Key.isDown("space") ? 1 : 0) - (Key.isDown("ctrl") ? 1 : 0);
  const wish = {
    x: Math.cos(pitch) * Math.cos(yaw) * ahead - Math.sin(yaw) * side,
    y: Math.cos(pitch) * Math.sin(yaw) * ahead + Math.cos(yaw) * side,
    z: Math.sin(pitch) * ahead + lift,
  };
  const length = Math.hypot(wish.x, wish.y, wish.z);
  const at = flight.at;
  if (length > 0) {
    const reach = (flight.speed * STEP_MS) / 1000;
    const dir = { x: wish.x / length, y: wish.y / length, z: wish.z / length };
    const to = { x: at.x + dir.x * reach, y: at.y + dir.y * reach, z: at.z + dir.z * reach };
    // Nothing stops a player without collision, so the step stops short of whatever it would enter.
    const wall = World.lineTrace(at, { x: to.x + dir.x * WALL_CM, y: to.y + dir.y * WALL_CM, z: to.z + dir.z * WALL_CM });
    if (!wall || wall.startPenetrating) flight.at = to;
  }
  LocalPlayer.clearVelocity();
  LocalPlayer.setPosition(flight.at.x, flight.at.y, flight.at.z);
}

function takeOff(speed) {
  const at = LocalPlayer.getPosition();
  if (flight || !at) return;
  const ground = groundBelow(at);
  flight = { at, speed, stand: ground ? at.z - ground.location.z : 50, timer: setInterval(step, STEP_MS) };
  LocalPlayer.stopPlayerInput();
  LocalPlayer.suspendGravity();
  LocalPlayer.setCollision(false);
}

function land() {
  if (!flight) return;
  clearInterval(flight.timer);
  const { at, stand } = flight;
  flight = null;
  const ground = groundBelow(at);
  LocalPlayer.clearVelocity();
  LocalPlayer.setPosition(at.x, at.y, ground ? ground.location.z + stand : at.z);
  LocalPlayer.resetFall();
  LocalPlayer.restoreGravity();
  LocalPlayer.setCollision(true);
  LocalPlayer.restorePlayerInput();
}

Events.on("my-forms:fly", (payload) => (payload.on ? takeOff(payload.speed) : land()));
```

`LocalPlayer.stopPlayerInput()` stops the hidden human from walking off on the movement keys, while the camera still turns and [`Key.isDown`](/guides/user-interface/keys-and-menus/#binding-keys) still reads them. `stand` is how far the player's middle sits above the ground at takeoff, so a landing puts any size of animal back on its feet, and `LocalPlayer.resetFall()` keeps the trip from [counting as one long fall](/guides/players/walking-players/#landing-a-scripted-flight). [Gravity](/guides/user-interface/keys-and-menus/#gravity) explains `suspendGravity` and `restoreGravity`. This flight drops straight to the ground when it lands. For a gentler landing, keep stepping down until the player is just above the ground, then land.

Land a flier before turning them back, and when they die: call `setFlying(player, false)` before `player.setAnimalForm(null)`, or the client goes on flying a human.

## Shoulder animals

`player.setPerch(perch)` puts an animal on a player's shoulder, on every client including their own: an inert copy of the game's own creature, attached to the body, that rides along through walking, casting and flight. `player.setPerch(null)` puts it down, and `player.getPerch()` reads it, or `null`.

`Player.perches()` lists every species it takes: the beasts of [`Beast.catalog()`](/guides/npcs-and-creatures/beasts-and-characters/#beasts), then the game's wild and farm animals, such as `"Owl"`, `"Rat"` or `"Toad"`. Each entry gives the animal's natural `height` and `reach` (nose to tail, or wingtip to wingtip) in centimetres, the `size` it gets by default, and its `colors`.

| Option | Meaning |
| --- | --- |
| `species` | One of `Player.perches()` |
| `color` | One of the species' colors. Left out, it is rolled on the game's own odds |
| `gender` | `"male"` or `"female"` |
| `size` | The animal against its natural size. By default one that fits a shoulder: no taller than 30 cm and no longer than 34. Whatever you pass, it is held so the animal stands 4 to 90 cm tall and reaches 120 cm at most |
| `shoulder` | `"left"`, the default, or `"right"` |
| `pose` | `"stand"`, the default, `"sit"`, `"lie"` or `"sleep"`. A species without that pose stands |
| `offset` | Moves and turns the animal from its default spot, for a body or a size that spot does not suit. See below |

```js
// server/main.js
Events.on("chatCommand", (player, message, command) => {
  if (command !== "owl") return;
  if (player.getPerch()) player.setPerch(null);
  else player.setPerch({ species: "Owl", shoulder: "right", pose: "sit" });
});
```

`offset` takes `x`, `y` and `z` in centimetres on a body of natural size: ahead of the player, away from the neck along the shoulder, and up, each held within 100. `pitch`, `yaw` and `roll` turn the animal about its feet, in degrees: nose up, turned away from the neck and leaned away from it. The offset is mirrored by the shoulder, so one offset reads the same on either.

The color and gender carry over when you change only the size, shoulder or pose. `getPerch()` returns them as worn, and an `offset` of all zeros when none was given. `setPerch` throws a `RangeError` for an unknown species, color, shoulder or pose. The animal hides with the player when the server hides them with `setVisible(false)`.

## Holding props

`player.equipProp(path, options)` attaches one of the game's meshes, a StaticMesh or a SkeletalMesh, to a socket of a player's body, and everyone sees it, players who arrive later included. `options.socket` picks the socket. It is the wand's, `WandSocket`, by default, so take the wand away or name another socket. `options.offset` adjusts its position, rotation and scale, and `options.materials` swaps up to 4 of its materials by slot index. `player.getProp()` reads it, and `player.clearProp()` takes it away.

```js
// server/main.js
function handApple(player) {
  player.equipProp("/Game/Environment/BanditCamps/Bandit_Camp_Shared_Props/Food/SM_BCProps_Apple_A_2bite.SM_BCProps_Apple_A_2bite", {
    socket: "SKT_RightHandSocket",
  });
}
```

A prop handed to a player before they have a body is dropped, so wait for `loadingFinished`.

The offset places the prop against its socket:

| Field | Meaning |
| --- | --- |
| `pitch`, `yaw`, `roll` | Degrees, each held within 360 |
| `x`, `y`, `z` | Centimetres, each held within 500 |
| `scale` | One number, or `{ x, y, z }` per axis, where a missing axis is 1 and a negative one mirrors. Each axis is held to 0.01 to 100 |

### Several props at once

`options.key` names a prop's slot. Equipping under a key replaces only what that key held, so a player holds props under different keys together: 6 at most, the keyless one included. Two keys may share a socket. A key is a string of at most 32 characters, and leaving it out, or passing `""`, means the keyless prop.

`player.clearProp(key)` takes off the prop under one key and leaves the others, and `clearProp()` with no key takes off the keyless one. `player.getProps()` lists every prop the player holds, keyed or not, in the order they took their slots, each with its `key`. `getProp()` reads only the keyless one.

```js
// server/main.js
const QUAFFLE = "/Game/Gameplay/Nurturing/Creatures/Meshes/Toys/SM_Sanc_BeastToy_QuidditchQuaffle.SM_Sanc_BeastToy_QuidditchQuaffle";
const APPLE = "/Game/Environment/BanditCamps/Bandit_Camp_Shared_Props/Food/SM_BCProps_Apple_A_2bite.SM_BCProps_Apple_A_2bite";

function packPicnic(player) {
  player.equipProp(QUAFFLE, { key: "ball", socket: "SKT_LeftHandSocket" });
  player.equipProp(APPLE, { key: "snack", socket: "SKT_RightHandSocket" });
}

Events.on("chatCommand", (player, message, command) => {
  if (command !== "eat") return;
  if (player.getProps().some((prop) => prop.key === "snack")) player.clearProp("snack"); // the ball stays
});
```

`getProp` and `getProps` read what the player's client last reported, so they follow once it has applied a prop. Their client refuses a prop while they have no body, and a seventh key. `equipProp` throws a `RangeError` for a path that is not an asset path or a key over 32 characters, a `TypeError` for a key that is not a string, and an `Error` for malformed materials.

### Fitting a prop from the client

A client script holds props on the local player the same way. `LocalPlayer.equipProp(path, socketOrOptions)` takes a socket name or the same options, and other players see the prop, including players who arrive later, until `LocalPlayer.clearProp(key)`. It returns `false` without a body, for a path that is no mesh, or for a seventh key. A socket the body does not have makes it warn, because the prop would sit at the body's origin instead. `LocalPlayer.getProp()` and `LocalPlayer.getProps()` read the props on the local body.

`LocalPlayer.setPropOffset` moves a held prop against its socket, and the change reaches other players with it. That makes it the way to dial in a fit while you watch, rather than rebuilding the prop for each guess. It takes `(pitch, yaw, roll, x, y, z, scale)` for the keyless prop, or `(key, offset)` for any prop. Arguments and fields you leave out go back to zero, and `scale` to 1, so pass the whole offset each time. It returns `false` when nothing is held under the key.

```js
// client/main.js
// Nudge the "ball" prop with the number pad, then copy the logged offset into the server's equipProp call.
const fit = { pitch: 0, yaw: 0, roll: 0, x: 0, y: 0, z: 0 };

function nudge(field, by) {
  fit[field] += by;
  if (LocalPlayer.setPropOffset("ball", fit)) console.log(JSON.stringify(fit));
}

Key.bind("numpad8", () => nudge("z", 1));
Key.bind("numpad2", () => nudge("z", -1));
Key.bind("numpad4", () => nudge("yaw", -5));
Key.bind("numpad6", () => nudge("yaw", 5));
```

## Finding a bone

`LocalPlayer.getBonePosition(name, networkId)` returns the world position of a bone or socket of a player's body, such as `"head"` or `"WandSocket"`, as this client draws it. Leave out `networkId` for the local player, or pass the id of another player this client draws. It returns `null` for an unknown player, a body not spawned on this client, or a name the skeleton does not have. The position is from the pose the body last evaluated, so a body that is not animating, one off screen for instance, reports where the bone last was.

```js
// client/main.js
const wand = LocalPlayer.getBonePosition("WandSocket");
if (wand) console.log(`wand at ${Math.round(wand.x)}, ${Math.round(wand.y)}, ${Math.round(wand.z)}`);
```

The server has no bone lookup. To keep something on a bone from the server, a [text label](/guides/world/text-labels/#following-an-entity) can follow one by name with `attachBone`.

## Faces, skin, materials and wand glow

The server can hold four more things on a player's body, on every client including their own, and show them to players who arrive later too. Each lasts until you change or clear it, or the player disconnects.

### Facial expressions

`player.setFacialEmotion(emotion)` holds one of the game's facial expressions on the player, and `player.setFacialEmotion(null)` hands their face back to the game. It sits above the expressions the game's abilities and scenes ask for, and the body keeps moving and casting under it. Other players see it plainly, while the player's own face shows it only faintly on their screen, if at all. `player.getFacialEmotion()` reads it, or `null`.

`Player.facialEmotions()` lists every name it takes, such as `"happy"`, `"angry"`, `"fear"` or `"sleep"`. Any other name throws a `RangeError`:

```js
// server/main.js
Events.on("chatCommand", (player, message, command, args) => {
  if (command !== "mood") return;
  if (args[0] === "off") {
    player.setFacialEmotion(null);
    return;
  }
  const emotion = Player.facialEmotions().find((name) => name === args[0]);
  if (emotion) player.setFacialEmotion(emotion);
  else player.sendChat(`Moods: ${Player.facialEmotions().join(", ")}, off`);
});
```

### Skin effects

`player.setSkinFx(name)` holds one of the game's skin effects on the player: the material effects it draws over a body, such as stone skin, the potion glows and outlines. The name is one in the game's SkinFX library, such as `"StoneSkin"`, of 1 to 48 letters and digits. `player.setSkinFx(null)` ends it, and `player.getSkinFx()` reads it, or `null`.

One effect is held at a time, and a body shows one skin effect at a time. The game's own effects can cover the held one, which comes back when they end, and an effect that ends on its own is started again. A name the library does not have holds nothing visible.

To let a player try effects before the server holds one, `LocalPlayer.showSkinFxOn(networkId, name, on)` starts or ends an effect on a player's body as this client draws it, and nowhere else. It is not held: a rebuilt body, after a respawn or when it streams back in, comes back without it. It returns `false` when this client has no body for that player.

```js
// client/main.js
// The server sends the player's own id, which it reads as player.id.
Events.on("skins:preview", (data) => LocalPlayer.showSkinFxOn(data.playerId, data.name, data.on));
```

### Material parameters

`player.setMaterialParam(piece, name, value)` changes one parameter of the player's own materials, such as the glow of their eyes:

```js
// server/main.js
function giveGlowingEyes(player) {
  player.setMaterialParam("Head", "Glow Color A", "#ff2000");
  player.setMaterialParam("Head", "Glow Color B", "#ff2000");
  player.setMaterialParam("Head", "Glow Strength", 5);
}
```

`piece` is the part of the body, by the game's slot type: `"Head"`, which includes the eyes, `"Hair"`, `"Beard"`, `"Upper"`, `"Lower"`, `"Shoes"` and so on. `name` is the parameter's name in that part's materials. `value` depends on the kind of parameter:

| Parameter | Value |
| --- | --- |
| Number | A number |
| Colour | `"#rrggbb"`, or linear `{ r, g, b }` |
| Texture | A texture's asset path, or `{ image: "eyes/cat.png" }` for a picture among your resource's client `files` |

```js
// server/main.js
function giveCatEyes(player) {
  player.setMaterialParam("Head", "Iris Diffuse", { image: "eyes/cat.png" });
}
```

`null` puts the material's own value back, `player.clearMaterialParams()` does so for all of them, and `player.getMaterialParams()` lists what is held. A player holds up to 32 at once, and a further one throws a `RangeError`.

They stay through respawns, travel and changes of look or gear. A part the player does not wear, or a name its materials lack, shows nothing until they wear one that has it. None shows while the player wears a [disguise](#disguises).

### Wand glow

`player.setWandGlow(color)` tints the glow the player's wand shows when they cast, with each channel from 0 to 1. The tint is a hue: each spell keeps its own brightness, so `{ r: 1, g: 0, b: 0 }` is that spell's glow in red, and black puts the glow out. Only the wand's glow changes, while a spell's bolt, trail and impact keep their own colours. `player.setWandGlow(null)` gives each spell its own colour back, and `player.getWandGlow()` reads the tint as it was stored, at 8 bits a channel, or `null`.

```js
// server/main.js
const HOUSE_GLOW = {
  Gryffindor: { r: 1, g: 0.2, b: 0.1 },
  Hufflepuff: { r: 1, g: 0.85, b: 0.1 },
  Ravenclaw: { r: 0.1, g: 0.3, b: 1 },
  Slytherin: { r: 0.1, g: 0.8, b: 0.3 },
};

Events.on("loadingFinished", (player) => player.setWandGlow(HOUSE_GLOW[player.house] ?? null));
```

## Blink smoke

`player.setBlinkSmokeVisible(false)` stops the game drawing its smoke when the player blinks, which is the Swift talent's held dodge. The blink keeps its distance, speed, animation and sound, so you can put an [effect](/guides/world/objects-and-effects/#effects) of your own in the smoke's place. `player.isBlinkSmokeVisible()` reads it back.

Set it ahead of time, such as when the player picks a class. When [`localDodged`](/guides/players/walking-players/#following-the-local-players-movement) fires, the smoke is already out. The game draws this smoke only on the blinking player's own screen, so other players see nothing unless your effect shows them something.

## Hiding your own body

On the client, `LocalPlayer.setVisible(false)` hides the player's own body, wand and held prop on their screen only, for a first-person camera or a cutscene. Effects attached with `Fx` stay visible. Everyone else still sees them, unless the server hides them with `player.setVisible(false)`, which `player.isVisible()` reads back. It lasts through respawns and travel until you change it or the connection closes. It returns `false` while the player has no character yet, and applies once one spawns. `LocalPlayer.setVisibility` is its older name.

## Player collision

Players walk through each other by default. `World.setPlayerCollision(true)` makes them block each other's movement on every client, and `World.playerCollision` reads the setting back.

```js
// server/main.js
World.setPlayerCollision(true);

Events.on("loadingFinished", (player) => {
  if (isStaff(player)) player.setCollidable(false); // staff walk through crowds
});
```

It only stops players walking into each other. NPCs, beasts, spells and the world are untouched, and nobody can push anyone. Two players who end up inside each other, after a teleport or at a shared spawn point, pass through until they have moved apart. Players who are hidden with `setVisible(false)`, riding a broom or creature, dead, disillusioned or in an [animal form](#animal-forms) never block.

`player.setCollidable(false)` takes one player out of it: they pass through everyone, and everyone through them. `player.isCollidable()` reads it, `true` by default. Both settings belong to the server, and a player's own client cannot undo them.

## What a visit keeps

House, size, disguise, animal form, props, cosmetics, a shoulder animal, a held expression, skin effect, material parameter or wand glow, whether the default outfit and blink smoke show, and whether a player collides last for the visit and are gone when the player reconnects, like the look itself. Save what should last and set it again on `loadingFinished`.

## Where to go next

- [Inventory](/guides/players/inventory/) for the gear players wear.
- [Join and spawn](/guides/players/join-and-spawn/) for the events around a visit.
- [Beasts and characters](/guides/npcs-and-creatures/beasts-and-characters/#beasts) for the beasts an animal form can take, and the attacks an enemy form plays.
