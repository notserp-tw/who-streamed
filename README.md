# Who Streamed?

A neon pixel-art party game. Everyone joins a room on their own phone, connects Spotify (or picks a few songs), and each round plays one song from somebody's listening history. Vote for whose it is before the timer runs out.

- Room codes and invite links, up to 12 players
- Pixel-art avatar builder with 12 slots: skin (12), hairstyles (25), hair colour (16), eyes (14), mouth (13), face details like beards, freckles, scars and face paint (14), headwear and accessories (25), outfits (18), outfit colour (16), accent colour (16), animated effects like sparkles, flames, glitch and code rain (19), and backdrops including patterned ones (16)
- 22 achievements that unlock 45 of those items: win games, go unguessed, guess fast, spot the fake, host a full game, play late at night and more. Progress is saved in each player's browser, so clearing site data or switching devices starts it over
- Cyberpunk DJ look: animated pixel city with rain, CRT scanlines, VHS round intros, DJ deck song card, 8-bit sound effects (mute button top right)
- Two modes, picked by the host in the lobby:
  - **Classic**: 5 round types (Who Streamed It?, On Repeat, Guilty Pleasure, Shared Taste, Two Tracks and a Lie)
  - **Impostor**: Real or Decoy? (decoy songs by artists people in the room listen to; claim your own songs, call out decoys), Impostor (one player is secretly told to fake ownership while the real owner hides), and Find Yours (everyone gets a private lineup and has to find their own song)
- Songs start playing automatically (Spotify's embed controller). The host can choose to play music on everyone's device or only on the host's device for in-person parties; each player also has a MUSIC on/off toggle. Safari blocks autoplay until you tap, so a "Tap to play" button appears when needed
- Timed voting with live "who's voted" status, speed bonus, ghost bonus for the owner if nobody guesses them
- Private swaps: when your song comes up, only you get a few seconds to swap it out (2 per game)
- Reveal screen, live scoreboard, word reactions, final podium with awards
- Three ways to bring songs: Spotify login (5 allowlisted accounts), a link to any public playlist (no login, no limit), or picking songs by hand
- Hidden songs never leave the player's phone; the server only stores what each player chose to share

## What you need

- Node.js 18 or newer
- A Spotify developer app (free): https://developer.spotify.com/dashboard

## 1. Spotify app setup

1. Create an app and tick **Web API**.
2. Under **Redirect URIs**, add every address you'll play from, each ending in `/`:
   - `http://127.0.0.1:8888/` for testing on your own computer
   - `https://YOUR-APP.onrender.com/` (or wherever you deploy)
3. Under **User Management**, add the Spotify email of every player who will log in with Spotify. Spotify's Development Mode allows 5 accounts. Everyone else can join with "Pick songs".
4. Copy the **Client ID** and **Client secret**.

The secret is optional but recommended: it powers playlist links and song search for players who can't log in, and the "Add a bot" button. It stays on the server and is never sent to players.

## 2. Run it locally

```bash
npm install
# macOS / Linux
SPOTIFY_CLIENT_ID=your_id SPOTIFY_CLIENT_SECRET=your_secret npm start
# Windows PowerShell
$env:SPOTIFY_CLIENT_ID="your_id"; $env:SPOTIFY_CLIENT_SECRET="your_secret"; npm start
```

Open **http://127.0.0.1:8888/**. Use `127.0.0.1`, not `localhost`: Spotify rejects `localhost` redirects.
To try multiplayer alone, open a few browser windows (or one normal + one private window) and join the same room code.

## 3. Put it online (Render, free tier)

This repo includes a `render.yaml` Blueprint, so Render reads the settings for you.

1. On https://render.com, choose **New → Blueprint** and pick this repo.
2. Render asks for `SPOTIFY_CLIENT_ID` and `SPOTIFY_CLIENT_SECRET`. Paste them in and deploy.
3. When it's live, copy your address (like `https://who-streamed.onrender.com`) and add it, ending in `/`, to your Spotify app's Redirect URIs.
4. Share the link. Friends open it, enter the room code (or use your invite link), and play.

Any host that runs Node and supports WebSockets works the same way (Railway, Fly.io, a VPS). Free Render instances sleep when idle, so the first visit after a while takes a bit to wake up, and rooms live in memory, so a restart ends games in progress.

## How it's built

- `server.js`: static file server + WebSocket game server. Rooms, round picking, timers, scoring and awards all run here, so players can't see whose song is whose before the reveal.
- `public/app.js`: the client. Spotify login (PKCE) runs in each player's own browser; the access token never reaches the server.
- `public/avatar.js`: the pixel avatar engine.
- `public/bg.js`: the animated pixel city background (static if the device has reduced motion turned on).
- `public/style.css`: all styling.

## Limits worth knowing

- Spotify Development Mode: the app owner needs Spotify Premium, and only 5 allowlisted accounts can log in. Wider access needs Spotify's extended quota, which they currently reserve for large apps.
- The song player is Spotify's embed. Players signed into Spotify in that browser hear the full track; others get a 30-second preview.
