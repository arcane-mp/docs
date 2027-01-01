---
title: Debugging
description: Where console output and errors go on the server and the client, what each kind of error does to a resource, how to show the engine's stat pages and read or set its console variables, how a client script keeps values on the player's PC and copies text to their clipboard, and what to attach to a bug report.
sidebar:
  order: 130
---

The release server and client have no debugger to attach to resource scripts, so you debug with what your scripts log and what the runtime logs about them. This page covers where that output goes on each side and how to read it.

## Where output goes

| | Server | Client |
| --- | --- | --- |
| While it runs | The server console | Nowhere: release clients have no in-game console |
| On disk | `logs/hogwarts-mp.log` in the server's directory | `logs/ArcaneMP.log` in the client's directory, beside `ArcaneMPLauncher.exe` |

Every line a resource writes is prefixed with the resource's name:

```text
[12:34:56] [info] [Scripting] [my-gamemode] round started
```

Both files rotate at 10 MB and keep the ten files before it, as `hogwarts-mp.1.log` and so on. On the server, the few lines written before it has read its configuration go to `logs/framework.log` instead.

To follow the client log while you play, keep it open in an editor that reloads changed files, or tail it from PowerShell:

```powershell
Get-Content .\logs\ArcaneMP.log -Wait -Tail 50
```

## What `console` prints

`console` has `log`, `info`, `warn`, `error` and `debug`. There is no `console.table`, `console.trace` or `console.time`, and calling one throws. Arguments are joined with spaces and `%s`-style placeholders are not filled in.

Values are printed differently from a browser or Node.js:

| Value | Printed as |
| --- | --- |
| Object | Its JSON, or `[Object]` when it cannot be serialized, such as a circular structure |
| Array | `[Array(3)]`, its length only |
| Function | `[Function]` |
| `Error` | `{}`, because its message and stack are not serialized |

So log an array as JSON, and log an error's stack rather than the error:

```js
console.log("players", JSON.stringify(PlayerManager.getAll().map((player) => player.nickname)));

try {
  startRound();
} catch (error) {
  console.error("startRound failed:", error instanceof Error ? error.stack : String(error));
}
```

## What an error does to a resource

| Where the error is thrown | What is logged | What happens next |
| --- | --- | --- |
| While the resource's scripts first run: a syntax error or a throw at the top level | A line starting `Failed to start` with the error | The resource does not start. |
| Inside an event handler | `[my-gamemode] Event 'playerConnected' handler error:` and the stack | The resource keeps running. |
| Server: inside a timer or other callback, or a promise rejection nothing handles | `[my-gamemode] Runtime error: [uncaughtException]` or `[unhandledRejection]`, and the stack | The server applies the manifest's `errorBehavior`. |
| Client: inside a timer callback | `Timer callback error:` and the stack, without the resource's name | The resource keeps running. |
| Client: a promise rejection nothing handles | `Unhandled promise rejection:` and the rejected value, with no stack or resource name | The resource keeps running. |

`errorBehavior` applies on the server only. Because the client logs an unhandled rejection without saying where it came from, catch errors in asynchronous client code yourself and log them with enough context to find them.

When a reload with `ensure` or `restart` fails, the console still echoes the resource's name. See [When a reload fails](/guides/getting-started/local-server/#when-a-reload-fails).

## Errors on players' machines

Nothing reports a client script error to the server. During development you can read your own client log, but to hear about errors on players' machines a resource has to send them itself. Treat what arrives as untrusted text: log it, and never act on it.

```js
// client/main.js
function report(where, error) {
  const text = error instanceof Error ? String(error.stack) : String(error);
  console.error(where, text);
  Events.emitServer("my-gamemode:clientError", { where, text: text.slice(0, 2000) });
}
```

```js
// server/main.js
Events.onClient("my-gamemode:clientError", (player, payload) => {
  if (!payload || typeof payload.where !== "string" || typeof payload.text !== "string") return;
  console.warn(`client error from ${player.nickname} in ${payload.where}: ${payload.text.slice(0, 2000)}`);
});
```

Rate-limit a reporter like this before shipping it, since any client can send it as often as it likes.

## Web views

Web views have no developer tools window. The console output of a page goes to the client log as `[Web/JS]` lines with the source file and line, and the resource that owns the view receives it as the `browserConsoleMessage` event:

```js
// client/main.js
Events.on("browserConsoleMessage", (event) => {
  if (event.severity === "error") console.error(`page error at ${event.source}:${event.line}: ${event.message}`);
});
```

## Stuck controls

