// A small WebGL2 renderer that draws nothing but boxes: instanced, with one sun
// (and its shadows), lamps, and pixel textures computed in the shader.
const rgb = new Map();
export const linear = hex => {
  let v = rgb.get(hex);
  if (!v) { const n = parseInt(hex.slice(1), 16); rgb.set(hex, v = [n >> 16, n >> 8 & 255, n & 255].map(c => (c / 255) ** 2.2)); }
  return v;
};
export const KIND = { plain: 0, speckle: 1, plank: 2, brick: 3, grass: 4 };

// ---------- 3x4 transforms, row by row ----------
export const ID = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
export function mul(a, b) {
  const o = new Array(12);
  for (let r = 0; r < 12; r += 4) for (let c = 0; c < 4; c++) o[r + c] = a[r] * b[c] + a[r + 1] * b[4 + c] + a[r + 2] * b[8 + c] + (c === 3 ? a[r + 3] : 0);
  return o;
}
export const move = (m, x, y, z) => mul(m, [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z]);
export const turnX = (m, a) => { const c = Math.cos(a), s = Math.sin(a); return mul(m, [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0]); };
export const turnY = (m, a) => { const c = Math.cos(a), s = Math.sin(a); return mul(m, [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0]); };
export const turnZ = (m, a) => { const c = Math.cos(a), s = Math.sin(a); return mul(m, [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0]); };
export const grow = (m, k) => mul(m, [k, 0, 0, 0, 0, k, 0, 0, 0, 0, k, 0]);

const STRIDE = 20;
export class Batch {
  constructor(size = 256) { this.data = new Float32Array(size * STRIDE); this.n = 0; }
  clear() { this.n = 0; }
  // Box centred on (x, y, z) inside transform m. glow: 0 lit normally, 1 shines by itself.
  box(m, x, y, z, w, h, d, color, { kind = 0, glow = 0, alpha = 1, fixed = 0 } = {}) {
    let i = this.n++ * STRIDE;
    if (i + STRIDE > this.data.length) { const b = new Float32Array(this.data.length * 2); b.set(this.data); this.data = b; }
    const a = this.data, c = linear(color);
    for (let r = 0; r < 12; r += 4) { a[i++] = m[r] * w; a[i++] = m[r + 1] * h; a[i++] = m[r + 2] * d; a[i++] = m[r] * x + m[r + 1] * y + m[r + 2] * z + m[r + 3]; }
    a[i++] = c[0]; a[i++] = c[1]; a[i++] = c[2]; a[i++] = alpha; a[i++] = kind; a[i++] = glow; a[i++] = fixed; a[i] = 0;
  }
  // The same, from two opposite corners, for scenery.
  span(x0, y0, z0, x1, y1, z1, color, o) { this.box(ID, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, color, { fixed: 1, ...o }); }
}

const VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 p; layout(location=1) in vec3 n;
layout(location=2) in vec4 r0; layout(location=3) in vec4 r1; layout(location=4) in vec4 r2; layout(location=5) in vec4 col; layout(location=6) in vec4 mat;
uniform mat4 uView, uSun;
out vec3 vW, vL; out vec4 vS; flat out vec3 vN; flat out int vAxis; flat out vec4 vC, vM;
void main() {
  vec4 q = vec4(p, 1.); vW = vec3(dot(r0, q), dot(r1, q), dot(r2, q));
  vN = normalize(vec3(dot(r0.xyz, n), dot(r1.xyz, n), dot(r2.xyz, n)));
  vec3 size = vec3(length(vec3(r0.x, r1.x, r2.x)), length(vec3(r0.y, r1.y, r2.y)), length(vec3(r0.z, r1.z, r2.z)));
  vL = mat.z > .5 ? vW : (p + .5) * size;
  vAxis = abs(n.x) > .5 ? 0 : abs(n.y) > .5 ? 1 : 2; vC = col; vM = mat;
  vS = uSun * vec4(vW + vN * .8, 1.); gl_Position = uView * vec4(vW, 1.);
}`;
const FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vW, vL; in vec4 vS; flat in vec3 vN; flat in int vAxis; flat in vec4 vC, vM;
uniform sampler2DShadow uShadow; uniform vec3 uSunDir, uSunC, uSkyC, uGroundC; uniform vec2 uRoomSize; // height, depth
uniform vec4 uRoom[16]; uniform vec4 uLamp[32]; uniform vec4 uGlow[12]; uniform vec3 uGlowC[12]; uniform int uRooms, uLamps, uGlows;
out vec4 o;
float h2(vec2 c) { c = fract(c * vec2(.1031, .1030)); c += dot(c, c.yx + 33.33); return fract((c.x + c.y) * c.x * 7.13); }
void main() {
  vec3 base = vC.rgb;
  if (vM.y > .99) { o = vec4(pow(base, vec3(1. / 2.2)), vC.a); return; }
  vec2 uv = vAxis == 0 ? vL.zy : vAxis == 1 ? vL.xz : vL.xy;
  vec2 fw = fwidth(uv); float near = 1. - smoothstep(.45, 1.1, max(fw.x, fw.y));
  vec2 c = floor(uv + .001); float r = h2(c + float(vAxis) * 17.), k = 1.; int kind = int(vM.x + .5);
  if (kind == 1) k = 1. + (r < .16 ? -.24 : r < .3 ? -.12 : r > .86 ? .16 : 0.);
  else if (kind == 4) k = 1. + (r < .25 ? -.2 : r > .8 ? .22 : 0.) ;
  else if (kind == 2) { float row = floor(c.y / 4.); bool seam = mod(c.y, 4.) < 1. || mod(c.x + floor(h2(vec2(row, 3.)) * 16.), 16.) < 1.; k = seam ? .68 : 1. + (h2(vec2(floor(c.x / 4.), c.y)) - .5) * .2; }
  else if (kind == 3) { float row = floor(c.y / 4.); bool seam = mod(c.y, 4.) < 1. || mod(c.x + mod(row, 2.) * 4., 8.) < 1.; k = seam ? .66 : 1. + (h2(vec2(floor((c.x + mod(row, 2.) * 4.) / 8.), row)) - .5) * .26 + (r - .5) * .08; }
  else k = 1. + (r - .5) * .05;
  base *= mix(1., k, near);
  // which room is this in?
  int room = -1; float ao = 1., lit = 1.; vec3 P = vW + vN * .4;
  if (P.z > 0. && P.z < uRoomSize.y) for (int i = 0; i < uRooms; i++) { vec4 q = uRoom[i];
    if (P.x > q.x && P.x < q.y && P.y > q.z && P.y < q.z + uRoomSize.x) { room = i; lit = q.w;
      float near2 = min(min(vN.y > .5 ? 99. : P.y - q.z, vN.y < -.5 ? 99. : q.z + uRoomSize.x - P.y), min(vN.z > .5 ? 99. : P.z, min(vN.x > .5 ? 99. : P.x - q.x, vN.x < -.5 ? 99. : q.y - P.x)));
      ao = mix(.5, 1., smoothstep(0., 13., near2)) * .82; break; } }
  float ndl = max(dot(vN, uSunDir), 0.), sh = 1.; vec3 s = vS.xyz / vS.w * .5 + .5;
  if (all(greaterThan(s, vec3(0.))) && all(lessThan(s, vec3(1.)))) { sh = 0.; float e = 1. / 2048.; for (int i = 0; i < 4; i++) sh += texture(uShadow, vec3(s.xy + e * vec2(i & 1, i >> 1) * 1.5 - e * .75, s.z - .0012)); sh *= .25; }
  vec3 light = uSunC * ndl * sh + mix(uGroundC, uSkyC, vN.y * .5 + .5) * ao;
  vec3 Q = floor(vW) + .5; // light falls off in whole pixels, like the textures
  if (room >= 0 && lit > .01) for (int i = 0; i < uLamps; i++) { if (int(uLamp[i].w + .5) != room) continue; vec3 d = uLamp[i].xyz - Q; float l = length(d);
    light += vec3(1., .78, .46) * lit * (.35 + .65 * max(dot(vN, d / l), 0.)) * 1.15 / (1. + l * l * .0011) * ao; }
  for (int i = 0; i < uGlows; i++) { vec3 d = uGlow[i].xyz - Q; float l = length(d); light += uGlowC[i] * uGlow[i].w * (.4 + .6 * max(dot(vN, d / l), 0.)) / (1. + l * l * .012); }
  vec3 x = base * mix(light, vec3(1.), vM.y); x = x / (1. + max(max(x.r, x.g), x.b) * .22) * 1.16;
  o = vec4(pow(clamp(x, 0., 1.), vec3(1. / 2.2)), vC.a);
}`;
const SHADOW_FS = `#version 300 es
precision highp float; flat in vec4 vC; void main() { if (vC.a < .99) discard; }`;
const SKY_VS = `#version 300 es
void main() { vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1.; gl_Position = vec4(p, .9999, 1.); }`;
const SKY_FS = `#version 300 es
precision highp float; uniform vec2 uSize; uniform vec3 uA, uB, uC; uniform vec4 uOrb; uniform float uNight, uPx, uTime; uniform vec2 uPan; out vec4 o;
float h(vec2 c) { c = fract(c * vec2(.1031, .1030)); c += dot(c, c.yx + 33.33); return fract((c.x + c.y) * c.x * 7.13); }
void main() {
  vec2 c = floor(gl_FragCoord.xy / uPx), n = c * uPx / uSize; float y = 1. - n.y + uPan.y;
  // three flat bands with a dithered seam
  float d = mod(c.x + c.y, 2.) * .035, t = clamp(y * 1.15, 0., 1.) + d;
  vec3 k = t < .2 ? uA : t < .28 ? mix(uA, uB, .5) : t < .5 ? uB : t < .6 ? mix(uB, uC, .5) : uC;
  vec2 s = floor(c + uPan * uSize / uPx * .5); float r = h(s);
  if (uNight > .5 && r > .9972) k = mix(k, vec3(1.), .5 + .5 * sin(uTime * 1.5 + r * 9000.));
  vec2 q = abs((c - floor(uOrb.xy / uPx)) * uPx) / uOrb.z; float m = max(q.x, q.y);
  if (m < 1.) k = uNight > .5 ? (h(floor((c - floor(uOrb.xy / uPx)) / 2.) + 4.) > .72 ? vec3(.82, .8, .68) : vec3(.95, .93, .83)) : vec3(1., .97, .8); else if (uNight < .5 && m < 1.3) k = mix(k, vec3(1., .9, .55), .7);
  o = vec4(k, 1.);
}`;

