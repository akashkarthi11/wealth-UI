// Picture improver: draws the playing video through a graphics-card shader that sharpens edges where the picture has detail (contrast adaptive sharpening),
// leaves flat areas and already sharp edges alone, adds a little contrast and colour, and scales smoothly to the screen size. Everything runs on the viewer's own device.
// It cannot add detail that is not in the file; a poor source stays a poor source, only crisper.

export type FitMode = "contain" | "cover" | "fill";

const MAX_PIXELS = 1920 * 1080;

const VERTEX = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

const FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uVideo;
uniform vec2 uCanvas;
uniform vec2 uSize;
uniform float uMode;
uniform float uSharp;
uniform float uBoost;

vec3 tap(vec2 uv, vec2 d) { return texture2D(uVideo, clamp(uv + d, vec2(0.0), vec2(1.0))).rgb; }

void main() {
  vec2 p = vec2(gl_FragCoord.x, uCanvas.y - gl_FragCoord.y);
  float scale = uMode < 0.5 ? min(uCanvas.x / uSize.x, uCanvas.y / uSize.y) : max(uCanvas.x / uSize.x, uCanvas.y / uSize.y);
  vec2 drawn = uMode > 1.5 ? uCanvas : uSize * scale;
  vec2 origin = (uCanvas - drawn) * 0.5;
  vec2 uv = (p - origin) / drawn;
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }

  vec2 t = 1.0 / uSize;
  vec3 c = tap(uv, vec2(0.0));
  vec3 n = tap(uv, vec2(0.0, -t.y));
  vec3 s = tap(uv, vec2(0.0, t.y));
  vec3 w = tap(uv, vec2(-t.x, 0.0));
  vec3 e = tap(uv, vec2(t.x, 0.0));

  vec3 mn = min(min(min(n, s), min(w, e)), c);
  vec3 mx = max(max(max(n, s), max(w, e)), c);
  vec3 amp = sqrt(clamp(min(mn, 1.0 - mx) / max(mx, vec3(0.0001)), 0.0, 1.0));
  float peak = -1.0 / mix(8.0, 5.0, uSharp);
  vec3 wt = amp * peak;
  vec3 col = clamp((c + (n + s + w + e) * wt) / (1.0 + 4.0 * wt), 0.0, 1.0);

  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(luma), col, 1.0 + 0.12 * uBoost);
  col = (col - 0.5) * (1.0 + 0.06 * uBoost) + 0.5;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

type VideoWithFrames = HTMLVideoElement & {
  requestVideoFrameCallback?: (cb: () => void) => number;
  cancelVideoFrameCallback?: (id: number) => void;
};

export class VideoEnhancer {
  private gl: WebGLRenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private texture: WebGLTexture | null = null;
  private buffer: WebGLBuffer | null = null;
  private uniforms: Record<string, WebGLUniformLocation | null> = {};
  private frame = 0;
  private viaVideoFrames = false;
  private running = false;
  private resize: ResizeObserver | null = null;
  private mode: FitMode = "contain";
  private sharp = 0.6;
  private boost = 1;
  private lost = false;
  private readonly onLost = (event: Event) => {
    event.preventDefault();
    this.lost = true;
    this.stop();
    this.onFail?.();
  };
  private readonly redraw = () => this.draw();

  constructor(
    private video: HTMLVideoElement,
    private canvas: HTMLCanvasElement,
    private onFail?: () => void,
  ) {}