A client script that stops while it holds the player's controls, for example after an error or a reload in the middle of a scripted scene, can leave input locked or a menu that will not open. Press **Ctrl+Shift+F10** to release every control lock and clear a stuck menu.

## Engine stats and console variables

Release clients have no console to type the engine's commands into, but a client script can run a few of them.

`Game.showStat(page)` toggles one of the engine's on-screen stat pages for the local player, as the console's `stat` command does: `"fps"`, `"unit"` or `"unitgraph"`. A second call hides it again, and any page left on hides when the session ends. It returns `false` when there is no player controller yet, and throws a `RangeError` for any other page.

```js
// client/main.js
// F8 shows and hides the frame rate while you test.
Key.bind("f8", () => Game.showStat("fps"));
```

`Game.getConsoleVariable(name)` reads a numeric console variable of the client, such as `"r.ScreenPercentage"`. An unknown name reads `0`, and the call returns `null` when the engine cannot be asked.

`Game.setConsoleVariable(name, value)` sets one of a fixed list of rendering variables: `t.MaxFPS`, `r.ScreenPercentage`, `r.MotionBlurQuality`, `r.DepthOfFieldQuality`, `r.BloomQuality`, `r.SceneColorFringeQuality`, `foliage.DensityScale` and `grass.DensityScale`. It throws a `RangeError` on any other name, and returns `false` when the command could not run. The value the session found is put back when it ends, so the player's own settings outlive your server.

```js
// client/main.js
const before = Game.getConsoleVariable("r.MotionBlurQuality");
if (Game.setConsoleVariable("r.MotionBlurQuality", 0)) console.log(`motion blur off, was ${before}`);
```

## Measuring the frame rate

`Frames.getStats()` tells a client script how well the game ran over the last 5 seconds: `fps` is the average frame rate, `longestMs` the longest frame in milliseconds, and `slowFrames` how many frames took longer than 50 ms. Use it to find the places, crowds or objects that slow players down:

```js
// client/main.js
setInterval(() => {
  const { fps, longestMs, slowFrames } = Frames.getStats();
  const pos = LocalPlayer.getPosition();
  if (!pos || fps === 0 || slowFrames < 5) return;
  console.log(`${Math.round(fps)} fps, longest ${Math.round(longestMs)} ms at ${Math.round(pos.x)}, ${Math.round(pos.y)}`);
}, 5000);
```

All three read 0 until the first frame of the session. A loading screen can count as one long frame.

## Keeping values on the player's PC

A client script can keep strings on the player's PC between sessions. `Game.setStored(key, value)` keeps a value, `Game.getStored(key)` reads it back, from an earlier session too, or returns `null`, `Game.removeStored(key)` drops one and returns `false` when there was none, and `Game.storedKeys()` lists your keys.

What you keep belongs to your resource on this server: one file per server and resource, up to 1 MiB. A key is 1 to 256 bytes and a value up to 65536 bytes, so `JSON.stringify` anything that is not a string. `setStored` returns `false` when the player is not connected or the write failed, and throws a `RangeError` past these limits.

```js
// client/main.js
const saved = Game.getStored("panel");
const panel = saved ? JSON.parse(saved) : { x: 40, y: 40, collapsed: false };

function savePanel() {
  Game.setStored("panel", JSON.stringify(panel));
}
```

The file sits on the player's PC, where they can read and change it. Keep choices there, such as where a panel sits, and never anything the server has to trust: that belongs in the server's own store, as [Persisting state](/guides/getting-started/first-resource/#persisting-state) describes.

## Copying to the clipboard

`Game.setClipboard(text)` puts plain text on the player's clipboard, replacing what was there, for something they will paste elsewhere, such as coordinates or an invite code. The text is up to 65536 characters. It returns `false` when the clipboard could not be written: another program holds it open, or there is no game window yet.

```js
// client/main.js
Key.bind("f7", () => {
  const pos = LocalPlayer.getPosition();
  if (pos && Game.setClipboard(`${Math.round(pos.x)}, ${Math.round(pos.y)}, ${Math.round(pos.z)}`)) {
    Game.notify("Position copied.");
  }
});
```

## What to attach to a bug report

- From the server: `logs/hogwarts-mp.log`, and `logs/framework.log` if the server failed while starting up.
- From the client: `logs/ArcaneMP.log` and `logs/cef.log` from the client's directory.

Remove tokens, passwords, database URLs and players' addresses before sharing a log.

## Where to go next

- [Run a local server](/guides/getting-started/local-server/) for reloading a resource while the server keeps running.
- [Events](/guides/core-concepts/events/) for the client/server bridge and what to trust.
