import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GPUComputationRenderer } from 'three/addons/misc/GPUComputationRenderer.js';
export default function createSimulation(scope) {
    const { renderer } = scope;
    const WIDTH = 256;
    const PARTICLE_COUNT = WIDTH * WIDTH;
    const HELIX_RADIUS = 2.0;
    const HELIX_PITCH = 2.5;
    const T_MAX = 6.0 * Math.PI;
    const TOTAL_HEIGHT = T_MAX * HELIX_PITCH / (2.0 * Math.PI);
    const BRIDGE_FRACTION = 0.1;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, scope.width / scope.height, 0.1, 2000);
    camera.position.set(0, 0, 18);
    const orbitControls = scope.own(new OrbitControls(camera, renderer.domElement));
    orbitControls.enableDamping = true;
    orbitControls.dampingFactor = 0.05;
    orbitControls.autoRotate = true;
    orbitControls.autoRotateSpeed = 0.8;
    const gpuCompute = scope.own(new GPUComputationRenderer(WIDTH, WIDTH, renderer));
    const seedTex = gpuCompute.createTexture();
    const posTex0 = gpuCompute.createTexture();
    function initSeedData(tex) {
        const data = tex.image.data;
        for (let i = 0; i < PARTICLE_COUNT; i++) {
            const idx = i * 4;
            const isBridge = Math.random() < BRIDGE_FRACTION;
            const tParam = (i / PARTICLE_COUNT) * T_MAX;
            const strandId = isBridge ? 0.0 : (Math.random() < 0.5 ? 0.0 : 1.0);
            const normIndex = Math.random();
            data[idx] = tParam;
            data[idx + 1] = strandId;
            data[idx + 2] = isBridge ? 1.0 : 0.0;
            data[idx + 3] = normIndex;
        }
    }
    function initPositionData(posTex, seedTexRef) {
        const posData = posTex.image.data;
        const seedData = seedTexRef.image.data;
        for (let i = 0; i < PARTICLE_COUNT; i++) {
            const si = i * 4;
            const tParam = seedData[si];
            const strandId = seedData[si + 1];
            const bridgeFlag = seedData[si + 2];
            const normIndex = seedData[si + 3];
            let x, y, z;
            if (bridgeFlag > 0.5) {
                const x0 = HELIX_RADIUS * Math.cos(tParam);
                const z0 = HELIX_RADIUS * Math.sin(tParam);
                const x1 = HELIX_RADIUS * Math.cos(tParam + Math.PI);
                const z1 = HELIX_RADIUS * Math.sin(tParam + Math.PI);
                const yVal = tParam * HELIX_PITCH / (2.0 * Math.PI) - TOTAL_HEIGHT / 2.0;
                x = x0 + (x1 - x0) * normIndex;
                y = yVal;
                z = z0 + (z1 - z0) * normIndex;
            }
            else {
                const angle = tParam + strandId * Math.PI;
                x = HELIX_RADIUS * Math.cos(angle);
                z = HELIX_RADIUS * Math.sin(angle);
                y = tParam * HELIX_PITCH / (2.0 * Math.PI) - TOTAL_HEIGHT / 2.0;
            }
            const pi = i * 4;
            posData[pi] = x;
            posData[pi + 1] = y;
            posData[pi + 2] = z;
            posData[pi + 3] = seedData[si + 2];
        }
    }
    initSeedData(seedTex);
    initPositionData(posTex0, seedTex);
    const positionShader = `
      uniform float uTime;
      uniform float uSpeed;
      uniform float uFrame;
      uniform sampler2D uSeedTexture;

      // Simple GPU-friendly hash noise
      float hash(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }

      float noise(vec2 p) {
        return hash(p) * 2.0 - 1.0; // range [-1, 1]
      }

      void main() {
        vec2 uv = gl_FragCoord.xy / resolution.xy;

        // Read seed data: (t_param, strand_id, bridge_flag, norm_index)
        vec4 seed = texture2D(uSeedTexture, uv);
        float tParam = seed.x;
        float strandId = seed.y;
        float bridgeFlag = seed.z;
        float normIndex = seed.w;

        // Helix parameters
        float R = 2.0;
        float pitch = 2.5;
        float tMax = 6.0 * 3.14159265;
        float totalHeight = tMax * pitch / (2.0 * 3.14159265);

        // Slowly scroll the helix
        float t = tParam + uTime * 0.3 * uSpeed;

        // Compute strand 0 position
        float x0 = R * cos(t);
        float z0 = R * sin(t);
        float yVal = tParam * pitch / (2.0 * 3.14159265) - totalHeight * 0.5;

        // Compute strand 1 position (offset by PI)
        float x1 = R * cos(t + 3.14159265);
        float z1 = R * sin(t + 3.14159265);

        float x, y, z;

        if (bridgeFlag > 0.5) {
          // Bridge particle: interpolate between strand 0 and strand 1
          x = mix(x0, x1, normIndex);
          y = yVal;
          z = mix(z0, z1, normIndex);
        } else {
          // Strand particle
          float angle = t + strandId * 3.14159265;
          x = R * cos(angle);
          z = R * sin(angle);
          y = yVal;
        }

        // Add very subtle noise
        vec2 noiseSeed = uv * 1000.0 + uFrame;
        x += noise(noiseSeed) * 0.015;
        y += noise(noiseSeed + 100.0) * 0.015;
        z += noise(noiseSeed + 200.0) * 0.015;

        // Pack bridge_flag into w for coloring in vertex shader
        gl_FragColor = vec4(x, y, z, bridgeFlag + strandId * 2.0);
      }
    `;
    const posVar = gpuCompute.addVariable('texturePosition', positionShader, posTex0);
    gpuCompute.setVariableDependencies(posVar, [posVar]);
    posVar.material.uniforms.uTime = { value: 0.0 };
    posVar.material.uniforms.uSpeed = { value: 1.0 };
    posVar.material.uniforms.uFrame = { value: 0.0 };
    posVar.material.uniforms.uSeedTexture = { value: seedTex };
    posVar.wrapS = THREE.RepeatWrapping;
    posVar.wrapT = THREE.RepeatWrapping;
    const err = gpuCompute.init();
    if (err !== null) {
        throw new Error(err);
    }
    const vertexShader = `
      uniform vec3 uMouseWorld;
      uniform float uMouseStrength;
      uniform sampler2D uPositionTexture;
      uniform float uHueShift;
      uniform float uPointSize;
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
        vec3 pos = posData.xyz;
        // Mouse displacement
        vec3 toM = uMouseWorld - pos;
        float mDist = length(toM);
        pos += toM * uMouseStrength * 0.5 / (mDist * mDist + 2.0);

        // Decode w channel: bridgeFlag + strandId * 2.0
        // bridge: w = 1.0 (strand0) or 3.0 (strand0, but bridges use strand0)
        // strand0: w = 0.0
        // strand1: w = 2.0
        float packed = posData.w;
        float bridgeFlag = step(0.5, mod(packed, 2.0));
        float strandId = floor(packed / 2.0);

        float hue;
        float saturation = 0.8;
        float lightness;

        if (bridgeFlag > 0.5) {
          // Bridge particles: white/yellow
          hue = fract(0.15 + uHueShift); // yellow hue
          saturation = 0.3;
          lightness = 0.15;
        } else if (strandId < 0.5) {
          // Strand 0: cyan hues
          hue = fract(0.5 + uHueShift);
          lightness = 0.08 + 0.07;
        } else {
          // Strand 1: magenta hues
          hue = fract(0.85 + uHueShift);
          lightness = 0.08 + 0.07;
        }

        vColor = hsl2rgb(hue, saturation, lightness);

        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        gl_PointSize = uPointSize * (40.0 / -mvPosition.z);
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
            uMouseWorld: { value: new THREE.Vector3(0, 0, -1000) },
            uMouseStrength: { value: 0.0 },
            uPositionTexture: { value: null },
            uHueShift: { value: 0.0 },
            uPointSize: { value: 1.0 },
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
        posVar.material.uniforms.uTime.value += 0.016;
        posVar.material.uniforms.uFrame.value += 1.0;
        material.uniforms.uHueShift.value = parseFloat(hueSlider.value);
        material.uniforms.uPointSize.value = parseFloat(sizeSlider.value);
        if (mouseActive) {
            material.uniforms.uMouseWorld.value.copy(mouse3D);
            material.uniforms.uMouseStrength.value = 1.0;
        }
        else {
            material.uniforms.uMouseStrength.value *= 0.95;
        }
        gpuCompute.compute();
        material.uniforms.uPositionTexture.value =
            gpuCompute.getCurrentRenderTarget(posVar).texture;
        pivot.rotation.x += 0.0008;
        orbitControls.update();
    }
    return { scene, camera, points, orbitControls, advance };
}
