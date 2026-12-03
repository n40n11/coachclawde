import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GPUComputationRenderer } from 'three/addons/misc/GPUComputationRenderer.js';
export default function createSimulation(scope) {
    const { renderer } = scope;
    const WIDTH = 256;
    const PARTICLE_COUNT = WIDTH * WIDTH;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, scope.width / scope.height, 0.1, 2000);
    camera.position.set(0, 2, 20);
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
            data[idx] = (Math.random() * 2.0 - 1.0) * 10.0;
            data[idx + 1] = (Math.random() * 2.0 - 1.0) * 10.0;
            data[idx + 2] = (Math.random() * 2.0 - 1.0) * 10.0;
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
        float idx = gl_FragCoord.y * resolution.x + gl_FragCoord.x;
        float total = resolution.x * resolution.y;
        float t = uTime * uSpeed;

        bool isFish = idx > total * 0.85;

        if (isFish) {
          float fi = idx - total * 0.85;
          float h1 = hash(vec2(fi, 1.0));
          float h2 = hash(vec2(fi, 2.0));
          float h3 = hash(vec2(fi, 3.0));
          float swimAngle = t * (0.5 + h1 * 0.5) + h2 * 6.28;
          float swimR = 3.0 + h3 * 6.0;
          float x = swimR * cos(swimAngle);
          float y = -1.0 + h1 * 6.0 + sin(t * 1.5 + h2 * 6.28) * 0.5;
          float z = swimR * sin(swimAngle);

          // Mouse attraction for fish
          vec3 fishPos = vec3(x, y, z);
          if (uMouseActive > 0.01) {
            vec3 toMouse = uMouse - fishPos;
            float mouseDist = length(toMouse);
            float mouseForce = uMouseActive * 0.3 / (mouseDist * mouseDist + 1.0);
            fishPos += toMouse * mouseForce;
          }

          gl_FragColor = vec4(fishPos, 0.9);
          return;
        }

        float colonyCount = 6.0;
        float perColony = total * 0.85 / colonyCount;
        float colony = floor(idx / perColony);
        float localIdx = mod(idx, perColony);

        float cx = (hash(vec2(colony, 0.0)) - 0.5) * 12.0;
        float cz = (hash(vec2(colony, 1.0)) - 0.5) * 12.0;
        float coralType = hash(vec2(colony, 2.0));

        vec3 pos = vec3(cx, -3.0, cz);
        float seed = localIdx;
        float segLen = 1.5;

        for (int level = 0; level < 6; level++) {
          float h = hash(vec2(seed, float(level)));
          seed = fract(seed * 5.13 + float(level) * 11.71);
          float angle = (h - 0.5) * 1.2;

          if (coralType < 0.33) {
            pos.y += segLen * 0.8;
            pos.x += sin(angle) * segLen * 0.3;
            pos.z += cos(angle + seed) * segLen * 0.3;
          } else if (coralType < 0.66) {
            float sa = h * 6.28;
            float sp = hash(vec2(seed + 3.0, float(level))) * 3.14159;
            pos.x += sin(sp) * cos(sa) * segLen * 0.4;
            pos.y += cos(sp) * segLen * 0.3 + 0.2;
            pos.z += sin(sp) * sin(sa) * segLen * 0.4;
          } else {
            pos.x += sin(angle) * segLen * 0.5;
            pos.y += segLen * 0.5;
            pos.z += (hash(vec2(seed, 7.0)) - 0.5) * 0.1;
          }
          segLen *= 0.75;
        }

        pos.x += sin(t * 0.8 + pos.y * 0.5 + colony) * 0.15;

        // Mouse attraction for coral
        if (uMouseActive > 0.01) {
          vec3 toMouse = uMouse - pos;
          float mouseDist = length(toMouse);
          float mouseForce = uMouseActive * 0.3 / (mouseDist * mouseDist + 1.0);
          pos += toMouse * mouseForce;
        }

        gl_FragColor = vec4(pos, colony / colonyCount);
      }
    `;
    const posVar = gpuCompute.addVariable('texturePosition', positionShader, posTex0);
    gpuCompute.setVariableDependencies(posVar, [posVar]);
    posVar.material.uniforms.uDt = { value: 0.03 };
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
        float w = posData.w;

        // Fish particles: bright yellow (w = 0.9 sentinel)
        // Coral particles: warm tones based on colony index (w = 0..1 range, colony/6)
        float hue, saturation, lightness;

        if (w > 0.85) {
          // Fish: bright yellow-gold
          hue = fract(0.12 + uHueShift);
          saturation = 0.9;
          lightness = 0.35;
        } else {
          // Coral: warm pinks, oranges, purples
          // Map colony index to warm hue range (pinks ~0.9-1.0, oranges ~0.05, purples ~0.8)
          hue = fract(0.9 + w * 0.25 + uHueShift);
          saturation = 0.6 + w * 0.2;
          lightness = 0.12 + w * 0.08;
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
            uPointSize: { value: 1.0 },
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
