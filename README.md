# deepskyone

A browser extension for [Bluesky](https://bsky.app): a PS1-style deep-sea dive behind your feed. A research ship swings a bathysphere out over its stern on an A-frame and lowers it into the sea on a cable. Down it goes through the colours of the water: turquoise, cobalt, the violet of the twilight zone, then the dark. When the daylight runs out the sphere's lamps come on, and which lamp you use decides what you find. Posts from the people you follow swim up as glowing animals in the colour of their profile picture: click one to read it.

A sibling of [skytreeone](https://github.com/TechyBen/tbsky) (a forest behind Bluesky where posts are birds), [fightskyone](https://github.com/TechyBen/fightskyone) (a sky with jets) and [cathodeskyone](https://github.com/TechyBen/cathodeskyone), from a long way down.

![Over the side: the A-frame swings the sphere out over the stern](docs/launch.png)

![The sunlit shallows from outside the sphere, a turtle and a sunfish](docs/sunlit.png)

![Red light at 850 m: jellies and an octopus that never see it, an anglerfish's lure](docs/red-light.png)

![IR vision at the vent field: a black smoker white-hot, its plume rising](docs/vents-ir.png)

**[Try it in your browser](https://techyben.github.io/deepskyone/)**: the dive on its own, with made-up demo posts (they say so). Nothing to install and no sign-in; it keeps its log in that page's own storage. Click to go over the side, S to go down.

## Install (unpacked)

In Chrome or Edge, open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and pick the `ext` folder. Open bsky.app. There's no build step.

skytreeone, fightskyone and deepskyone each put a scene behind the page, so keep one of them switched on at a time.

**Example dive** in the popup opens the whole thing in its own tab with made-up demo posts, no feed needed.

## Diving

Click the little sphere button at the bottom right of bsky.app (or **Dive** in the popup). On deck, click or press Space to go over the side.

| | |
|---|---|
| S / W, mouse wheel | Winch: S pays out (down), W hauls in (up), in steps. Shift+S full speed down, Shift+W full speed up |
| E (or X) | Winch stop: the brake holds you where you are within a second or two, even from full speed |
| Mouse | Look round: the view and the lamps follow the cursor. Hold it at the edge to keep turning |
| A / D | Thrusters: turn the sphere |
| 1 2 3 4 5, 0 | Lamps: halogen, LED, red, UV, IR vision, off. A lamp's key again turns it off. F steps to the next (Shift+F back), L toggles off |
| Click an animal | Spot it (something new: keep it in view a moment), or look closer at one you know, or read the post |
| V | Through the dome, or outside the sphere |
| Space | Strong sonar ping (then 4 s to recharge) |
| J (or Tab) | The specimen log (click a found animal to see it in the viewer; reset stats or creatures at the bottom) |
| Q | The specimen viewer: everything you've found, turning in a tank of its own water |
| Enter | Open the post's thread on Bluesky |
| C, Esc | Close the card; Esc again goes back to your feed |
| N | A new dive somewhere else |

The winch stops you a few metres off the bottom. Haul all the way back up and you're on deck again, at a new site.

## The lamps

Each lamp shows the sea differently, and animals react to them:

- **Halogen**: warm and wide; takes a moment to come up. Most animals don't mind it much.
- **LED floods**: cold white, bright and far. Shy animals flee it.
- **Red**: most deep-sea eyes can't see red light, so shy animals stay put. But water eats red within a few metres, so you have to be close.
- **UV**: hardly lights anything, but fluorescent animals (and tube-worm plumes, bones and bacterial mats) glow back in their own colours. Some animals are invisible without it.
- **IR vision**: nothing down here can see it, and neither can you, so the view switches to green night vision: short range, and warm things (vent chimneys, whales) glow white.
- **Off**: only the animals' own light. Some only put on their light show in the dark, and the plankton sparkles when you stir the water.

## Finding animals

32 species, from moon jellies and sardines in the sunlight zone to hadal snailfish at 8 km, each with a depth range, a rarity (common, uncommon, rare, very rare, legendary) and a light it shows best in: `any`, `dark`, `red`, `uv`, `white` (comb jellies' rainbows) or `ir`. To log something new, click it: a *Spotting* bar fills while you keep it in view and lit the right way, then its card opens and it's in your log. Lose it from view for a few seconds and it gets away. Animals you already know just show their card. Nothing is logged unless you click it, and unknown animals have no name tag until you do. What turns up leans towards what your current lamp suits, so switching lamps changes what you find. Legendary animals come along hardly ever. The log (J) shows what you haven't found yet, with its depth and a hint at the light it needs.

**The specimen viewer** (Q) shows what you've found, one at a time, turning slowly in a tank lit by the sphere's lamps. The tank's water is the colour of the depth the animal lives at, with that depth's daylight, and the lamp it shows best in is starred and comes on first, so you can switch to UV or IR and see what it looks like there. Drag to turn it, wheel to zoom, up/down for the next one, 0–5 for the lamps. Below the animals it lists the sites you've dived and the deepest you got at each.

**Starting over.** At the bottom of the log, *Reset stats* sets every seen count back to 1 and clears the dive records; *Reset creatures* forgets everything you've found. Each asks once more before it acts.

**The sonar** (bottom right) is heading-up: the top is always the way you're looking, so as you turn the sphere the picture turns round you, and the N on the rim shows where north has gone. It shows only what a ping finds. A ping is a ring running out from the middle. As it passes animals and the canyon walls they light up where they were, then fade. The music sends a soft ping each bar (by the clock if the sound is off). Space sends a strong one that's brighter and lasts longer, then recharges (the amber arc).

Small animals are drawn bigger than life (up to four times) so they're more than a speck through the window, and the water's colours are pushed a little past nature in the twilight zone. Rule of cool.

The dive sites: a continental shelf (180 m), a submarine canyon (1,350 m), a hydrothermal vent field (2,400 m: black smokers, tube worms, yeti crabs), an abyssal plain with a whale fall (3,900 m), an abyssal plain (4,800 m) and a hadal trench (10,900 m). Each dive picks a site and a time of day (morning, noon, sunset, overcast).

**The canyon.** Every dive goes down beside a canyon wall that steps down in ledges, one for each level of the sea, so you pass them all in turn:
- the shelf edge (about 105 m): sand, sponges and sea fans in the last of the sun
- the sponge slope (430 m): glass sponges
- the coral ledge (880 m): white cold-water reef and pink bubblegum coral
- the sea pen meadow (1,650 m): sea pens and bamboo coral that glow with the lamps off
- the sea lily benches (2,750 m and 6,300 m): crinoids on stalks
- the abyssal bench (4,150 m): manganese nodules
- the hadal step (8,700 m): bare ooze

Look out across the canyon (turn with A/D) and the ledge you're level with stretches away as a floor, with the next cliff rising at its back. As you near each ledge the sphere drifts out over it and past its edge, and the winch eases to 8 m/s so you get a look (bottom-dwelling animals live on the ledges too). Then you sink down the next cliff face. The submarine canyon, the vent field and the trench have a wall behind you as well. The abyssal plains have only the stepped side, opening onto the plain at the bottom. The shallow shelf has a single sunlit drop-off.

## The look

- **Water**: the colour by depth is a hand-tuned gradient. The daylight on things is modelled as six light bands (red to blue) that each fade with their own falloff, so red goes first and blue last, which is also why lamp light turns blue-green with distance: it's absorbed per colour channel on its way out and back.
- **Surface**: from below, Snell's window: a bright rippling disc of sky straight overhead, the ship's hull dark in it. Light shafts while there's daylight left.
- **Lamps**: spot cones with soft volumetric beams; marine snow streaks through them.
- **Dome view**: the sphere's window, with its steel rim and bolts, a little barrel distortion and colour fringing at the edge of the glass.
- **PS1 kit** (as in the siblings): low-res render target, vertex snapping, screen-door transparency, ordered-dither colour quantising, nearest-neighbour upscale. Plus a soft bloom for anything that glows.

## Music

Generated live with Web Audio, no samples. It's a *spectral score*: the music is made of the same light as the picture.

- The pad is six voices, one per light band, stacked as one big chord (red on top, blue at the bottom). Each voice is as loud as its band's daylight at your depth, so the music loses its top as the water loses its red, then orange, yellow, green... until nothing's left.
- The rhythm is sunlight too: the hats go with the red, the kick and the arpeggio with the orange and yellow. By the twilight zone they've gone.
- Past the light, the **sonar** keeps time: a ping every bar, and its echo comes back after the real round trip to the seabed (sound at 1,500 m/s). You hear the bottom coming as the echo slides in towards the ping.
- Then **the animals are the music**. Everything glowing or lit nearby plays its own instrument and rhythm (glass bells for jellies, rippling harps for comb jellies, a heartbeat pulse for the anglerfish's lure, descending chimes running down a siphonophore, whale moans, sperm whale clicks, a choir for the legends), and flashes its light on its own notes. Posts play a marimba, each author on their own note.
- The harmony darkens with depth through the modes (Lydian on deck down to Locrian in the trenches), the tempo slows from 88 to 48, and a drone comes up below 300 m that sags in pitch under trench pressure.
- Your lamp changes the mix: off opens the reverb; red hushes everything; UV plays each note again a fourth lower (a Stokes shift: fluorescence gives light back at a longer wavelength); IR goes thermal, band-limited over a heartbeat.
- New finds play a stinger by rarity; a legendary one lifts the key for a while.

Under it: the sea, wind and gulls on deck, the winch, the splash, bubbles, the hull creaking and groaning more the deeper you go, the scrubber fan and each lamp's hum. Sound only plays while diving, after a click or a key.

## Settings (toolbar popup)

| Setting | Default | |
|---|---|---|
| Sea behind Bluesky | on | Switching off restores Bluesky exactly |
| Posts as glowing animals | on | |
| Whose follows | blank | Blank uses the account signed in to bsky.app |
| Sound while diving | on | |
| Volume | 60% | |
| Music | 55% | |
| Feed panel | 70% | Opacity of the blurred panel behind the feed |
| Blur | 6 px | |
| Pixel height | 240 | Render height; lower is chunkier and lighter on the GPU |
| Frame cap | 30 fps | Behind the feed; diving runs at up to 60 |

Behind the feed the dive runs by itself: launch, sink at an easy pace, lamps on in the dark and changed now and then, a look round the bottom, then a new dive.

## Files

- `ext/content.js`, `content.css`: the iframe behind bsky.app, the see-through panels and glass (as in skytreeone and fightskyone), the sphere button, dive mode, opening threads.
- `ext/deep/`: the sea page. `main.js` (the dive, controls, camera, autopilot, messages), `optics.js` (light bands, water colour, zones, temperature, sites, skies), `shaders.js` (shared lighting), `post.js` (the composite pass), `surface.js` (sky, sea, ship), `seabed.js` (the bottom), `ravine.js` (the canyon wall and its ledges), `particles.js`, `sub.js` (the sphere and its lamps), `models.js` (animal builders), `creatures.js` (species, behaviour, discovery), `viewer.js` (the specimen viewer), `music.js`, `audio.js`, `hud.js`, `feed.js`.

## Testing without installing

```bash
python tools/serve.py
```

Then open `http://localhost:8203/deep/index.html?demo=1&dive=1` for made-up demo posts (they say so, and use their own storage), or `?posts=1&me=<handle>&dive=1` for someone's real follows. More options: `site=<id>`, `sky=<id>`, `depth=<m>`, `light=<id>`, `find=<species id>`. `window.deepsky` in the console has the parts; `deepsky.show('vampire', 6)` puts an animal in front of you, and `deepsky.step(10)` runs the world on ten seconds at once.

The web preview is the same page built by `python tools/build_example.py` into `dist/example/` with the demo settings baked in; `.github/workflows/pages.yml` builds and publishes it to GitHub Pages on every push to `main`.

To try the content script on bsky.app itself, inject `content.css`, then `settings.js` and `content.js` evaluated together, with `window.DEEPSKY_TEST_BASE = 'http://localhost:8203/deep/index.html'` set first; `window.__deepskyTest.setDive(true)` dives.

## Licences

three.js (MIT, `licenses/`).
