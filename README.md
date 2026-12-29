# Agent Office

[![test](https://github.com/yash-vrdhan/agent-office/actions/workflows/test.yml/badge.svg)](https://github.com/yash-vrdhan/agent-office/actions/workflows/test.yml)

**Your Claude Code agents, as tiny block people with jobs and opinions.** Every session gets a character, a desk and a personality. See who's working, who's napping and who needs you, then click one to jump into that chat.

![The office, seen from a moving camera](docs/office.gif)

## Start it

Works on **macOS, Windows and Linux**. You need [Node.js 20+](https://nodejs.org), [Git](https://git-scm.com) and Claude Code. Then run:

```bash
npx github:yash-vrdhan/agent-office
```

Your browser opens on the office. That's the whole setup: no account, no API key, no changes to your Claude settings. Press Ctrl+C in the terminal to close it.

**Just looking?** Add `/?demo` to the address for an office full of made-up agents.

**No Git?** On the GitHub page choose **Code → Download ZIP**, unzip it, and run `node server.mjs` inside the folder.

## Who's doing what

| You see | The agent is |
|---|---|
| Reading at the bookshelf | Reading or searching files |
| Typing at their desk | Editing files |
| Working the furnace, chimney smoking | Running a command |
| Spinning the globe | Searching the web, using a browser or connector |
| Behind the film camera | Editing video |
| Small floating cubes nearby | Sending out subagents |
| Waving a blue flag | Finished since you last opened the chat |
| Face down, smoking | Stopped by an error |
| Asleep on the desk | Resting |
| **On a crate in a beam of light** | **Waiting for you** |

Each project gets its own room. The sky follows your real time of day.

![The office at night](docs/night.png)

## Getting around

Drag to look around, scroll to zoom, double-click the background to reset. Hover over someone to hear them out, click to open their chat. **2D view** switches to a flat pixel version.

## Meet the cast

A hot-blooded hero, a prickly ace, a drowsy genius, a self-declared dark lord, an impeccable butler, a chaos gremlin, a wandering swordmaster, a bug-brewing witch, an unstoppable idol and an unpaid robot intern. A session keeps its character for good. Their lines are templates in `public/cast.js`, so you can write your own.

## Is it private?

Yes. It only reads files Claude already keeps on your computer, only answers to your own computer, and sends nothing anywhere. The page shows chat titles, file names, searches and short task descriptions, so check your screen before sharing it. `/?demo` is safe to show anyone.

## Good to know

- Clicking opens chats in the Claude desktop app. For terminal sessions it copies a `claude --resume` command instead.
- It reads Claude Code's internal files, which aren't a public interface. A Claude update may need a fix here.
- Opening a chat in the real Claude app has been tried on macOS. On Windows and Linux only the link itself is tested, with a stand-in app. If it misbehaves for you, please open an issue.
- Cloud sessions and other computers don't show up.
- `--no-open` starts it without opening the browser. The `PORT` environment variable changes the port, and `CLAUDE_CONFIG_DIR` is respected.
- It writes one file, `~/.agent-office/cast.json`, to remember who plays whom. Delete it to recast everyone.

## For tinkerers

```bash
git clone https://github.com/yash-vrdhan/agent-office
cd agent-office
npm start
```

`npm test` runs the tests. `lib/` reads Claude's files, `public/world3d.js` builds the scene, `public/people3d.js` the characters, and `public/voxel.js` is the small WebGL renderer underneath.

## Credits

All art is drawn by code, with no image files, 3D library or other dependencies. An independent fan project, not made by Anthropic. [Pixel Agents](https://github.com/pixel-agents-hq/pixel-agents) explored this idea earlier and is worth a look. MIT license.
