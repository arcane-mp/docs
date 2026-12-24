---
title: Use an AI assistant
description: Give an AI assistant one link to the whole documentation, install it as a skill, and check the code it writes.
sidebar:
  order: 115
---

An AI assistant that writes from memory can mix up versions and invent calls. Give it the current documentation instead. This site builds an index for assistants from the same guides and declarations you read, so it changes with them.

## Give it the link

Paste this into your assistant, with your request after it:

```text
Read https://docs.arcane.mp/ai/ and follow it to help me with ArcaneMP.
```

[That page](/ai/) lists every guide with what it covers, and every global of the server and client APIs on a page of its own. The assistant opens the ones it needs, so it has to be able to read web pages.

## Install it as a skill

Some coding assistants load skills: a folder with a `SKILL.md` file that they open when a task matches it. Save `https://docs.arcane.mp/ai/SKILL.md` as `arcanemp-scripting/SKILL.md` in your assistant's skills folder. The skill holds no copy of the documentation. It sends the assistant to the index, so you do not have to update it.

## Check what it writes

An assistant can still get a call wrong. Set up [type checking](/guides/getting-started/typescript/), which works in plain JavaScript too, and have the assistant fix what it reports. Then read how the code handles what clients send against [Authority](/guides/core-concepts/authority/) before you run it on a public server.
