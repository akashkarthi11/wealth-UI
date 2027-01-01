# Render laptop: help render videos

For Claude Code on a laptop the owner adds on the Render laptops screen (Video ideas). The owner's message gives the site address and a render key.

## Rules
- If anything is blocked (web filter, security software, no admin rights), stop and tell the owner the exact message. Do not get around it: no proxy, no other server, no certificate skipping.
- Ask the owner before installing Node.js or Chrome. Take them from their makers only.
- Change no security, firewall or power setting yourself. Tell the owner if the laptop may sleep while rendering.
- Keep the render key private: do not print it again, put it in a file of your own or send it anywhere. `farm.js setup` stores it.

## Set up (once)
1. Check `node -v` (22.15 or later) and that Google Chrome is installed.
2. Make a new empty folder, `render-helper`, and work in it.
3. Download `https://wealthapp-pro.vercel.app/cartoon-kit/get.mjs` into it (about 2 KB). Read it, then run `node --use-system-ca get.mjs`. It writes the video kit and the three.js library into `cartoon-kit`.
4. `cd cartoon-kit`, then `npm install @ffmpeg-installer/ffmpeg --ignore-scripts` (FFmpeg, about 60 MB, from the npm registry).
5. Set the variable `RENDER_KEY` to the key, then run `node --use-system-ca cartoon/farm.js setup https://wealthapp-pro.vercel.app`. It should answer `Hello <laptop name>`; the screen then shows the laptop Online with its health.
6. Test one picture: `node cartoon/render.js realistic/drive 1`. Look at `realistic/drive/out/still-1.jpg`: a red sports car on a road. The first line printed names the graphics chip; tell the owner which it is.

## Help with renders
Run in the background and leave it running: `node --use-system-ca cartoon/farm.js work`
It waits, takes a part of the owner's video, films it and sends it back. It stops by itself if the owner cuts the key or removes the laptop. To get a newer kit, run step 3 again.

## The main laptop (where the video is made)
Set up the same way, with its own key. Then, for a video folder such as `realistic/drive`:
`node --use-system-ca cartoon/farm.js render realistic/drive --parts 4 --4k --blur 4`
It films parts itself while the helpers take others, collects them, adds the sound and writes `realistic/drive/out/video.mp4`. If a helper stops or is removed, its part goes to another laptop (after 10 minutes of silence, or at once when cut or removed). Only `scene.html` is sent: anything it imports must be in the kit.

### A planned video with the owner's choices
Add `--idea <id>` (the id of the planned video, from the `ideas` call): `node --use-system-ca cartoon/farm.js render realistic/drive --idea <id>`
The owner may have ticked which laptops film that video and set a time filming may start. Parts then go only to those laptops and only from that time; if this laptop is not ticked it films none and waits for the others. When the owner chose "Join the parts: in the app", this laptop sends the sound, the app joins the parts, and the finished video is fetched into `out/video.mp4`. If the app cannot join, this laptop joins the parts as before.
