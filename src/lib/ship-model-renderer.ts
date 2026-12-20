const vertexSource = `#version 300 es
precision highp float;
layout(location = 0) in vec3 position;
layout(location = 1) in vec3 normal;
layout(location = 2) in vec3 color;
layout(location = 3) in vec2 surface;
uniform vec3 eye;
uniform vec2 forward;
uniform vec3 instancePosition;
uniform vec2 modelScale;
uniform vec2 modelRotation;
uniform vec3 suitAccent;
uniform float horizonShift;
uniform vec2 viewport;
out vec3 worldNormal;
out vec3 worldPosition;
out vec3 baseColor;
out vec2 material;
out vec2 displayUV;

void main() {
  mat2 rotation = mat2(modelRotation.x, modelRotation.y, -modelRotation.y, modelRotation.x);
  vec3 world = position * vec3(modelScale.x, 1.0, modelScale.y) / 8192.0;
  displayUV = vec2(.5 - position.x / (8192.0 * 1.6), (1.05 - world.z) / .9);
  world = vec3(rotation * world.xy, world.z) + instancePosition;
  vec3 delta = world - eye;
  float depth = dot(delta.xy, forward);
  float right = dot(delta.xy, vec2(-forward.y, forward.x));
  const float nearPlane = .035;
  const float farPlane = 45.0;
  float clipDepth = ((farPlane + nearPlane) * depth - 2.0 * nearPlane * farPlane) / (farPlane - nearPlane);
  gl_Position = vec4(2.8 * viewport.y / viewport.x * right, 2.0 * delta.z, clipDepth, depth);
  gl_Position.y += horizonShift * depth;
  worldPosition = world;
  worldNormal = vec3(rotation * (normal.xy / vec2(modelScale.x, 1.0)), normal.z / modelScale.y);
  // Only replace the forearm's orange trim. Keep its fabric, metal and emissive display.
  bool trim = distance(color, vec3(208., 119., 75.) / 255.) < .002;
  baseColor = suitAccent.r >= 0. && trim ? suitAccent : color;
  material = surface;
}`;

const fragmentSource = `#version 300 es
precision highp float;
uniform vec3 eye;
uniform vec2 viewport;
uniform highp sampler2D sceneDepth;
uniform sampler2D television;
uniform bool isDisplay;
in vec2 displayUV;
uniform bool glass;
uniform vec3 coreCenter;
uniform float phase;
in vec3 worldNormal;
in vec3 worldPosition;
in vec3 baseColor;
in vec2 material;
out vec4 pixel;

void main() {
  float depth = 1.0 / gl_FragCoord.w;
  ivec2 cell = ivec2(int(gl_FragCoord.x) / 2, int(viewport.y - gl_FragCoord.y));
  if (depth > texelFetch(sceneDepth, cell, 0).r + 0.024) discard;
  if (isDisplay) {
    pixel = vec4(texture(television, displayUV).rgb, 1.);
    return;
  }

  vec3 view = normalize(eye - worldPosition);
  vec3 normal = normalize(worldNormal);
  if (phase >= 0.0 && material.x > .4) {
    vec3 p = worldPosition - coreCenter;
    float a = atan(p.y, p.x);
    bool tube = length(p.xy) > .5;
    float wave = sin(p.z * 24.0 - phase * 3.0 + a * 4.0 + sin(a * 5.0 + phase) * 1.5);
    float swirl = cos(a * 7.0 - p.z * 17.0 + phase * 2.0 + wave);
    float arc = tube ? pow(.5 + .5 * cos(p.x * 23.0 - phase * 7.0), 4.0)
                     : pow(.5 + .5 * sin(3.0 * wave + swirl), 3.0);
    vec3 glow = tube ? baseColor : mix(vec3(.26,.09,.83), vec3(.03,.87,1.), .5 + .5 * swirl);
    pixel = vec4(mix(glow * (.68 + .28 * arc), vec3(.88,1.,1.), arc * .89), 1.);
    return;
  }
  if (glass) {
    float facing = dot(view, normal);
    if (facing < 0.0) discard;
    float edge = pow(1.0 - facing, 3.0);
    pixel = vec4(mix(baseColor, vec3(.73, 1.0, .97), edge), .085 + edge * .44);
    return;
  }
  if (dot(view, normal) < 0.0) normal = -normal;
  vec3 key = normalize(vec3(-0.42, 0.55, 0.78));
  vec3 rim = normalize(vec3(0.68, -0.67, 0.56));
  float diffuse = max(0.0, dot(key, normal));
  float bounce = max(0.0, dot(rim, normal));
  float gloss = pow(max(0.0, dot(normalize(key + view), normal)), mix(24.0, 52.0, material.y));
  vec3 base = pow(baseColor, vec3(2.2));
  vec3 lit = base * (vec3(0.26, 0.33, 0.42) + diffuse * vec3(0.86, 0.89, 0.90)
      + bounce * vec3(0.13, 0.34, 0.39) + material.x * 3.4);
  lit += gloss * mix(vec3(0.073), base + vec3(.10), material.y);
  vec3 rgb = pow(clamp(lit, 0.0, 1.0), vec3(1.0 / 2.2));
  float fog = clamp((depth - 1.5) / 17.0, 0.0, 0.78);
  pixel = vec4(mix(rgb, vec3(.045, .081, .115), fog), 1.0);
}`;

