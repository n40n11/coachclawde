import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GPUComputationRenderer } from 'three/addons/misc/GPUComputationRenderer.js';
export default function createSimulation(scope) {
    const { renderer } = scope;
    const WIDTH = 256;
    const PARTICLE_COUNT = WIDTH * WIDTH;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, scope.width / scope.height, 0.1, 2000);
    camera.position.set(0, 0, 22);
    const orbitControls = scope.own(new OrbitControls(camera, renderer.domElement));
    orbitControls.enableDamping = true;
    orbitControls.dampingFactor = 0.05;
    orbitControls.autoRotate = true;
    orbitControls.autoRotateSpeed = 0.5;
    const gpuCompute = scope.own(new GPUComputationRenderer(WIDTH, WIDTH, renderer));
    const posTex0 = gpuCompute.createTexture();
    function seedTexture(tex) {
        const data = tex.image.data;
        for (let i = 0; i < PARTICLE_COUNT; i++) {
            const idx = i * 4;
            data[idx] = (Math.random() * 2.0 - 1.0) * 6.0;
            const sign = Math.random() > 0.5 ? 1.0 : -1.0;
            data[idx + 1] = sign * (2.0 + Math.random() * 6.0);
            data[idx + 2] = (Math.random() * 2.0 - 1.0) * 0.5;
            data[idx + 3] = 0;
        }
    }
    seedTexture(posTex0);
    const positionShader = `
      uniform vec3 uMouse;
      uniform float uMouseActive;
      uniform float uDt;
      uniform float uSpeed;
      uniform float uFrame;
      uniform float uTime;

      float hash(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }

      void main() {
        vec2 uv = gl_FragCoord.xy / resolution.xy;
        vec4 pos = texture2D(texturePosition, uv);
        float x = pos.x, y = pos.y, z = pos.z;

        float dt = uDt * uSpeed;
        float t = uTime;
        float idx = gl_FragCoord.y * resolution.x + gl_FragCoord.x;

        // Reconnection geometry:
        // Inflow from top and bottom (y-axis), outflow jets left and right (x-axis)
        // X-point at origin where reconnection occurs

        // Magnetic field: B = B0 * tanh(y/delta) in x-direction
        // This creates a current sheet at y=0
        float delta = 0.8; // current sheet thickness
        float B0 = 2.0;

        // Reconnection rate oscillates (bursty reconnection)
        float reconnRate = 0.5 + 0.4 * sin(t * 0.3);

        // Velocity field:
        // Inflow: vy = -reconnRate * y/|y| near the sheet
        // Outflow: vx = reconnRate * x near the X-point

        float dist_from_sheet = abs(y);
        float inflow_region = smoothstep(0.0, 3.0, dist_from_sheet);
        float outflow_region = smoothstep(3.0, 0.0, dist_from_sheet);

        // Inflow velocity (toward the current sheet)
        float vy_inflow = -sign(y) * reconnRate * 1.5 * inflow_region;

        // Outflow jets (away from X-point along x)
        float jet_speed = reconnRate * 4.0 * outflow_region;
        float vx_outflow = sign(x + 0.001) * jet_speed * exp(-y * y * 0.5);

        // Magnetic field line following (particles spiral along field lines)
        float Bx = B0 * tanh(y / delta);
        float By = -reconnRate * B0 * x / (abs(x) + 2.0);
        float Bmag = length(vec2(Bx, By)) + 0.01;

        // Combined velocity
        float vx = vx_outflow + Bx / Bmag * 0.5;
        float vy = vy_inflow + By / Bmag * 0.3;

        x += vx * dt;
        y += vy * dt;

        // Z: slight spread for 3D
        z += (hash(uv * 500.0 + uFrame) - 0.5) * 0.02;
        z *= 0.995;

        // Noise
        vec2 seed = uv * 1000.0 + uFrame;
        x += (hash(seed) - 0.5) * 0.02;
        y += (hash(seed + 100.0) - 0.5) * 0.02;

        // Reset particles that escape
        float r = length(vec2(x, y));
        if (r > 12.0 || abs(x) > 12.0) {
          // Respawn in inflow region (top or bottom)
          float h1 = hash(seed + 300.0);
          float h2 = hash(seed + 400.0);
          x = (h1 - 0.5) * 8.0;
          y = (h2 > 0.5 ? 1.0 : -1.0) * (4.0 + hash(seed + 500.0) * 4.0);
          z = (hash(seed + 600.0) - 0.5) * 1.0;
        }

        // Mouse attraction
        vec3 p = vec3(x, y, z);
        if (uMouseActive > 0.01) {
          vec3 toMouse = uMouse - p;
          float mouseDist = length(toMouse);
          float mouseForce = uMouseActive * 0.3 / (mouseDist * mouseDist + 1.0);
          p += toMouse * mouseForce * dt;
          x = p.x; y = p.y; z = p.z;
        }

        // Energy: particles near X-point are energized
        float energy = jet_speed / 4.0 + exp(-r * 0.3) * reconnRate;

        gl_FragColor = vec4(x, y, z, energy);
      }
    `;
    const posVar = gpuCompute.addVariable('texturePosition', positionShader, posTex0);
    gpuCompute.setVariableDependencies(posVar, [posVar]);
    posVar.material.uniforms.uDt = { value: 0.012 };
    posVar.material.uniforms.uSpeed = { value: 1.0 };
    posVar.material.uniforms.uFrame = { value: 0.0 };
    posVar.material.uniforms.uTime = { value: 0.0 };
    posVar.material.uniforms.uMouse = { value: new THREE.Vector3(0, 0, -1000) };
    posVar.material.uniforms.uMouseActive = { value: 0.0 };
    posVar.wrapS = THREE.RepeatWrapping;
    posVar.wrapT = THREE.RepeatWrapping;
    const err = gpuCompute.init();
    if (err !== null)
        throw new Error(err);
    const vertexShader = `
      uniform sampler2D uPositionTexture;
      uniform float uHueShift;
      uniform float uPointSize;
      uniform float uScale;
      attribute vec2 aTexCoord;
      varying vec3 vColor;

      vec3 hsl2rgb(float h, float s, float l) {
        float c = (1.0 - abs(2.0 * l - 1.0)) * s;
        float h6 = h * 6.0;
        float x = c * (1.0 - abs(mod(h6, 2.0) - 1.0));
        float m = l - c * 0.5;
        vec3 rgb;
        if (h6 < 1.0) rgb = vec3(c, x, 0.0);
        else if (h6 < 2.0) rgb = vec3(x, c, 0.0);
        else if (h6 < 3.0) rgb = vec3(0.0, c, x);
        else if (h6 < 4.0) rgb = vec3(0.0, x, c);
        else if (h6 < 5.0) rgb = vec3(x, 0.0, c);
        else rgb = vec3(c, 0.0, x);
        return rgb + m;
      }

      void main() {
        vec4 posData = texture2D(uPositionTexture, aTexCoord);
        vec3 pos = posData.xyz * uScale;
        float energy = posData.w;

        // Color: energy-based — high energy near X-point = bright yellow-white, inflow = cool blue
        float hue = fract(mix(0.6, 0.12, clamp(energy, 0.0, 1.0)) + uHueShift);
        float saturation = 0.6 - energy * 0.2;
        float lightness = 0.08 + min(energy * 0.3, 0.35);

        vColor = hsl2rgb(hue, saturation, lightness);

        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        gl_PointSize = uPointSize * (55.0 / -mvPosition.z);
        gl_PointSize = max(gl_PointSize, 0.3);
        gl_Position = projectionMatrix * mvPosition;
      }
    `;
    const fragmentShader = `
      varying vec3 vColor;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        if (d > 1.0) discard;
        // Soft gaussian falloff with bright core
        float glow = exp(-d * d * 3.0);
        float core = exp(-d * d * 12.0);
        float alpha = (glow * 0.15 + core * 0.3);
        // Slight color boost at core (hotter center)
        vec3 col = vColor + core * 0.15;
        gl_FragColor = vec4(col, alpha);
      }
    `;
    const geometry = new THREE.BufferGeometry();
    const texCoords = new Float32Array(PARTICLE_COUNT * 2);
    for (let j = 0; j < WIDTH; j++) {
        for (let i = 0; i < WIDTH; i++) {
            const idx = (j * WIDTH + i) * 2;
            texCoords[idx] = (i + 0.5) / WIDTH;
            texCoords[idx + 1] = (j + 0.5) / WIDTH;
        }
    }
    const dummyPositions = new Float32Array(PARTICLE_COUNT * 3);
    geometry.setAttribute('position', new THREE.BufferAttribute(dummyPositions, 3));
    geometry.setAttribute('aTexCoord', new THREE.BufferAttribute(texCoords, 2));
    const material = new THREE.ShaderMaterial({
        vertexShader,
        fragmentShader,
        uniforms: {
            uPositionTexture: { value: null },
            uHueShift: { value: 0.0 },
            uPointSize: { value: 1.5 },
            uScale: { value: 1.0 },
        },
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
    });
    const points = new THREE.Points(geometry, material);
    const pivot = new THREE.Group();
    pivot.add(points);
    scene.add(pivot);
    const { speedSlider, sizeSlider, hueSlider } = scope;
    const mouse = new THREE.Vector2();
    const mouse3D = new THREE.Vector3();
    const raycaster = new THREE.Raycaster();
    let mouseActive = false;
    scope.listen('mousemove', (e) => {
        mouse.x = (e.offsetX / scope.width) * 2 - 1;
        mouse.y = -(e.offsetY / scope.height) * 2 + 1;
        mouseActive = true;
        raycaster.setFromCamera(mouse, camera);
        mouse3D.copy(raycaster.ray.direction).multiplyScalar(15).add(camera.position);
    });
    scope.listen('mouseleave', () => { mouseActive = false; });
    function advance(now, delta) {
        posVar.material.uniforms.uSpeed.value = parseFloat(speedSlider.value);
        posVar.material.uniforms.uFrame.value += 1.0;
        posVar.material.uniforms.uTime.value += 0.016 * parseFloat(speedSlider.value);
        material.uniforms.uHueShift.value = parseFloat(hueSlider.value);
        material.uniforms.uPointSize.value = parseFloat(sizeSlider.value);
        if (mouseActive) {
            posVar.material.uniforms.uMouse.value.copy(mouse3D);
            posVar.material.uniforms.uMouseActive.value = 1.0;
        }
        else {
            posVar.material.uniforms.uMouseActive.value *= 0.95;
        }
        gpuCompute.compute();
        material.uniforms.uPositionTexture.value =
            gpuCompute.getCurrentRenderTarget(posVar).texture;
        pivot.rotation.x += 0.0008;
        orbitControls.update();
    }
    return { scene, camera, points, orbitControls, advance };
}
