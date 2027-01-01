# Cartoon videos

For a channel with **Cartoon** switched on in the Wealth app (Video ideas > channel settings), every video is made with this kit and all ten effects (owner's rule, 29 December 2026).

| Effect | In a scene |
|---|---|
| Procedural modelling | `mesh`, `ball`, `lathe`, `tube`, `limb`, `lock`; people from `people.js` |
| Procedural textures | `paint` |
| Emissive materials | `emissive` |
| Baked lighting | `bake`, `groundShadow` |
| Exponential fog | `fog` |
| Planar reflection | `mirrorFloor` |
| GPU instancing | `instances` |
| Bloom | `composer` |
| Colour grade | `composer` (`grade.amount`, `contrast`, `saturation`, `vignette`) |
| Motion blur | `render.js`, always on |

## Make one

1. Copy a scene into the video's folder: `nature-drive/scene.html` for a car and natural scenery, `example/scene.html` for people. The examples are there to learn from: never render one as a new video. Copy it and change the story, places and people. It is one folder below `finance-videos`; keep that, or fix the paths at the top of the file.
2. The page sets `window.seek(seconds)` (draws one moment from the time alone), `window.seconds` and `window.ready`.
3. Sound: put the finished voice and music in `audio.wav`, or write `sound.js` (see `example/sound.js`).
4. Stills first: `node cartoon/render.js <folder> 1,4,9`. Look at every still.
5. Film: `node cartoon/render.js <folder>`. The film is `<folder>/out/video.mp4`, 1920x1080, 60 pictures a second. Add `--fps 24` for another rate: 2 (a quick draft without motion blur), 12, 24, 30 or 60.

`render.js` refuses a scene that leaves out an effect. Do not edit it to get a video through.

## Several laptops through the Wealth app

Add each laptop on Video ideas > Render laptops, then use `farm.js` (steps: `second-laptop.md` on the Wealth site). Parts travel by themselves; the hand-copy steps below are only for when the app cannot be reached.

## Two computers, one film

Both need the same kit, Node 22+, Chrome and the same FFmpeg. Run these in the `cartoon-kit` folder.

1. Computer 1: `node cartoon/render.js realistic/drive --part 1/2 --4k --blur 4`
2. Computer 2: `node cartoon/render.js realistic/drive --part 2/2 --4k --blur 4`
3. Copy `realistic/drive/out/part-1-video.mp4` from computer 2 into the same folder on computer 1.
4. Computer 1: `node cartoon/render.js realistic/drive --join 2` makes `realistic/drive/out/video.mp4`.

`realistic/drive` is a car on a lake road with lifelike materials, not a cartoon.

## FFmpeg

Take it from its maker: `npm install @ffmpeg-installer/ffmpeg --ignore-scripts`, ffmpeg.org, or one already on the computer. Only if the computer has no way to do that (Windows 64-bit): `node get.mjs --ffmpeg` takes our copy from the Wealth site. If a network or security filter refuses a download, stop and tell the owner; do not use our copy to get around it.

## Time on this laptop

About one minute of rendering for each second of film at most: measure with the 10-second example and tell the owner before a long film. A 5-minute film takes hours; film a film longer than 5 minutes in parts, and show the first 2 minutes before making the rest.

## Also

The other rules still apply: the channel's guides and restrictions, `../CLAUDE.md`, words never cover a face, only characters and music of our own.
