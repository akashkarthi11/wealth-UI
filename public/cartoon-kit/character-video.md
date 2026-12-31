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
3. `design get <name>` for each. Their approved pictures are how they must look in every scene. If `character.json` has `credits`, put each of those lines, word for word, in the video description.
4. Claim the idea (the upload calls in `start` say how).
5. Write the scenes and the words as the creator, cartoon and SEO guides say, and test the draft as the viewer test guide says, before any voice. Tamil and English only.
6. Voice: a free voice that runs on this laptop and allows use in YouTube videos (for Tamil, for example AI4Bharat Indic Parler-TTS; read its licence first). No paid or account-based voice service.
7. Animate in Blender from the approved `.blend` master (work on a copy), with the movement library, places, lights and cameras of `studio/` (see `designer-laptop.md`). Make a storyboard first. Lip-sync from the voice. Render each shot on its own at 1920x1080, 24 frames a second, with a low preview first; re-render only the shots that fail.
8. Join with FFmpeg: voice, sound effects, music that allows use, subtitles that never cover a face. Watch the whole video before uploading; fix faces, hands, feet or text.
9. One episode of 60 to 90 seconds (for example: opening 0 to 8 s, the character 8 to 18, talk 18 to 30, trouble 30 to 42, action 42 to 54, a reveal 54 to 60). If a render would take more than a day, make it shorter and say so. Upload it through the upload calls: private with a public time, never public at once.
10. Report the YouTube link, how long the video took and what is weak. Then `lesson` with one thing learned, and take the next idea only if the owner's message says so.
