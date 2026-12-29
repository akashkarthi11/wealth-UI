# Second laptop: render half of a video

For Claude Code on the helper laptop. The owner asks you to set it up and render part 2 of 2. The other laptop renders part 1 and joins both.

## Rules
- If anything is blocked (web filter, security software, no admin rights), stop and tell the owner the exact message. Do not get around it: no proxy, no other server, no certificate skipping.
- Ask the owner before installing Node.js or Chrome. Take them from their makers only.
- Change no security, firewall or power setting yourself. Tell the owner if the laptop may sleep while rendering.

## Steps
1. Check `node -v` (22 or later) and that Google Chrome is installed.
2. Make a new empty folder, `render-helper`, and work in it.
3. Download `https://wealthapp-pro.vercel.app/cartoon-kit/get.mjs` into it (about 2 KB). Read it, then run `node --use-system-ca get.mjs`. It writes about 30 files (the video kit and the three.js library) into `cartoon-kit`.
4. `cd cartoon-kit`, then `npm install @ffmpeg-installer/ffmpeg --ignore-scripts` (FFmpeg, about 60 MB, from the npm registry).
5. Test one picture: `node cartoon/render.js realistic/drive 1`. Look at `realistic/drive/out/still-1.jpg`: a red sports car on a road with trees and mountains. The first line printed names the graphics chip; tell the owner which it is.
6. Render the half, in the background (4K, it can take 15 minutes or much longer):
   `node cartoon/render.js realistic/drive --part 2/2 --4k --blur 4`
7. When it finishes, give the owner the full path of `realistic/drive/out/part-1-video.mp4` and how long the render took. The file name says part-1 because counting in file names starts at 0.

The owner copies that file into `realistic\drive\out` on the first laptop, which then runs `node cartoon/render.js realistic/drive --join 2`.
