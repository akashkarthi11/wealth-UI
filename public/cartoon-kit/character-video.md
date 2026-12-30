# Make a video with the owner's characters

For Claude Code on the laptop that built the characters. The owner's message gives the site address and an AI key for one or more channels.
Do all of the work yourself: ask no questions and do not wait for a reply. The rules in `designer-laptop.md` hold here too.

## Keys
- Save the AI key in `~/.finance-videos/wealth-ai-key.txt`. Never print it, put it in another file or send it anywhere but the site.
- The render key is already stored by `farm.js setup`. Download the kit again first: `node --use-system-ca get.mjs` in `render-helper`.

## The app
Every call is a POST to `<site>/api/ai/v1/<call>` with the header `Authorization: Bearer <AI key>` and a JSON body. Begin with `start`: it lists the calls, their order and the fixed rules. Follow them.

## Say how far you are
The owner watches the Render laptops screen. At every step, and at least every 10 minutes (run long work in the background so you can), send
`node --use-system-ca cartoon/farm.js video progress <percent> <minutes left> "what you are doing"`
and say the same line to the person at the laptop. Percent of the whole video: script and test 0 to 15, voice 15 to 25, pictures and movement 25 to 85, joining 85 to 95, upload 95 to 100. Send 100 with 0 minutes when the upload is done. If you give up, send `video progress clear`.

## Forms
A character may have more than one form (`details.forms` in `character.json`; pictures `f2-...`, `f3-...`). Use the normal form, and a form's pictures only in the scenes that match its `when`. Show the change on screen. If the approved version has no pictures of a form yet, use the normal form and say so.

## Order of work
1. `start`, then `guides` for the channel. The restrictions come first. Then `ideas`: take the first in `toMake`.
2. `node --use-system-ca cartoon/farm.js design list`. Use only characters whose `channels` holds this channel's id. If there is none, stop and report that. Do not make the video with another character.
3. `design get <name>` for each. Their approved pictures are how they must look in every scene.
4. Claim the idea (the upload calls in `start` say how).
5. Write the scenes and the words as the creator, cartoon and SEO guides say, and test the draft as the viewer test guide says, before any voice. Tamil and English only.
6. Voice: a free voice that runs on this laptop and allows use in YouTube videos (for Tamil, for example AI4Bharat Indic Parler-TTS; read its licence first). No paid or account-based voice service.
7. Pictures and movement: the route the character was built with.
   - AI route: make each scene's picture from the character's approved pictures, so face and clothes stay the same, then move it with Wan image to video, or slow zoom and pan where the card cannot.
   - Blender route: pose and animate `character.blend` and render each scene.
8. Join with FFmpeg: voice, subtitles that never cover a face, 1920x1080 or larger. Watch the whole video before uploading; fix wrong faces, hands or text.
9. Start with one short video (under 60 seconds). Upload it through the upload calls: private with a public time, never public at once.
10. Report the YouTube link, how long the video took and what is weak. Then `lesson` with one thing learned, and take the next idea only if the owner's message says so.
