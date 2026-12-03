import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GPUComputationRenderer } from 'three/addons/misc/GPUComputationRenderer.js';
export default function createSimulation(scope) {
    const { renderer } = scope;
    const WIDTH = 256;
    const PARTICLE_COUNT = WIDTH * WIDTH;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, scope.width / scope.height, 0.1, 2000);
    camera.position.set(0, 5, 30);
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
            const isPredator = Math.random() < 0.1;
            if (isPredator) {
                data[idx] = (Math.random() * 2.0 - 1.0) * 12.0;
                data[idx + 1] = (Math.random() * 2.0 - 1.0) * 6.0;
                data[idx + 2] = (Math.random() * 2.0 - 1.0) * 12.0;
                data[idx + 3] = 1.0;
            }
            else {
                const theta = Math.random() * Math.PI * 2;
                const phi = Math.acos(2.0 * Math.random() - 1.0);
                const r = Math.cbrt(Math.random()) * 3.0;
                data[idx] = r * Math.sin(phi) * Math.cos(theta);
                data[idx + 1] = r * Math.sin(phi) * Math.sin(theta);
                data[idx + 2] = r * Math.cos(phi);
                data[idx + 3] = 0.0;
            }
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
        // w: species (0 = prey, 1 = predator)
        float species = pos.w;

        float dt = uDt * uSpeed;
        float t = uTime;
        float idx = gl_FragCoord.y * resolution.x + gl_FragCoord.x;

        // Flock center (prey target) — moves on a Lissajous path
        vec3 flockCenter = vec3(
          6.0 * sin(t * 0.2) * cos(t * 0.13),
          3.0 * sin(t * 0.17),
          6.0 * cos(t * 0.19) * sin(t * 0.11)
        );

        // Predator positions (3 predators that orbit the flock)
        vec3 pred1 = flockCenter + vec3(8.0 * cos(t * 0.3), 2.0 * sin(t * 0.5), 8.0 * sin(t * 0.3));
        vec3 pred2 = flockCenter + vec3(-7.0 * sin(t * 0.25), -3.0 * cos(t * 0.4), 6.0 * cos(t * 0.35));
        vec3 pred3 = flockCenter + vec3(5.0 * sin(t * 0.35), 4.0 * sin(t * 0.28), -7.0 * cos(t * 0.32));

        if (species < 0.5) {
          // === PREY BEHAVIOR ===
          // Cohesion: move toward flock center
          vec3 toFlock = flockCenter - vec3(x, y, z);
          float dist = length(toFlock);
          vec3 cohesion = toFlock / (dist + 1.0) * 2.0;

          // Flee from nearest predator
          vec3 flee = vec3(0.0);
          vec3 preds[3];
          preds[0] = pred1; preds[1] = pred2; preds[2] = pred3;
          for (int i = 0; i < 3; i++) {
            vec3 away = vec3(x, y, z) - preds[i];
            float predDist = length(away);
            if (predDist < 6.0) {
              flee += away / (predDist * predDist + 0.5) * 8.0;
            }
          }

          // Wander
          float n1 = hash(vec2(idx * 0.001, floor(t * 3.0)));
          float n2 = hash(vec2(idx * 0.001 + 50.0, floor(t * 3.0)));
          float n3 = hash(vec2(idx * 0.001 + 100.0, floor(t * 3.0)));
          vec3 wander = vec3(n1 - 0.5, n2 - 0.5, n3 - 0.5) * 2.0;

          vec3 vel = cohesion + flee + wander * 0.2;
          x += vel.x * dt;
          y += vel.y * dt;
          z += vel.z * dt;

        } else {
          // === PREDATOR BEHAVIOR ===
          // Which predator is this? (cycle through 3 predator positions)
          float predIdx = mod(idx, 3.0);
          vec3 target;
          if (predIdx < 1.0) target = pred1;
          else if (predIdx < 2.0) target = pred2;
          else target = pred3;

          // Spread around the target predator position
          float h1 = hash(vec2(idx, 1.0));
          float h2 = hash(vec2(idx, 2.0));
          float spreadR = 0.5 + h1 * 1.5;
          float spreadA = h2 * 6.28318 + t * 2.0;

          x = target.x + spreadR * cos(spreadA);
          y = target.y + spreadR * sin(spreadA) * 0.5;
          z = target.z + spreadR * sin(spreadA + 1.57);
        }

        // Noise
        vec2 seed = uv * 1000.0 + uFrame;
        x += (hash(seed) - 0.5) * 0.01;
        y += (hash(seed + 100.0) - 0.5) * 0.01;
        z += (hash(seed + 200.0) - 0.5) * 0.01;

        // Mouse attraction
        if (uMouseActive > 0.01) {
          vec3 p = vec3(x, y, z);
          vec3 toMouse = uMouse - p;
          float mouseDist = length(toMouse);
          float mouseForce = uMouseActive * 0.3 / (mouseDist * mouseDist + 1.0);
          x += toMouse.x * mouseForce * dt;
          y += toMouse.y * mouseForce * dt;
          z += toMouse.z * mouseForce * dt;
        }

        gl_FragColor = vec4(x, y, z, species);
      }
    `;
    const posVar = gpuCompute.addVariable('texturePosition', positionShader, posTex0);
    gpuCompute.setVariableDependencies(posVar, [posVar]);
    posVar.material.uniforms.uDt = { value: 0.02 };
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
        float species = posData.w;

        // Color by species: prey = cool cyan-green, predators = warm red-orange
        float hue, saturation, lightness;
        if (species < 0.5) {
          // Prey: cyan-green
          hue = fract(0.45 + uHueShift);
          saturation = 0.6;
          lightness = 0.12 + 0.12;
        } else {
          // Predator: red-orange, brighter
          hue = fract(0.03 + uHueShift);
          saturation = 0.7;
          lightness = 0.12 + 0.25;
        }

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
