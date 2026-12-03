import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GPUComputationRenderer } from 'three/addons/misc/GPUComputationRenderer.js';
export default function createSimulation(scope) {
    const { renderer } = scope;
    const WIDTH = 256;
    const PARTICLE_COUNT = WIDTH * WIDTH;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, scope.width / scope.height, 0.1, 2000);
    camera.position.set(0, 3, 30);
    const orbitControls = scope.own(new OrbitControls(camera, renderer.domElement));
    orbitControls.enableDamping = true;
    orbitControls.dampingFactor = 0.05;
    orbitControls.autoRotate = true;
    orbitControls.autoRotateSpeed = 0.5;
    const gpuCompute = scope.own(new GPUComputationRenderer(WIDTH, WIDTH, renderer));
    const posTex0 = gpuCompute.createTexture();
    function seedTexture(tex) {
        const data = tex.image.data;
        const golden = 1.6180339887;
        for (let i = 0; i < PARTICLE_COUNT; i++) {
            const theta = 2.0 * Math.PI * i / golden;
            const phi = Math.acos(1.0 - 2.0 * (i + 0.5) / PARTICLE_COUNT);
            const R = 5.0;
            const x = R * Math.cos(theta) * Math.sin(phi);
            const y = R * Math.sin(theta) * Math.sin(phi);
            const z = R * Math.cos(phi);
            const idx = i * 4;
            data[idx] = x;
            data[idx + 1] = y;
            data[idx + 2] = z;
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

        // Distribute particles on sphere using golden ratio
        float golden = 1.6180339887;
        float theta = 2.0 * 3.14159 * idx / golden; // longitude
        float phi = acos(1.0 - 2.0 * (idx + 0.5) / total); // latitude

        float t = uTime * uSpeed;

        // Animated superformula parameters
        float m1 = 6.0 + 2.0 * sin(t * 0.15);
        float n1_1 = 1.0 + 0.5 * sin(t * 0.2);
        float n2_1 = 1.0 + 0.3 * cos(t * 0.25);
        float n3_1 = 1.0 + 0.3 * sin(t * 0.18);

        float m2 = 4.0 + 2.0 * cos(t * 0.12);
        float n1_2 = 1.0 + 0.5 * cos(t * 0.22);
        float n2_2 = 1.0 + 0.3 * sin(t * 0.28);
        float n3_2 = 1.0 + 0.3 * cos(t * 0.16);

        // Superformula for theta (longitude)
        float ct = cos(m1 * theta / 4.0);
        float st = sin(m1 * theta / 4.0);
        float r1 = pow(pow(abs(ct), n2_1) + pow(abs(st), n3_1), -1.0 / n1_1);

        // Superformula for phi (latitude)
        float cp = cos(m2 * phi / 4.0);
        float sp = sin(m2 * phi / 4.0);
        float r2 = pow(pow(abs(cp), n2_2) + pow(abs(sp), n3_2), -1.0 / n1_2);

        float R = 5.0;
        float x = R * r1 * cos(theta) * r2 * cos(phi);
        float y = R * r1 * sin(theta) * r2 * cos(phi);
        float z = R * r2 * sin(phi);

        float displacement = abs(r1 * r2 - 1.0);
        gl_FragColor = vec4(x, y, z, displacement);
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
        float displacement = posData.w;

        vec3 pos = vec3(x, y, z) * uScale;
        // Mouse displacement
        vec3 toM = uMouseWorld - pos;
        float mDist = length(toM);
        pos += toM * uMouseStrength * 0.5 / (mDist * mDist + 2.0);

        // Color: displacement from unit sphere -> hue (smooth rainbow)
        // latitude for secondary variation
        float phi = acos(clamp(z / max(length(vec3(x, y, z)), 0.001), -1.0, 1.0));
        float hue = fract(displacement * 1.5 + phi * 0.15 + uHueShift);
        float saturation = 0.85;
        float lightness = 0.12 + min(displacement * 0.4, 0.25);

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
        posVar.material.uniforms.uTime.value += 0.016;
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
