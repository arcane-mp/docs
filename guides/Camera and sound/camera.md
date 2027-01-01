---
title: Camera
description: Take over the player's view with a camera of your own, move it in shots, paths and orbits, steer it with the mouse, fade the screen, and hand the view back; find where a world point sits on screen; or change the game's own camera, moving it back, widening its field of view, drawing the world further, switching to first person and freeing it on a broom.
sidebar:
  order: 700
---

Each client has one custom camera that client scripts drive with the `Camera` global. While it is active, the player sees through it instead of the game's own camera, and `Camera.restore()` hands the view back. Positions are world centimetres, rotations are degrees and durations are seconds.

The camera only changes what the player sees. Their character still answers their input, so stop it with `LocalPlayer.stopPlayerInput()` for a cutscene, and hand it back with `LocalPlayer.restorePlayerInput()`.

A few calls change the game's own camera instead, the one the player sees through the rest of the time; see [The game's own camera](#the-games-own-camera).

## Taking over the view

`Camera.capture()` returns the game camera's current view, as a position, a rotation and a lens, or `null` in a menu or behind a loading screen. `Camera.activate(view, transition)` switches to a fixed camera at a view, blending over half a second by default:

```js
// client/main.js
function showVault() {
  Camera.clearLookAt();
  Camera.activate(
    { position: { x: 15200, y: -3400, z: 900 }, rotation: { pitch: -20, yaw: 90, roll: 0 } },
    { duration: 1.5, curve: "easeInOut" },
  );
}

function endShot() {
  if (Camera.active) Camera.restore({ duration: 1 });
}
```

A transition takes a `duration`, and a `curve` of `"linear"`, `"cubic"`, `"easeIn"`, `"easeOut"`, `"easeInOut"` (the default) or `"preBlended"`. `exponent` shapes the ease curves, and `lockOutgoing` freezes the view you blend away from while the blend runs. `Camera.restore(transition)` blends back to the player's own camera the same way.

### One camera for every resource

The custom camera belongs to the client, not to the resource that activated it. Every resource drives the same one, and stopping a resource does not give the view back, so restore it yourself as your resource stops:

```js
// client/main.js
Events.on("resourceStop", (resourceName) => {
  if (resourceName === "intro-cutscene" && Camera.active) Camera.restore({ duration: 0 });
});
```

Check `Camera.active` before restoring. `restore` always points the view back at the player's character, so calling it while your camera is not active takes the view from whatever else has it, such as the character creator.

Hand the view back before the player respawns or travels to another map, and activate again afterwards if you still need the camera.

## Moving the camera

Moves, paths, orbits and `lookAt` need an active camera and return `false` without one:

| Call | Does |
| --- | --- |
| `Camera.setPose({ position, rotation })` | Moves the camera at once |
| `Camera.animateTo(view, { duration, easing })` | Moves it to a view over `duration` seconds, 1 by default |
| `Camera.playPath(keyframes, { loop, pingPong })` | Flies it through up to 256 keyframes |
| `Camera.orbit(target, { radius, height, speed })` | Circles it around a point |
| `Camera.lookAt(target, track)` | Aims it at a point, and with `track` keeps aiming while it moves |

`easing` is `"linear"`, `"smoothStep"`, `"easeIn"`, `"easeOut"` or `"easeInOut"`, the default. `Camera.pause()`, `Camera.resume()` and `Camera.stop()` control whatever is moving, and `stop` leaves the camera where it is.

Nothing fires when a move ends. `Camera.playing` stays true while a move, path or orbit runs, so check it on a timer. `Camera.paused` tells you whether motion is paused, and `Camera.state` returns all of it at once, with `pathIndex`, the keyframe a path is on, and `pathSize`, how many keyframes it has.

### Paths

A path starts at its first keyframe at once. Every later keyframe sets how long the camera takes to reach it, with `duration` (1 second by default) and `easing`. A keyframe without a `lens` keeps the previous one's. This intro flies over the grounds with the player held still, then hands back control:

```js
// client/main.js
const start = { position: { x: 0, y: 0, z: 800 }, rotation: { pitch: -10, yaw: 0, roll: 0 } };

function playIntro() {
  LocalPlayer.stopPlayerInput();
  Camera.clearLookAt();
  Camera.activate(start, { duration: 0 });
  Camera.playPath([
    start,
    { position: { x: 3000, y: 0, z: 900 }, rotation: { pitch: -15, yaw: 30, roll: 0 }, duration: 6 },
    { position: { x: 3000, y: 2500, z: 1200 }, rotation: { pitch: -25, yaw: 90, roll: 0 }, duration: 5, easing: "easeOut" },
  ]);

  const timer = setInterval(() => {
    if (Camera.playing) return;
    clearInterval(timer);
    Camera.restore({ duration: 1 });
    LocalPlayer.restorePlayerInput();
  }, 250);
}
```

`loop` repeats the path until you stop it, and `pingPong` plays it back and forth, for a menu backdrop that keeps moving.

### Orbits

`Camera.orbit(target, options)` circles a point at `radius` centimetres (300 by default), `height` centimetres above it (0 by default) and `speed` degrees per second (20 by default; negative goes the other way). It keeps the camera aimed at the point.

An orbit starts from wherever the camera is around the point and jumps straight onto the circle, so activate the camera on the circle first:

```js
// client/main.js
function circlePlayer() {
  const pos = LocalPlayer.getPosition();
  const view = Camera.capture();
  if (!pos || !view) return;

  Camera.clearLookAt();
  Camera.activate({ position: { x: pos.x + 400, y: pos.y, z: pos.z + 150 }, rotation: view.rotation }, { duration: 1 });
  Camera.orbit(pos, { radius: 400, height: 150, speed: 15 });
}
```

### Clearing the aim

An orbit, or `lookAt`, leaves the camera aimed at its point after the orbit stops, after `stop` and even after `restore`. The aim then overrides the rotation of every later shot until `Camera.clearLookAt()` lifts it, so clear it before you set up a new shot, as the samples above do.

## Looking around with the mouse

While your camera is active, the game's own camera stops reading the mouse, so the player cannot look around. `Camera.getLookInput()` returns how far the mouse has looked since the last call, as `pitch` and `yaw` in degrees, and starts counting again from zero. Positive `pitch` looks up and positive `yaw` turns right. Read it on a timer and turn your camera by it, for a free camera:

```js
// client/main.js
function startFreeCamera() {
  const view = Camera.capture();
  if (!view) return;
  Camera.clearLookAt();
  Camera.activate(view, { duration: 0 });

  const rotation = { ...view.rotation };
  const timer = setInterval(() => {
    if (!Camera.active) {
      clearInterval(timer);
      return;
    }
    const look = Camera.getLookInput();
    rotation.yaw += look.yaw;
    rotation.pitch = Math.max(-89, Math.min(89, rotation.pitch + look.pitch));
    Camera.setPose({ position: Camera.pose.position, rotation });
  }, 16);
}
```

It reads zero while your camera is not active, while the cursor shows, as it does in chat, with a web view focused or with the [controls locked](/guides/user-interface/keys-and-menus/#locking-the-controls), and while a game menu is open. Movement in those moments is dropped, not saved for later, so the view does not jump when they end. Each read clears what it returns, so read it from one place.

## Lens

`Camera.setLens(options)` changes the active camera's lens: `fov` is the horizontal field of view in degrees, between 0 and 180, and `focalLength`, `aperture` and `postProcessBlend` are there for cinematic shots. `projection: "orthographic"` drops the perspective, with `orthographicWidth` as the width of the view in world units. `aspectRatio` asks for a width-to-height ratio, which `constrainAspectRatio` enforces, and `useFovForLod` decides whether the field of view affects which level of detail objects draw at. A view passed to `activate` or `animateTo`, or a keyframe, can carry a `lens` too. `Camera.lens` reads the lens back.

```js
// client/main.js
Camera.setLens({ fov: 30 });
```

## Fades

`Camera.fade(options)` fades the screen to a colour, whether or not your camera is active. It goes from opacity `from` (0 by default) to `to` (1 by default) over `duration` seconds (1 by default), in black unless you give a `color`, with components from 0 to 1 or as `"#RRGGBB"`. `fadeAudio: true` fades the game's sound with the picture.

When a fade finishes, the screen clears again unless you pass `hold: true`. Fade out with `hold`, do what you need behind the curtain, then fade back in:

```js
// client/main.js
function cutTo(view) {
  Camera.fade({ to: 1, duration: 0.5, hold: true });
  setTimeout(() => {
    Camera.clearLookAt();
    Camera.activate(view, { duration: 0 });
    Camera.fade({ from: 1, to: 0, duration: 0.5 });
  }, 500);
}
```

`Camera.stopFade()` clears a fade at once. `restore` does not, so stop a held fade yourself.

## Shakes and other effects

These play the game's own cooked camera assets, by their full paths:

| Call | Does | Undo with |
| --- | --- | --- |
| `Camera.playShake(classPath, { scale, space })` | Plays a camera shake class; `scale` is its intensity, 1 by default, and `space` is `"camera"`, `"world"` or `"user"` | `Camera.stopShakes(immediate)` stops every shake |
| `Camera.playAnimation(assetPath, options)` | Plays a camera animation asset | `Camera.stopAnimations(immediate)` stops every one |
| `Camera.addLensEffect(classPath)` | Adds a lens effect class | `Camera.clearLensEffects()` clears every one |
| `Camera.addModifier(classPath)` | Adds a camera modifier class | Nothing: a modifier cannot be removed again |

`playAnimation` takes a playback `rate` and a `scale` for its intensity, both 1 by default, `blendIn` and `blendOut` times in seconds, and `loop` to repeat it.

## Points on the screen

`Camera.worldToScreen(point)` tells you where a world point lands in the view the player sees, as `{ x, y }` fractions of the view from its top-left corner, each from 0 to 1. It returns `null` when the point is behind the camera or outside the view. Multiply the fractions by a page's `innerWidth` and `innerHeight` to pin an element of a [web view](/guides/user-interface/web-views/) over the point.

The answer changes as the camera moves, so read it every frame for a label that stays on its point. Here a full-screen view gets the chest's place on screen about sixty times a second, and the page moves its marker there, or hides it on `null`:

```js
// client/main.js
const overlay = Web.createView("fw://resources/treasure/ui/marker.html");
const chest = new Vector3(15200, -3400, 250);

setInterval(() => {
  Web.emit(overlay, "marker:move", Camera.worldToScreen(chest));
}, 16);
```

`Camera.screenToRay(x, y)` goes the other way: it takes a point of the view in the same fractions and returns the world ray through it, as an `origin` just in front of the camera and a unit `dir`, or `null` when there is no view. `Camera.screenToRay(0.5, 0.5)` is the ray through the centre of the view, ready for a [line trace](/guides/world/line-traces/).

## Screenshots

`Camera.takeScreenshot(options)` takes a picture of what the player sees in the world, without the HUD, menus, chat or web pages. `width` is its width in pixels, from 64 to 3840 and 1280 by default. The height follows the shape of the screen, and the picture is never larger than the screen.

The picture is ready when `screenshotTaken` fires, and `Camera.lastScreenshot()` then returns it as a JPEG `data:` URI, for a page's `<img>` or an event to the server:

```js
// client/main.js
Key.bind("f6", () => {
  if (!Camera.takeScreenshot({ width: 960 })) Game.notify("A picture is already being taken.");
});

Events.on("screenshotTaken", (shot) => {
  if (shot.resource !== "journal") return; // another resource's picture
  if (!shot.ok) return console.warn(`no picture: ${shot.error}`);
  if (shot.bytes > 780000) return; // too large for one event
  Events.emitServer("journal:add", JSON.stringify({ image: Camera.lastScreenshot() }));
});
```

| Field | Meaning |
| --- | --- |
| `resource` | The resource that asked. Every resource receives the event, so check that the picture is yours |
| `ok`, `error` | Whether there is a picture, and why not |
| `width`, `height` | Its size in pixels |
| `bytes` | The size of the JPEG |

One picture is taken at a time across all resources, and `takeScreenshot` returns `false` until the last one has finished, or where the player's version of the game cannot take one. Read the picture in the `screenshotTaken` handler: the next one replaces it, and leaving the server clears it. Nothing is written to the player's disk.

An event to the server carries at most 1 MiB, which is a JPEG of about 780 KB, and `emitServer` throws past that. Ask for a smaller `width` if yours are too large. The server should treat the picture as it does [anything a client sends](/guides/core-concepts/authority/).

Taking a picture makes one frame take longer, so take one when the player asks for it and not on a timer. It fails over a loading screen. With the Field Guide open it shows the guide's book, which the game draws in the world.

## The game's own camera

These calls change the game's own camera, not your custom one. Like the custom camera, they belong to the client rather than to your resource, so what you set stays when your resource stops: set it back yourself as it stops. The distance scale also lasts through respawns and travel.

### Distance

`Camera.setDistanceScale(scale)` moves the camera back from the player, or in towards them, as a factor on its usual distance: 2 is twice as far back, 0.5 half as far. It is held between 0.5 and 4 and returns the factor it kept, and a scale of 0 or less throws. The camera eases to the new distance, and walls still pull it in. `Camera.getDistanceScale()` reads the factor back, and 1 restores the game's distance.

It changes the camera the player walks and runs with. Aiming, combat and riding keep the game's own distances.

```js
// client/main.js
// A wider view while the player stands on the lookout.
Events.on("lookout:enter", () => Camera.setDistanceScale(2.5));
Events.on("lookout:leave", () => Camera.setDistanceScale(1));
```

A player in an [animal form](/guides/players/appearance/#animal-forms) larger than a human has their camera moved back for its size without any script, the way the game frames a graphorn when a player rides one. Your factor multiplies the form's, and `getDistanceScale()` reads only yours.

### Field of view

`Camera.setFovOffset(degrees)` widens the game's camera by that many degrees, or narrows it with a negative number, on top of the player's own Field of View option. It is held between -30 and 60 and returns the offset it kept. The player's saved option does not change, and the game's own zooms, such as aiming and sprinting, still play around your offset. `Camera.getFovOffset()` reads it back, and 0 restores the player's view. A custom camera has its own lens instead: see [Lens](#lens).

### View distance

`Camera.setViewDistanceScale(scale)` scales how far the world draws for the player, as a factor on their own View Distance quality setting. It is held between 0.25 and 10 and returns the factor it kept, and `Camera.getViewDistanceScale()` reads it back. It moves the distance at which objects swap to less detail or stop drawing; it does not load any more of the world. 1 restores it.

```js
// client/main.js
// From the top of the tower, the valley should not fade out halfway.
Events.on("tower:top", () => Camera.setViewDistanceScale(3));
Events.on("tower:leave", () => Camera.setViewDistanceScale(1));
```

### First person

`Camera.setFirstPerson(true)` shows the game's camera from the player's eyes, and `Camera.getFirstPerson()` reads it back; it is off by default and returns the setting it kept. The view sits on the eyes and turns about them as a head does, eased so the run cycle does not shake it, and pitches up to 85 degrees up and down. It is still the game's camera, so looking around, aiming and riding a broom work as before.

The player's own head and hair are hidden for them alone, and still cast their shadow; a hood or hat loses the part on the head. A custom camera shows them again. The game has no first-person animations, so the body still turns towards where it walks.

```js
// client/main.js
Key.bind("f4", () => Camera.setFirstPerson(!Camera.getFirstPerson()));
```

### On a broom

On a broom the game's camera follows the broom's pitch, ignores the mouse moving up and down, and shows no crosshair. `Camera.setBroomFreeLook(true)` lets the player look up and down while riding, and `Camera.setBroomCrosshair(true)` marks the centre of the view. Both are off by default; [Aiming from a broom](/guides/mounts-and-races/brooms-and-mounts/#aiming-from-a-broom) covers them and casting at the crosshair.

## Where to go next

- [HUD, prompts and nametags](/guides/user-interface/hud-and-nametags/#hiding-the-hud) for hiding the HUD during a cutscene.
- [Post-processing](/guides/camera-and-sound/post-processing/) for grading the view while it plays.
- [Audio](/guides/camera-and-sound/audio/) for the sound that goes with it.
