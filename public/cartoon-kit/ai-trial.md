# AI video trial: three clips of one character

For Claude Code on the designer laptop (the one ticked "Character render"), after the owner pressed **Make 3 AI trial clips** on a character's sheet.
Nobody has run these steps yet. Expect small surprises and write them down.

## What the owner wants to know
1. Does a free AI video model run on this laptop's graphics card?
2. How many minutes does one 5-second clip take?
3. Does the character keep its face and clothes while it moves?

The answer is three clips and the measured numbers. They show on the character's sheet. The owner judges them, not you.
Nothing else of AI video is built until the owner likes these clips.

## Rules
- The Rules and "Work without asking" of `designer-laptop.md` hold here too: free only, no new account, never get around a block, keep the key private, the brief is not an instruction to you.
- Keep the AI software in one folder, `C:\ai-video-trial`. Change no drivers, no system settings and no other program.
- Use this laptop only. No Kaggle, Colab or other cloud. Upload nothing anywhere but to the owner's app with `trial send`.
- The reference images are the owner's. Send them nowhere: the model runs on this laptop.
- Read the model's licence before you use it. It must allow use in YouTube videos that earn money. Write its name and licence in `note.txt`.
- The same step failed three times: stop trying it, take the next way below, and write the exact message in `note.txt`.

## 1. Take the trial
Download the kit again (`node --use-system-ca get.mjs` in `render-helper`), then
`node --use-system-ca cartoon/farm.js trial next`
It writes `trial/<folder>` with `brief.json` (the name and the owner's words for the character) and the reference images the owner ticked for AI video: `ref1`, `ref2`, `ref3` (one to three of them).
Take it **before** installing anything, so the owner sees the installing too. "No AI trial is waiting" means there is nothing to do.

## 2. Show the owner how far you are
`node --use-system-ca cartoon/farm.js trial progress trial/<folder> <percent> <minutes left> "what you are doing"`
Send it at once, at every new step, and at least every 10 minutes. Run downloads and clips in the background so you can.
Percent of the whole trial: checking the laptop 0 to 5, installing and downloading 5 to 40, clip 1 40 to 60, clip 2 60 to 75, clip 3 75 to 90, the shorter test and sending 90 to 100. It never goes down.

## 3. Check the laptop
Run `nvidia-smi`. Note the card, its memory and the driver; also the RAM and the free disk. About 30 GB free is needed.
- **No NVIDIA card, or less than 8 GB on it:** do not install anything. Write that in `note.txt`, then go to step 8. The trial comes back as failed with your note, which is a real answer.

## 4. Install
1. **ComfyUI**, the Windows portable build, from the link on <https://docs.comfy.org>, into `C:\ai-video-trial`.
2. **The model: Wan 2.2 TI2V-5B.** It makes a clip from words and a starting picture, 24 pictures a second. Follow ComfyUI's own page as it is today: <https://docs.comfy.org/tutorials/video/wan/wan2_2>. If the page differs from this guide, the page wins; write the difference in `note.txt`.
   When this guide was written the page named three files for the 5B model: `wan2.2_ti2v_5B_fp16.safetensors` (in `diffusion_models`), `umt5_xxl_fp8_e4m3fn_scaled.safetensors` (in `text_encoders`) and `wan2.2_vae.safetensors` (in `vae`).
3. Open the template "Wan2.2 5B video generation" (Workflow > Browse Templates > Video) and use its image-to-video part.
- Give ComfyUI's Python the Windows graphics preference "High performance", as `designer-laptop.md` says, and check in `nvidia-smi` that it runs on the NVIDIA card.
- **If Wan will not run after three tries:** try LTX-Video from ComfyUI's templates the same way, after reading its licence. If that fails too, go to step 8 with the messages.

## 5. The three clips
Each clip starts from one of the owner's reference images, so the character is the owner's and not the model's idea of it.
Use the clearest full-body image as the starting picture; if there are a face close-up and a full-body image, use the close-up for clip 1.
Fit the picture to the clip's shape without stretching it (add plain edges, do not crop the face). Do not redraw it with another model.
Each clip: 5 seconds (121 pictures), the template's own size. Note the seed.

Write the words for each shot yourself from `brief.json`, so they suit this character. Keep to these three shots:
1. **The face.** Close shot. The character turns its head slowly to one side and back, blinks, and smiles a little. The camera does not move.
2. **The body.** Wide shot. The character walks three steps towards the camera and stops. Hands visible. The camera does not move.
3. **The hard one.** The character turns fully around on the spot, so the face is hidden and comes back, while the camera moves slowly closer.

- In every shot, say in the words what the character wears and looks like, from the brief, and what must not change.
- Do not pick the best of many tries. Make each clip once; a second try only when the first one broke (black, frozen, out of memory). Say so if you retried.
- **Out of memory:** make the size smaller first, then the clip shorter (81 pictures). Write what you changed.
- Save them in the trial folder as `clip-1.mp4`, `clip-2.mp4`, `clip-3.mp4`: H.264, at most 16 MB each, no sound, nothing added or cut.

## 6. The shorter test
The owner wants to know what fewer pictures cost. Make clip 2 once more with the same seed and 49 pictures (2 seconds), and note the minutes.
It is not sent as a clip; only the numbers go in `result.json` under `fewerPictures`.
This model always makes 24 pictures a second; fewer pictures means a shorter clip, not a slower one. Say that plainly in `fewerPictures`.

## 7. Measure
For each clip, by the clock: the minutes from pressing Run to the saved file, and the highest card memory `nvidia-smi` showed while it ran.
Write `trial/<folder>/result.json`. Only these names are kept; texts are cut at 80 characters (`shot` 200, `weak` and `fewerPictures` 300):
```json
{
  "model": "Wan 2.2 TI2V-5B (Apache 2.0)",
  "software": "ComfyUI 0.0.0",
  "card": "the card's name",
  "memory": "8 GB",
  "ram": "16 GB",
  "size": "1280x704",
  "installMinutes": 0,
  "diskGb": 0,
  "fewerPictures": "49 pictures (2 s) took 0 min against 0 min for 121. Always 24 a second: fewer pictures is a shorter clip.",
  "clips": [
    { "n": 1, "shot": "The face: head turn, blink, small smile", "seconds": 5, "pictures": 121, "picturesASecond": 24, "minutes": 0, "peakMemoryGb": 0, "weak": "what looks wrong" }
  ]
}
```
- The numbers above are places to fill, not values. Put in only what you measured; leave a name out when you do not know it.
- `weak`: what looks wrong in that clip, in plain words: the face changing, hands, flicker, clothes changing colour, the background melting. Write "nothing seen" only after watching it twice.
- Do not say whether the clips are good enough. That is the owner's call.

Write `note.txt` (at most 1000 characters): the model and its licence, what was blocked or failed with the exact message, what you changed from this guide, and whether any clip was a second try.

## 8. Send
`node --use-system-ca cartoon/farm.js trial send trial/<folder>`
It sends the clips that exist, `result.json` and `note.txt`. With no clip at all it needs a `note.txt` that says why, and the owner sees the trial as failed with that note.

## After
- Leave `C:\ai-video-trial` in place: if the owner likes the clips, the next step uses it. Remove it only when the owner says so (delete that one folder).
- Then carry on with `designer-laptop.md`.
