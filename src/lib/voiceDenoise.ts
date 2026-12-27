// AI noise removal for the microphone: the RNNoise speech model runs in the browser (files in /public/rnnoise) and takes out fans, keys and room noise.
// The context must run at 48 kHz. Returns the cleaned stream, or null when the browser cannot do it, so the caller keeps the plain microphone.
export async function denoise(context: AudioContext, raw: MediaStream): Promise<MediaStream | null> {
  try {
    if (context.sampleRate !== 48000) return null;
    // Loaded on first use: the package needs browser audio classes as it loads, so the server must never load it.
    const { loadRnnoise, RnnoiseWorkletNode } = await import("@sapphi-red/web-noise-suppressor");
    await context.audioWorklet.addModule("/rnnoise/workletProcessor.js");
    const wasmBinary = await loadRnnoise({ url: "/rnnoise/rnnoise.wasm", simdUrl: "/rnnoise/rnnoise_simd.wasm" });
    const node = new RnnoiseWorkletNode(context, { wasmBinary, maxChannels: 1 });
    const source = context.createMediaStreamSource(raw);
    const out = context.createMediaStreamDestination();
    source.connect(node);
    node.connect(out);
    return out.stream;
  } catch {
    return null;
  }
}
