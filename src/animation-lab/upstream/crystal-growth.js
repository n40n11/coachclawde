import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GPUComputationRenderer } from 'three/addons/misc/GPUComputationRenderer.js';
export default function createSimulation(scope) {
    const { renderer } = scope;
    const WIDTH = 256;
    const PARTICLE_COUNT = WIDTH * WIDTH;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, scope.width / scope.height, 0.1, 2000);
    camera.position.set(0, 10, 10);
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
            const angle = Math.random() * Math.PI * 2;
            const r = 3.0 + Math.random() * 9.0;
            data[idx] = r * Math.cos(angle);
            data[idx + 1] = (Math.random() - 0.5) * 0.5;
            data[idx + 2] = r * Math.sin(angle);
            if (i < 200) {
                const seedAngle = Math.random() * Math.PI * 2;
                const seedR = Math.random() * 0.5;
                data[idx] = seedR * Math.cos(seedAngle);
                data[idx + 1] = 0.0;
                data[idx + 2] = seedR * Math.sin(seedAngle);
                data[idx + 3] = 1.0;
            }
            else {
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
        // w: 0 = free particle, 1 = locked in crystal
        float locked = pos.w;

        float dt = uDt * uSpeed;
        float t = uTime;

        if (locked > 0.5) {
          // Locked particles stay put but gently pulse
          float pulse = 1.0 + 0.02 * sin(t * 2.0 + x * 0.5 + z * 0.5);
          gl_FragColor = vec4(x * pulse, y, z * pulse, 1.0);
          return;
        }

        // Free particle: random walk with inward drift
        vec2 seed = uv * 1000.0 + uFrame;
        float nx = (hash(seed) - 0.5) * 0.4;
        float nz = (hash(seed + 100.0) - 0.5) * 0.4;

        // Drift toward center
        float r = length(vec2(x, z));
        float inwardForce = 0.3;
        x += (-x / (r + 0.1) * inwardForce + nx) * dt;
        z += (-z / (r + 0.1) * inwardForce + nz) * dt;
        y += (hash(seed + 200.0) - 0.5) * 0.02;
        y *= 0.99; // flatten toward y=0

        // Crystal growth front: 6-fold symmetric boundary
        // The crystal grows outward over time
        float growthRadius = min(t * 0.3, 7.0);

        // 6-fold symmetry: compute angle mod 60 degrees
        float angle = atan(z, x);
        float symAngle = mod(angle + 3.14159, 1.0472) - 0.5236; // mod 60deg, centered

        // Dendritic arms: crystal boundary is farther along the arms
        float armExtension = 1.0 + 0.6 * cos(symAngle * 6.0);
        float crystalR = growthRadius * armExtension;

        // Sub-branches
        float subBranch = 0.3 * cos(symAngle * 18.0) * smoothstep(2.0, 5.0, growthRadius);
        crystalR += subBranch * growthRadius * 0.2;

        // Lock particle if it's inside the crystal boundary and close enough
        if (r < crystalR && r > crystalR * 0.7) {
          locked = 1.0;
        }

        // Reset free particles that get too close to center (already passed the front)
        if (r < crystalR * 0.5 && locked < 0.5) {
          float h1 = hash(seed + 300.0);
          float h2 = hash(seed + 400.0);
          float resetAngle = h1 * 6.28318;
          float resetR = 8.0 + h2 * 4.0;
          x = resetR * cos(resetAngle);
          z = resetR * sin(resetAngle);
        }

        // Mouse attraction
        if (uMouseActive > 0.01) {
          vec3 toMouse = uMouse - vec3(x, y, z);
          float mouseDist = length(toMouse);
          float mouseForce = uMouseActive * 0.3 / (mouseDist * mouseDist + 1.0);
          x += toMouse.x * mouseForce * dt;
          y += toMouse.y * mouseForce * dt;
          z += toMouse.z * mouseForce * dt;
        }

        gl_FragColor = vec4(x, y, z, locked);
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
        float locked = posData.w;

        // Locked particles: bright, colored by angle (6-fold rainbow)
        // Free particles: dim, monochrome
        float angle = atan(posData.z, posData.x);
        float hue;
        float saturation = 0.7;
        float lightness;
        if (locked > 0.5) {
          hue = fract(angle / 6.28318 * 6.0 * 0.166 + uHueShift); // 6 colors
          lightness = 0.12 + 0.2;
        } else {
          hue = 0.55; // dim blue
          lightness = 0.08;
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
            uScale: { value: 1.2 },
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
