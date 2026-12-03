import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GPUComputationRenderer } from 'three/addons/misc/GPUComputationRenderer.js';
export default function createSimulation(scope) {
    const { renderer } = scope;
    const WIDTH = 256;
    const PARTICLE_COUNT = WIDTH * WIDTH;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, scope.width / scope.height, 0.1, 2000);
    camera.position.set(5, 0, 15);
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

      #define PI 3.14159265359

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

        // 4 strands: original pair (unzipping) + 2 new daughter strands
        float strandGroup = floor(idx / (total / 4.0));
        float localIdx = mod(idx, total / 4.0);
        float localTotal = total / 4.0;

        // Position along the helix
        float along = localIdx / localTotal; // 0 to 1
        float helixPos = along * 20.0 - 10.0; // -10 to 10 along y axis

        // Replication fork position (moves along the helix)
        float forkY = mod(t * 1.5, 20.0) - 10.0;

        // Helix parameters
        float R = 1.5; // helix radius
        float pitch = 2.0; // turns per unit length
        float helixAngle = helixPos * pitch * 2.0 * PI;

        // Strand offsets (opposite sides of helix)
        float strandOffset = (mod(strandGroup, 2.0) < 1.0) ? 0.0 : PI;

        float x, y, z;
        y = helixPos;

        bool isOriginal = strandGroup < 2.0;

        if (isOriginal) {
          // Original strands: together before fork, separating after
          float separation = smoothstep(forkY - 1.0, forkY + 1.0, helixPos);
          float sepDist = separation * 2.0;
          float side = (strandGroup < 1.0) ? 1.0 : -1.0;

          x = R * cos(helixAngle + strandOffset) + side * sepDist;
          z = R * sin(helixAngle + strandOffset) * (1.0 - separation * 0.5);
        } else {
          // Daughter strands: only visible after the fork
          float visibility = smoothstep(forkY + 0.5, forkY + 2.0, helixPos);
          if (visibility < 0.01) {
            // Hide unformed daughter strand
            x = 0.0; y = -100.0; z = 0.0;
            gl_FragColor = vec4(x, y, z, 0.0);
            return;
          }

          float side = (strandGroup < 3.0) ? 1.0 : -1.0;
          float sepDist = 2.0;
          // New strand pairs with original
          float partnerOffset = (strandGroup < 3.0) ? PI : 0.0;

          x = R * cos(helixAngle + partnerOffset) + side * sepDist;
          z = R * sin(helixAngle + partnerOffset) * 0.5;
        }

        // Slight random spread for volume
        float spread = hash(vec2(idx, 5.0)) * 0.15;
        x += (hash(vec2(idx, 6.0)) - 0.5) * spread;
        z += (hash(vec2(idx, 7.0)) - 0.5) * spread;

        float nearFork = exp(-pow(helixPos - forkY, 2.0) * 0.5);

        // Mouse attraction
        vec3 p = vec3(x, y, z);
        if (uMouseActive > 0.01) {
          vec3 toMouse = uMouse - p;
          float mouseDist = length(toMouse);
          float mouseForce = uMouseActive * 0.3 / (mouseDist * mouseDist + 1.0);
          p += toMouse * mouseForce * uDt * uSpeed;
          x = p.x; y = p.y; z = p.z;
        }

        gl_FragColor = vec4(x, y, z, strandGroup / 4.0 + nearFork * 0.3);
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

        // Strand group from w: base strand info + nearFork brightness
        float strandVal = fract(w); // fractional part encodes nearFork boost
        float strandBase = w - strandVal;

        // Determine hue based on strand group
        // Original strands (0, 0.25) = blue/cyan, Daughter strands (0.5, 0.75) = green/magenta
        float hue;
        if (strandBase < 0.125) hue = 0.55; // strand 0: blue
        else if (strandBase < 0.375) hue = 0.48; // strand 1: cyan
        else if (strandBase < 0.625) hue = 0.33; // strand 2: green
        else hue = 0.85; // strand 3: magenta

        hue = fract(hue + uHueShift);

        // nearFork boosts brightness
        float nearFork = clamp(strandVal / 0.3, 0.0, 1.0);
        float saturation = 0.6 + nearFork * 0.2;
        float lightness = 0.12 + nearFork * 0.2;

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
