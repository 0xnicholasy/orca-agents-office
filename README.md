# Agents Office

An [Orca](https://www.onorca.dev) plugin that shows your running chats as people in a pixel-art office, in the right
sidebar. It is the Orca version of the agents-office mod for Claude Code, and it does not need that mod.

![The office with the list of chats below it](media/screenshot.png)

## Who is where

Every workspace with a running chat gets its own room. Chats and their subagents move as they work:

| What they are doing | Where they are |
| --- | --- |
| Reading or editing files, or thinking | At a desk in their workspace's room |
| Running commands | Test Lab |
| Searching the web | Booths |
| Talking to subagents | Conference |
| Waiting for your answer | Reception |
| Finished or stopped | Reception for a few seconds, then the kitchen |

A finished chat leaves a minute after it finished if you have read it. An unread one stays for up to a day.

Name plates of subagents are colored by model. Orca does not say which model a chat itself runs on, so those are grey.

## Controls

- Click a person or a row in the list to select them, then choose **Open chat**. Double-clicking a person opens the
  chat at once.
- `W` `A` `S` `D` or the arrow keys walk. Clicking the floor walks there. `[` and `]` go to the next room.
- `E` uses what is next to you: a person, the cat, the coffee machine, the sofa, the water cooler, the whiteboard or
  the servers.
- Drag to look around.

With reduced motion on, people appear where they are going instead of walking.

## Access

- **Workspaces and agents (read)**: to know who is working, and where.
- **Workspaces (write)**: to open a chat's workspace when you ask for it.
- **Its own code**: the worker lists agents through the client that ships with Orca's command-line tool. Orca does not
  document that client. If it stops working, the plugin runs `orca worktree ps` instead, at most every 15 seconds.

The panel asks every 2 seconds while it is visible and stops when it is hidden. Nothing leaves your computer.

## Development

```sh
npm install
npm run build     # writes panel/, which is committed
npm run preview   # the panel on invented agents, in a browser
npm run types
npm test
```

`src/ui/` is shared with the other Orca plugins. Change it in all of them.
