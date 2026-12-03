import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GPUComputationRenderer } from 'three/addons/misc/GPUComputationRenderer.js';
export default function createSimulation(scope) {
    const { renderer } = scope;
    const WIDTH = 256;
    const PARTICLE_COUNT = WIDTH * WIDTH;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, scope.width / scope.height, 0.1, 2000);
    camera.position.set(0, 0, 25);
    const orbitControls = scope.own(new OrbitControls(camera, renderer.domElement));
    orbitControls.enableDamping = true;
    orbitControls.dampingFactor = 0.05;
    orbitControls.autoRotate = true;
    orbitControls.autoRotateSpeed = 0.5;
    const gpuCompute = scope.own(new GPUComputationRenderer(WIDTH, WIDTH, renderer));
    const posTex0 = gpuCompute.createTexture();
    function seedTexture(tex) {
        const data = tex.image.data;
        const R = 3.0;
        const circlesCount = 19;
        const perCircle = Math.floor(PARTICLE_COUNT / circlesCount);
        for (let i = 0; i < PARTICLE_COUNT; i++) {
            const circleIdx = Math.floor(i / perCircle);
            const particleInCircle = i % perCircle;
            const cIdx = Math.min(circleIdx, circlesCount - 1);
            let cx = 0, cy = 0;
            if (cIdx === 0) {
                cx = 0;
                cy = 0;
            }
            else if (cIdx < 7) {
                const angle = (cIdx - 1) / 6 * Math.PI * 2;
                cx = R * Math.cos(angle);
                cy = R * Math.sin(angle);
            }
            else {
                const angle = (cIdx - 7) / 12 * Math.PI * 2;
                const outerR = R * 2.0;
                cx = outerR * Math.cos(angle);
                cy = outerR * Math.sin(angle);
            }
            const t = particleInCircle / perCircle * Math.PI * 2;
            const px = cx + R * Math.cos(t);
            const py = cy + R * Math.sin(t);
            const pz = Math.sin(cIdx * 0.7) * 2.0;
            const idx = i * 4;
            data[idx] = px;
            data[idx + 1] = py;
            data[idx + 2] = pz;
            data[idx + 3] = 0;
        }
    }
    seedTexture(posTex0);
    const positionShader = `
      uniform float uTime;
      uniform float uSpeed;

      void main() {
        vec2 uv = gl_FragCoord.xy / resolution.xy;

        float idx = gl_FragCoord.y * resolution.x + gl_FragCoord.x;
        float total = resolution.x * resolution.y;

        // 19 circles in the Flower of Life pattern
        float circlesCount = 19.0;
        float perCircle = total / circlesCount;
        float circleIdx = floor(idx / perCircle);
        float particleInCircle = mod(idx, perCircle);

        // Clamp circle index
        circleIdx = min(circleIdx, circlesCount - 1.0);

        // Circle centers in the Flower of Life arrangement
        float R = 3.0;
        float angle;
        float cx = 0.0, cy = 0.0;

        if (circleIdx < 1.0) {
            cx = 0.0; cy = 0.0;
        } else if (circleIdx < 7.0) {
            angle = (circleIdx - 1.0) / 6.0 * 6.28318;
            cx = R * cos(angle); cy = R * sin(angle);
        } else {
            angle = (circleIdx - 7.0) / 12.0 * 6.28318;
            float outerR = R * 2.0;
            cx = outerR * cos(angle); cy = outerR * sin(angle);
        }

        // Particle position on its circle
        float t = particleInCircle / perCircle * 6.28318;
        float px = cx + R * cos(t + uTime * 0.2 * uSpeed);
        float py = cy + R * sin(t + uTime * 0.2 * uSpeed);

        // 3D depth: each circle oscillates in z
        float pz = sin(circleIdx * 0.7 + uTime * 0.3 * uSpeed) * 2.0;

        float speed = abs(sin(t * 3.0 + uTime));

        gl_FragColor = vec4(px, py, pz, speed);
      }
    `;
    const posVar = gpuCompute.addVariable('texturePosition', positionShader, posTex0);
    gpuCompute.setVariableDependencies(posVar, [posVar]);
    posVar.material.uniforms.uTime = { value: 0.0 };
    posVar.material.uniforms.uSpeed = { value: 1.0 };
    posVar.wrapS = THREE.RepeatWrapping;
    posVar.wrapT = THREE.RepeatWrapping;
    const err = gpuCompute.init();
    if (err !== null)
        throw new Error(err);
    const vertexShader = `
      uniform vec3 uMouseWorld;
      uniform float uMouseStrength;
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
        float x = posData.x;
        float y = posData.y;
        float z = posData.z;
        float speed = posData.w;

        vec3 pos = vec3(x, y, z) * uScale;
        // Mouse displacement
        vec3 toM = uMouseWorld - pos;
        float mDist = length(toM);
        pos += toM * uMouseStrength * 0.5 / (mDist * mDist + 2.0);

        // Color: golden/warm palette using circle index for hue variation
        // Derive circle index from texture coordinate
        float idx = aTexCoord.y * 256.0 * 256.0 + aTexCoord.x * 256.0;
        float total = 256.0 * 256.0;
        float circleIdx = floor(idx / (total / 19.0));
        float particleT = mod(idx, total / 19.0) / (total / 19.0);

        // Hue in golden/amber range: 0.08-0.15
        float hue = fract(0.08 + circleIdx * 0.004 + particleT * 0.03 + uHueShift);
        float saturation = 0.85;
        float lightness = 0.12 + speed * 0.15;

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
            uMouseWorld: { value: new THREE.Vector3(0, 0, -1000) },
            uMouseStrength: { value: 0.0 },
            uPositionTexture: { value: null },
            uHueShift: { value: 0.0 },
            uPointSize: { value: 1.5 },
            uScale: { value: 1.4 },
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
        posVar.material.uniforms.uTime.value = now * 0.001;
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
