import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GPUComputationRenderer } from 'three/addons/misc/GPUComputationRenderer.js';
export default function createSimulation(scope) {
    const { renderer } = scope;
    const WIDTH = 256;
    const PARTICLE_COUNT = WIDTH * WIDTH;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, scope.width / scope.height, 0.1, 2000);
    camera.position.set(0, 3, 16);
    const orbitControls = scope.own(new OrbitControls(camera, renderer.domElement));
    orbitControls.enableDamping = true;
    orbitControls.dampingFactor = 0.05;
    orbitControls.autoRotate = true;
    orbitControls.autoRotateSpeed = 0.5;
    const gpuCompute = scope.own(new GPUComputationRenderer(WIDTH, WIDTH, renderer));
    const posTex0 = gpuCompute.createTexture();
    function seedTexture(tex) {
        const data = tex.image.data;
        const PI = Math.PI;
        const golden = 1.6180339887;
        const R = 4.0;
        const r = 1.2;
        for (let i = 0; i < PARTICLE_COUNT; i++) {
            const idx = i * 4;
            const u = (i * golden % 1.0) * 2.0 * PI;
            const v = (i * golden * golden % 1.0) * 2.0 * PI;
            const cx = 0.3 * R * (Math.sin(u) + 2.0 * Math.sin(2.0 * u));
            const cy = 0.3 * R * (Math.cos(u) - 2.0 * Math.cos(2.0 * u));
            const cz = 0.3 * R * (-Math.sin(3.0 * u)) * 0.8;
            const du = 0.001;
            const cx2 = 0.3 * R * (Math.sin(u + du) + 2.0 * Math.sin(2.0 * (u + du)));
            const cy2 = 0.3 * R * (Math.cos(u + du) - 2.0 * Math.cos(2.0 * (u + du)));
            const cz2 = 0.3 * R * (-Math.sin(3.0 * (u + du))) * 0.8;
            let tx = cx2 - cx, ty = cy2 - cy, tz = cz2 - cz;
            const tLen = Math.sqrt(tx * tx + ty * ty + tz * tz);
            tx /= tLen;
            ty /= tLen;
            tz /= tLen;
            let nx = ty * 0.0 - tz * 1.0;
            let ny = tz * 0.0 - tx * 0.0;
            let nz = tx * 1.0 - ty * 0.0;
            nx = tz * 0.0 - ty * 0.0;
            nx = -tz;
            ny = 0;
            nz = tx;
            const nLen = Math.sqrt(nx * nx + ny * ny + nz * nz);
            if (nLen > 0.0001) {
                nx /= nLen;
                ny /= nLen;
                nz /= nLen;
            }
            const bx = ty * nz - tz * ny;
            const by = tz * nx - tx * nz;
            const bz = tx * ny - ty * nx;
            const tubeR = r * (0.3 + 0.7 * ((i * 0.000137) % 1.0));
            const px = cx + tubeR * (nx * Math.cos(v) + bx * Math.sin(v));
            const py = cy + tubeR * (ny * Math.cos(v) + by * Math.sin(v));
            const pz = cz + tubeR * (nz * Math.cos(v) + bz * Math.sin(v));
            const speed = (u / (2.0 * PI)) % 1.0;
            data[idx] = px;
            data[idx + 1] = py;
            data[idx + 2] = pz;
            data[idx + 3] = speed;
        }
    }
    seedTexture(posTex0);
    const positionShader = `
      uniform float uTime;
      uniform float uSpeed;
      uniform vec3 uMouse;
      uniform float uMouseActive;

      #define PI 3.14159265359

      void main() {
        vec2 uv = gl_FragCoord.xy / resolution.xy;
        float idx = gl_FragCoord.y * resolution.x + gl_FragCoord.x;
        float total = resolution.x * resolution.y;
        float golden = 1.6180339887;

        // Each particle: position along the knot (u) + tube cross-section (v, w)
        float u = fract(idx * golden) * 2.0 * PI;
        float v = fract(idx * golden * golden) * 2.0 * PI;

        // Animate: particles flow along the knot
        u += uTime * 0.5 * uSpeed;

        // Trefoil knot parametric equations
        float R = 4.0;
        float r = 1.2;

        // Knot center curve: trefoil
        float cx = R * (sin(u) + 2.0 * sin(2.0 * u));
        float cy = R * (cos(u) - 2.0 * cos(2.0 * u));
        float cz = R * (-sin(3.0 * u)) * 0.8;

        // Scale down
        cx *= 0.3; cy *= 0.3; cz *= 0.3;

        // Compute tangent, normal, binormal (Frenet frame)
        float du = 0.001;
        float cx2 = 0.3 * R * (sin(u+du) + 2.0 * sin(2.0*(u+du)));
        float cy2 = 0.3 * R * (cos(u+du) - 2.0 * cos(2.0*(u+du)));
        float cz2 = 0.3 * R * (-sin(3.0*(u+du))) * 0.8;

        vec3 T = normalize(vec3(cx2-cx, cy2-cy, cz2-cz));
        vec3 up = vec3(0.0, 1.0, 0.0);
        vec3 N = normalize(cross(T, up));
        vec3 B = cross(T, N);

        // Tube cross-section position
        float tubeR = r * (0.3 + 0.7 * fract(idx * 0.000137));
        float px = cx + tubeR * (N.x * cos(v) + B.x * sin(v));
        float py = cy + tubeR * (N.y * cos(v) + B.y * sin(v));
        float pz = cz + tubeR * (N.z * cos(v) + B.z * sin(v));

        // Mouse attraction
        if (uMouseActive > 0.01) {
          vec3 pos = vec3(px, py, pz);
          vec3 toMouse = uMouse - pos;
          float mouseDist = length(toMouse);
          float mouseForce = uMouseActive * 0.3 / (mouseDist * mouseDist + 1.0);
          px += toMouse.x * mouseForce * 0.016;
          py += toMouse.y * mouseForce * 0.016;
          pz += toMouse.z * mouseForce * 0.016;
        }

        float speed = fract(u / (2.0 * PI));
        gl_FragColor = vec4(px, py, pz, speed);
      }
    `;
    const posVar = gpuCompute.addVariable('texturePosition', positionShader, posTex0);
    gpuCompute.setVariableDependencies(posVar, [posVar]);
    posVar.material.uniforms.uTime = { value: 0.0 };
    posVar.material.uniforms.uSpeed = { value: 1.0 };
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
      uniform vec3 uMouseWorld;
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
        vec3 toMouse = uMouseWorld - pos;
        float mouseDist = length(toMouse);
        pos += toMouse * 0.02 / (mouseDist * mouseDist + 4.0);

        // Color: position along knot (w) for rainbow, tube variation
        float hue = fract(speed + uHueShift);
        float saturation = 0.85;
        float lightness = 0.12 + speed * 0.08;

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
            uScale: { value: 1.5 },
            uMouseWorld: { value: new THREE.Vector3(0, 0, -1000) },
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
            posVar.material.uniforms.uMouse.value.copy(mouse3D);
            posVar.material.uniforms.uMouseActive.value = 1.0;
            material.uniforms.uMouseWorld.value.copy(mouse3D);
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