const CUBE = (() => {
  const v = [];
  for (const [ax, s] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) {
    const n = [0, 0, 0]; n[ax] = s; const u = (ax + 1) % 3, w = (ax + 2) % 3;
    const P = (a, b) => { const p = [0, 0, 0]; p[ax] = s / 2; p[u] = a / 2; p[w] = b / 2; return [...p, ...n]; };
    const q = [P(-1, -1), P(1, -1), P(1, 1), P(-1, 1)]; if (s < 0) q.reverse();
    v.push(...q[0], ...q[1], ...q[2], ...q[0], ...q[2], ...q[3]);
  }
  return new Float32Array(v);
})();

export class Renderer {
  constructor(canvas) {
    const gl = this.gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'low-power' });
    if (!gl) throw new Error('WebGL2 is not available');
    this.canvas = canvas;
    this.main = this.program(VS, FS); this.shade = this.program(VS, SHADOW_FS); this.sky = this.program(SKY_VS, SKY_FS);
    this.cube = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.cube); gl.bufferData(gl.ARRAY_BUFFER, CUBE, gl.STATIC_DRAW);
    this.empty = gl.createVertexArray();
    this.map = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.map);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, 2048, 2048);
    for (const [k, v] of [[gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    this.fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.map, 0); gl.drawBuffers([gl.NONE]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.enable(gl.CULL_FACE); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  }
  program(vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    for (const [t, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(p, s); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const at = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; at[n.replace('[0]', '')] = gl.getUniformLocation(p, n); }
    return { p, at };
  }
  // Each batch owns a buffer; fixed scenery uploads once, the rest every frame.
  upload(b, usage) {
    const gl = this.gl;
    if (!b.vao) {
      b.vao = gl.createVertexArray(); b.buf = gl.createBuffer(); gl.bindVertexArray(b.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.cube);
      for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12); }
      gl.bindBuffer(gl.ARRAY_BUFFER, b.buf);
      for (let i = 0; i < 5; i++) { gl.enableVertexAttribArray(2 + i); gl.vertexAttribPointer(2 + i, 4, gl.FLOAT, false, STRIDE * 4, i * 16); gl.vertexAttribDivisor(2 + i, 1); }
      gl.bindVertexArray(null);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, b.buf); gl.bufferData(gl.ARRAY_BUFFER, b.data.subarray(0, b.n * STRIDE), usage || gl.STREAM_DRAW);
  }
  draw(b) { if (!b.n) return; this.gl.bindVertexArray(b.vao); this.gl.drawArraysInstanced(this.gl.TRIANGLES, 0, 36, b.n); }
  render({ solid, glass, view, sun, sunView, env, sky }) {
    const gl = this.gl;
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(true);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.viewport(0, 0, 2048, 2048); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.shade.p); gl.uniformMatrix4fv(this.shade.at.uView, false, sunView); if (this.shade.at.uSun) gl.uniformMatrix4fv(this.shade.at.uSun, false, sunView);
    for (const b of solid) this.draw(b);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.canvas.width, this.canvas.height); gl.clear(gl.DEPTH_BUFFER_BIT);
    const S = this.sky.at; gl.useProgram(this.sky.p); gl.depthMask(false); gl.bindVertexArray(this.empty);
    gl.uniform2f(S.uSize, this.canvas.width, this.canvas.height); gl.uniform3fv(S.uA, sky.a); gl.uniform3fv(S.uB, sky.b); gl.uniform3fv(S.uC, sky.c); gl.uniform4fv(S.uOrb, sky.orb); gl.uniform1f(S.uNight, sky.night); gl.uniform1f(S.uPx, sky.px); gl.uniform1f(S.uTime, sky.time); gl.uniform2fv(S.uPan, sky.pan);
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthMask(true);
    const A = this.main.at; gl.useProgram(this.main.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.map); gl.uniform1i(A.uShadow, 0);
    gl.uniformMatrix4fv(A.uView, false, view); gl.uniformMatrix4fv(A.uSun, false, sunView); gl.uniform3fv(A.uSunDir, sun);
    for (const k of ['uSunC', 'uSkyC', 'uGroundC']) gl.uniform3fv(A[k], env[k]);
    gl.uniform2fv(A.uRoomSize, env.roomSize); gl.uniform1i(A.uRooms, env.rooms.length / 4); gl.uniform1i(A.uLamps, env.lamps.length / 4); gl.uniform1i(A.uGlows, env.glows.length / 4);
    if (env.rooms.length) gl.uniform4fv(A.uRoom, env.rooms); if (env.lamps.length) gl.uniform4fv(A.uLamp, env.lamps); if (env.glows.length) { gl.uniform4fv(A.uGlow, env.glows); gl.uniform3fv(A.uGlowC, env.glowColors); }
    for (const b of solid) this.draw(b);
    gl.enable(gl.BLEND); gl.depthMask(false); for (const b of glass) this.draw(b); gl.depthMask(true);
    gl.bindVertexArray(null);
  }
}

// ---------- 4x4 camera maths, column-major ----------
export function mat4(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; }
export const lens = (fov, aspect, n, f) => { const k = 1 / Math.tan(fov / 2); return [k / aspect, 0, 0, 0, 0, k, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]; };
export const ortho = (r, t, n, f) => [1 / r, 0, 0, 0, 0, 1 / t, 0, 0, 0, 0, 2 / (n - f), 0, 0, 0, (f + n) / (n - f), 1];
export function look(eye, at) {
  const sub = (a, b) => a.map((v, i) => v - b[i]), norm = a => { const l = Math.hypot(...a); return a.map(v => v / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const z = norm(sub(eye, at)), x = norm(cross([0, 1, 0], z)), y = cross(z, x);
  return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1];
}
