# Northwind Office

A small playable top-down 2D office. Walk around, use the computers, grab a
coffee, slip into the meeting room — and bring friends.

Plain HTML5 canvas + vanilla JavaScript. No build step, no npm dependencies.

## Run it

Double-click **`start.bat`** (Windows), or from a terminal:

```bash
node server/server.js
```

Then open <http://localhost:8123>.

The server prints your local and network addresses on startup.

> Opening `index.html` directly will not work — the game uses ES modules and a
> WebSocket, so it needs the server.

## Playing with other people

The server you just started is the game server. One person hosts, everyone else joins.

**Host**
1. On your machine, open the game and choose **Host Game**.
2. The lobby shows one or more addresses like `http://192.168.1.42:8123`.
3. Send that link to the people you want to play with.
4. When everyone is in the player list, press **Start Game**.

**Join**
1. Open the host's link in your browser (or open your own copy of the game).
2. Choose **Join Game** and type the host address — `192.168.1.42:8123`.
3. Wait in the lobby until the host starts.

Everyone appears in the office with their own shirt colour and a name tag.
Positions, the meeting-room door and player count stay in sync.

Notes:
- Windows may ask to allow Node.js through the firewall the first time — allow it
  on **Private networks** or other machines won't be able to connect.
- Both machines need to be on the same network (LAN / VPN).
- If the host leaves, one of the remaining players is promoted automatically and
  the game keeps running.
- Up to 8 people per office.

## In-game PC (desktop)

Sit at any desk computer and press **E** (or double-clicking the desk prompt will sit you) to open a small in-game computer.

- **Mouse** works like a real desktop: double-click icons to open apps, drag windows by the title bar, minimize/maximize/close, use the Start menu and taskbar.
- Apps included: **My Documents** (open text files in Notepad), **Mail**, **Terminal** (try `help`, `joke`, `matrix`), **Internet** (office intranet), and **About This PC**.
- Press **E** or **Esc** to leave the computer (or use Start ? Leave desk). Moving with WASD also stands you up.

## Voice chat

Voice is **proximity based**: you hear people near you clearly, they fade out as
they walk away, and they get muffled the further they are. Stereo panning
follows their position on screen.

- **Hold `V`** to talk (push-to-talk). Release to mute.
- The badge under the player count shows the mic state.
- A small green sound indicator appears over anyone who is talking.

Browsers only allow microphone access on secure origins, so voice needs the
**https** address. The host lobby lists them with a green `voice` tag:

```
http://192.168.1.42:8123    play, no voice
https://192.168.1.42:8443   play + voice
```

Open the https link and accept the certificate warning once (it is a self-signed
certificate generated automatically on first run into `cert.pfx`). After that
the browser will ask for microphone permission — allow it.

If the mic is blocked or you use the plain http link, voice still works in
**listen-only** mode: you hear everyone else, you just can't talk.

## Controls

| Key | Action |
| --- | --- |
| `W` `A` `S` `D` / arrows | walk |
| hold `Shift` | run |
| mouse wheel | zoom in / out |
| `E` | interact with whatever is highlighted |
| `Esc` | pause menu |

## Sitting

Press `E` on any seat to sit down — office chairs at their desks, the meeting
room chairs, the sofa, the armchair and the stools. Press `E` again (or any
movement key) to stand up. Sitting at a desk or in the meeting turns you to face
the table, and other players see you sitting.

## Your character

Before you clock in, hit **Customise character** on the main menu. The preview
updates live, and your look is saved locally and shared with everyone you play
with.

- **Skin** — 6 tones
- **Build** — slim / regular / broad
- **Hair** — short, fade, buzz, curly, long, bun, bald, in 8 colours
- **Outfit** — 12 shirt colours, t-shirt / button-up / hoodie, 6 trouser colours
- **Extras** — glasses, headphones, cap, beanie, lanyard

The character turns properly in all directions, walks and runs with a real
stride, leans into a sprint, kicks up dust and blinks while idle.

## What's in the office

- **Open workspace** — 12 desks back to back, chairs, monitors, keyboards, mugs,
  papers, phones, plants, water bottles, photos.
- **Meeting room** (top right) — glass partition with a sliding door that opens
  as you approach, conference table, six chairs, wall TV, whiteboard.
- **Break area / kitchen** (bottom right) — quartz counters, espresso machine
  (with steam), sink, microwave, fridge, water cooler, vending machine, fruit
  table with stools.
- **Lounge** (bottom left) — rug, sofa, armchair, coffee table, printer, cabinets.
- **Reception** — glass entrance doors and mat (locked, it's Monday).

Focus and Hydration meters slowly drain — coffee and water top them up.

## Files

```
office-game/
  start.bat          Windows launcher
  index.html         markup, HUD and menus
  style.css          HUD, menu, toasts
  server/server.js   static file server + WebSocket game server
  js/office.js       layout data (furniture, colliders, interactables)
  js/art.js          all drawing: floors, walls, furniture, player
  js/main.js         game loop, camera, input, collision, net glue
  js/menu.js         menu / lobby / pause UI
  js/net.js          WebSocket client
  js/palette.js      player shirt colours
  js/util.js         small maths / canvas helpers
```

Everything is drawn procedurally — there are no image assets.


## Play online (GitHub Pages)

Static/single-player demo: https://elouardighi.github.io/office-game/

> Multiplayer/voice/server-authoritative sim require running the Node server locally (`node server/server.js`). On GitHub Pages, use **Single Player**.

## Public multiplayer (free hosting)

GitHub Pages is static-only. To make Host/Join work publicly, deploy the Node server:

### Render (free)
1. Push this repo to GitHub (already done).
2. On Render, create a **Web Service** from this repo.
3. Build command: `npm install --ignore-scripts || true`
4. Start command: `node server/server.js`
5. Open the Render URL and use **Host Game**.

Or use the Render blueprint: https://render.com/deploy?repo=https://github.com/elouardighi/office-game

> Note: free instances may sleep when idle; first load can take ~30-60s.
