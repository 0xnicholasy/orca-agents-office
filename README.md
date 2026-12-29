# Agents Office

An [Orca](https://www.onorca.dev) plugin that shows your running chats as people in a pixel-art office, in the right
sidebar. There is nothing else to install.

![The office with the list of chats below it](media/cover.png)

## Install

1. In Orca, open **Settings → Plugins**.
2. If the community catalog is not added yet, choose **Add marketplace** with URL
   `https://github.com/stablyai/orca-community-plugins.git` and ref `main`.
3. Search for **Agents Office** and choose **Install**.

From a terminal: `orca plugin install 0xnicholasy/orca-agents-office`.

Orca shows the access the plugin asks for before it installs (see [Access](#access)).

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

The office fits your side panel: rooms lie on both sides of a hall, and it is drawn smaller when there are more of them.
Each workspace has its own rug, and its room grows with the number of people in it. Point at somebody to see their
name. Name plates of subagents are colored by model. A chat's own plate is grey, because
Orca does not say which model it runs on.

## Things to notice

- Somebody who needs you says "Psst!" at reception until you answer.
- A chat that finishes gets confetti. One whose result you have not read for half an hour falls asleep in the kitchen.
- The cat likes the desk of whoever has been working the longest.
- The whiteboard in the Conference room counts what got finished while you watched.

## Controls

- Click a person or a row in the list to select them, then choose **Open chat**. Double-clicking a person opens the
  chat at once.
- `W` `A` `S` `D` or the arrow keys walk. Clicking the floor walks there. `[` and `]` go to the next room.
- `E` uses what is next to you: a person, the cat, the coffee machine, the sofa, the water cooler, the whiteboard or
  the servers.
- `R`, or the footprints button, lets you wander: you stroll from room to room by yourself, sit on the sofa, get a
  coffee or stroke the cat. Walk with the keys or a click to take over; you wander on a few seconds later.
- `Z`, or the magnifier button, shows a part of it larger. Drag to look around there.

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
