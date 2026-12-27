// Sends a movie file to the movie address in 16 MB chunks, three at a time, resuming from a given byte. Each chunk is retried a few times on its own.

export const CHUNK_BYTES = 16 * 1024 * 1024;
export const PARALLEL = 3;
const RETRIES = 4;
const FILE_PATH = "/wealth-service/api/v1/movie-files";

export interface ChunkRun {
  file: File;
  movieId: string;
  baseUrl: string;
  ticket: string;
  // The bytes already saved on the server (0 for a new upload).
  from: number;
  onProgress: (savedBytes: number) => void;
  signal?: AbortSignal;
  // Asks the server how many bytes it holds from the start; null when that cannot be read.
  resync: () => Promise<number | null>;
}

export interface ChunkResult {
  ok: boolean;
  error: string;
  // The bytes the server holds from the start when the run stopped.
  saved: number;
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function sendOne(run: ChunkRun, offset: number, end: number): Promise<{ ok: boolean; error: string }> {
  const url = `${run.baseUrl}${FILE_PATH}/${run.movieId}/chunk?offset=${offset}&t=${encodeURIComponent(run.ticket)}`;
  try {
    const response = await fetch(url, { method: "PUT", body: run.file.slice(offset, end), signal: run.signal });
    const body = (await response.json().catch(() => null)) as { status?: number } | null;
    if (response.ok && body?.status === 1) return { ok: true, error: "" };
    return { ok: false, error: `The movie address refused the chunk (${response.status})` };
  } catch (error) {
    if (run.signal?.aborted) return { ok: false, error: "Stopped" };
    return { ok: false, error: error instanceof Error ? error.message : "The connection dropped" };
  }
}

export async function sendChunks(run: ChunkRun): Promise<ChunkResult> {
  const size = run.file.size;
  const count = Math.ceil((size - run.from) / CHUNK_BYTES);
  const done: boolean[] = new Array(Math.max(count, 0)).fill(false);
  let next = 0;
  let prefix = 0;
  let failure = "";

  async function worker() {
    while (!failure && !run.signal?.aborted) {
      const index = next++;
      if (index >= count) return;
      const offset = run.from + index * CHUNK_BYTES;
      const end = Math.min(offset + CHUNK_BYTES, size);
      let result = await sendOne(run, offset, end);
      for (let attempt = 1; !result.ok && attempt < RETRIES && !failure && !run.signal?.aborted; attempt++) {
        await pause(1500 * attempt);
        result = await sendOne(run, offset, end);
      }
      if (!result.ok) {
        failure = failure || result.error;
        return;
      }
      done[index] = true;
      while (prefix < count && done[prefix]) prefix++;
      run.onProgress(Math.min(run.from + prefix * CHUNK_BYTES, size));
    }
  }

  await Promise.all(Array.from({ length: Math.min(PARALLEL, count) }, () => worker()));

  const local = Math.min(run.from + prefix * CHUNK_BYTES, size);
  if (!failure && !run.signal?.aborted && prefix >= count) return { ok: true, error: "", saved: size };
  const held = await run.resync().catch(() => null);
  const saved = held != null && held >= run.from && held <= size ? Math.max(held, local) : local;
  return { ok: false, error: failure || "Stopped", saved };
}