  // False when this browser or device cannot do it; the caller then leaves the plain picture on.
  start(): boolean {
    if (this.running) return true;
    try {
      const gl = this.canvas.getContext("webgl", { alpha: false, antialias: false, powerPreference: "high-performance" });
      if (!gl || gl.isContextLost()) return this.fail();
      this.gl = gl;
      const program = this.build(gl);
      if (!program) return this.fail();
      this.program = program;
      gl.useProgram(program);
      this.buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const pos = gl.getAttribLocation(program, "aPos");
      gl.enableVertexAttribArray(pos);
      gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);
      this.texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      for (const name of ["uVideo", "uCanvas", "uSize", "uMode", "uSharp", "uBoost"]) this.uniforms[name] = gl.getUniformLocation(program, name);
      this.canvas.addEventListener("webglcontextlost", this.onLost);
      this.resize = new ResizeObserver(this.redraw);
      this.resize.observe(this.canvas);
      for (const name of ["seeked", "loadeddata", "pause"]) this.video.addEventListener(name, this.redraw);
      this.running = true;
      this.schedule();
      this.draw();
      return !this.lost;
    } catch {
      this.stop();
      return false;
    }
  }

  private fail(): false {
    this.stop();
    return false;
  }

  setMode(mode: FitMode) {
    this.mode = mode;
    this.draw();
  }

  // level 1 is a gentle sharpen, level 2 a stronger one.
  setLevel(level: 1 | 2) {
    this.sharp = level === 2 ? 1 : 0.55;
    this.boost = level === 2 ? 1.5 : 1;
    this.draw();
  }

  stop() {
    this.running = false;
    const v = this.video as VideoWithFrames;
    if (this.frame) {
      if (this.viaVideoFrames && v.cancelVideoFrameCallback) v.cancelVideoFrameCallback(this.frame);
      else cancelAnimationFrame(this.frame);
      this.frame = 0;
    }
    this.resize?.disconnect();
    this.resize = null;
    for (const name of ["seeked", "loadeddata", "pause"]) this.video.removeEventListener(name, this.redraw);
    this.canvas.removeEventListener("webglcontextlost", this.onLost);
    const gl = this.gl;
    if (gl && !this.lost) {
      if (this.texture) gl.deleteTexture(this.texture);
      if (this.buffer) gl.deleteBuffer(this.buffer);
      if (this.program) gl.deleteProgram(this.program);
    }
    this.gl = null;
    this.program = null;
    this.texture = null;
    this.buffer = null;
  }

  private schedule() {
    if (!this.running) return;
    const v = this.video as VideoWithFrames;
    const tick = () => {
      this.draw();
      this.schedule();
    };
    this.viaVideoFrames = Boolean(v.requestVideoFrameCallback);
    this.frame = v.requestVideoFrameCallback ? v.requestVideoFrameCallback(tick) : requestAnimationFrame(tick);
  }

  private draw() {
    const gl = this.gl;
    const video = this.video;
    if (!gl || !this.program || video.readyState < 2 || !video.videoWidth) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    let width = Math.max(2, Math.round(this.canvas.clientWidth * ratio));
    let height = Math.max(2, Math.round(this.canvas.clientHeight * ratio));
    // The picture is drawn at most Full HD sized and the browser scales it smoothly to the screen, so weak GPUs and phones keep up.
    const cap = Math.min(1, Math.sqrt(MAX_PIXELS / (width * height)));
    width = Math.max(2, Math.floor(width * cap));
    height = Math.max(2, Math.floor(height * cap));
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
    gl.viewport(0, 0, width, height);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    try {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, video);
      if (gl.isContextLost() || gl.getError() !== gl.NO_ERROR) throw new Error("upload failed");
    } catch {
      this.stop();
      this.onFail?.();
      return;
    }
    gl.uniform1i(this.uniforms.uVideo, 0);
    gl.uniform2f(this.uniforms.uCanvas, width, height);
    gl.uniform2f(this.uniforms.uSize, video.videoWidth, video.videoHeight);
    gl.uniform1f(this.uniforms.uMode, this.mode === "contain" ? 0 : this.mode === "cover" ? 1 : 2);
    gl.uniform1f(this.uniforms.uSharp, this.sharp);
    gl.uniform1f(this.uniforms.uBoost, this.boost);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  private build(gl: WebGLRenderingContext): WebGLProgram | null {
    const make = (type: number, source: string) => {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null;
    };
    const vertex = make(gl.VERTEX_SHADER, VERTEX);
    const fragment = make(gl.FRAGMENT_SHADER, FRAGMENT);
    const program = gl.createProgram();
    if (!vertex || !fragment || !program) {
      if (vertex) gl.deleteShader(vertex);
      if (fragment) gl.deleteShader(fragment);
      if (program) gl.deleteProgram(program);
      return null;
    }
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    if (gl.getProgramParameter(program, gl.LINK_STATUS)) return program;
    gl.deleteProgram(program);
    return null;
  }
}