const vertexStride = 14;

type MeshRange = { start: number; count: number; radius: number };

type MeshHeader = { vertexBytes: number; models: Record<string, MeshRange> };

export type ShipModel = {
  id: string;
  mesh: string;
  x: number;
  y: number;
  z?: number;
  flipped?: boolean;
  rotation?: number;
  widthScale?: number;
  heightScale?: number;
  state?: 'open' | 'closed';
  glass?: boolean;
};

function compile(gl: WebGL2RenderingContext, kind: number, source: string) {
  const shader = gl.createShader(kind);
  if (!shader) throw new Error('Could not allocate ship mesh shader');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? 'Ship mesh shader compilation failed');
  return shader;
}

export async function loadShipModelRenderer(url: string) {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { alpha: true, depth: true });
  if (!gl) return;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Ship mesh download failed (${response.status})`);
  const bytes = await response.arrayBuffer();
  const headerSize = new DataView(bytes).getUint32(0, true);
  const { vertexBytes, models }: MeshHeader = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, headerSize)));
  const vertexOffset = 4 + headerSize;

  const program = gl.createProgram();
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, vertexSource));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, fragmentSource));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? 'Ship mesh program link failed');
  gl.useProgram(program);

  const vertexArray = gl.createVertexArray();
  gl.bindVertexArray(vertexArray);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(bytes, vertexOffset, vertexBytes), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint8Array(bytes, vertexOffset + vertexBytes), gl.STATIC_DRAW);
  gl.vertexAttribPointer(0, 3, gl.SHORT, false, vertexStride, 0);
  gl.vertexAttribPointer(1, 3, gl.BYTE, true, vertexStride, 6);
  gl.vertexAttribPointer(2, 3, gl.UNSIGNED_BYTE, true, vertexStride, 9);
  gl.vertexAttribPointer(3, 2, gl.UNSIGNED_BYTE, true, vertexStride, 12);
  for (let location = 0; location < 4; location++) gl.enableVertexAttribArray(location);

  const horizonUniform = gl.getUniformLocation(program, 'horizonShift');
  const accentUniform = gl.getUniformLocation(program, 'suitAccent');
  const eyeUniform = gl.getUniformLocation(program, 'eye');
  const forwardUniform = gl.getUniformLocation(program, 'forward');
  const instanceUniform = gl.getUniformLocation(program, 'instancePosition');
  const scaleUniform = gl.getUniformLocation(program, 'modelScale');
  const rotationUniform = gl.getUniformLocation(program, 'modelRotation');
  const viewportUniform = gl.getUniformLocation(program, 'viewport');
  const phaseUniform = gl.getUniformLocation(program, 'phase');
  const coreUniform = gl.getUniformLocation(program, 'coreCenter');
  const glassUniform = gl.getUniformLocation(program, 'glass');
  const displayUniform = gl.getUniformLocation(program, 'isDisplay');
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
  gl.uniform1i(gl.getUniformLocation(program,'television'),1);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.uniform1i(gl.getUniformLocation(program, 'sceneDepth'), 0);
  gl.enable(gl.DEPTH_TEST);
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);
  let depthWidth = 0;
  let depthHeight = 0;

  return {
    available: () => !gl.isContextLost(),
    hasMesh: (name: string) => Object.hasOwn(models, name),
    draw(width: number, height: number, depth: Float32Array, x: number, y: number, z: number, heading: number, instances: ShipModel[], suitAccent?: number[], horizon = height / 2, screen?: HTMLCanvasElement) {
      if (gl.isContextLost()) return;
      if(screen){
        gl.activeTexture(gl.TEXTURE1);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,screen);
        gl.activeTexture(gl.TEXTURE0);
      }
      const columns = Math.ceil(width / 2);
      if (width !== canvas.width || height !== canvas.height) {
        canvas.width = width;
        canvas.height = height;
        gl.viewport(0, 0, width, height);
      }
      if (columns !== depthWidth || height !== depthHeight) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, columns, height, 0, gl.RED, gl.FLOAT, depth);
        depthWidth = columns;
        depthHeight = height;
      } else {
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, columns, height, gl.RED, gl.FLOAT, depth);
      }
      const forwardX = Math.cos(heading);
      const forwardY = Math.sin(heading);
      gl.uniform1f(horizonUniform, 1 - 2 * horizon / height);
      if (suitAccent) gl.uniform3fv(accentUniform, suitAccent);
      else gl.uniform3f(accentUniform, -1, -1, -1);
      gl.uniform3f(eyeUniform, x, y, z);
      gl.uniform2f(forwardUniform, forwardX, forwardY);
      gl.uniform2f(viewportUniform, width, height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const panes: { instance: ShipModel; depth: number }[] = [];
      gl.uniform1f(phaseUniform, -1);
      function drawInstance(instance: ShipModel) {
        gl.uniform1i(displayUniform, instance.mesh==='Lounge screen'?1:0);
        const core = instance.mesh === 'Plasma reactor';
        if (core) {
          gl.uniform1f(phaseUniform, (performance.now() / 1000) % (Math.PI * 200));
          gl.uniform3f(coreUniform, instance.x, instance.y, 0);
        }
        const mesh = models[instance.mesh];
        gl.uniform3f(instanceUniform, instance.x, instance.y, instance.z ?? 0);
        const angle = instance.rotation ?? (instance.flipped ? Math.PI : 0);
        gl.uniform2f(rotationUniform, Math.cos(angle), Math.sin(angle));
        gl.uniform2f(scaleUniform, instance.widthScale ?? 1, instance.heightScale ?? 1);
        gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_INT, mesh.start * 4);
        if (core) gl.uniform1f(phaseUniform, -1);
      }
      gl.uniform1i(glassUniform, 0);
      for (const instance of instances) {
        const mesh = models[instance.mesh];
        const dx = instance.x - x;
        const dy = instance.y - y;
        const forward = dx * forwardX + dy * forwardY;
        const radius = mesh.radius * 1.5;
        const sideways = -dx * forwardY + dy * forwardX;
        if (forward < -radius || forward > 45 + radius || Math.abs(sideways) - radius > (forward + radius) * width / (height * 2.8)) continue;
        if (instance.glass) panes.push({ instance, depth: forward });
        else drawInstance(instance);
      }
      if (panes.length) {
        gl.uniform1i(glassUniform, 1);
        gl.enable(gl.BLEND);
        gl.depthMask(false);
        panes.sort((a, b) => b.depth - a.depth);
        for (const { instance } of panes) drawInstance(instance);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }
      return canvas;
    },
  };
}
