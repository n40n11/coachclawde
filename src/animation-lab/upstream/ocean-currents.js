import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GPUComputationRenderer } from 'three/addons/misc/GPUComputationRenderer.js';
export default function createSimulation(scope) {
    const { renderer } = scope;
    const WIDTH = 256;
    const PARTICLE_COUNT = WIDTH * WIDTH;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, scope.width / scope.height, 0.1, 2000);
    camera.position.set(0, 8, 16);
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
            const theta = Math.random() * Math.PI * 2;
            const phi = Math.acos(2.0 * Math.random() - 1.0);
            const r = 5.5 + Math.random() * 0.5;
            data[idx] = r * Math.sin(phi) * Math.cos(theta);
            data[idx + 1] = r * Math.cos(phi);
            data[idx + 2] = r * Math.sin(phi) * Math.sin(theta);
            data[idx + 3] = Math.random();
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
        // w: temperature (0=cold deep, 1=warm surface)
        float temp = pos.w;

        float dt = uDt * uSpeed;
        float t = uTime;
        float idx = gl_FragCoord.y * resolution.x + gl_FragCoord.x;

        float R = 6.0;
        float r = length(vec3(x, y, z));

        // Latitude and longitude
        float lat = asin(y / (r + 0.001));
        float lon = atan(z, x);

        // Surface currents: eastward flow with gyres
        float surfaceSpeed = 1.5;
        // Trade winds push westward near equator, eastward at mid-latitudes
        float zonalFlow = -cos(lat * 3.0) * surfaceSpeed;
        // Meridional: poleward in western boundary currents
        float meridFlow = sin(lon * 2.0 + t * 0.1) * 0.5 * cos(lat);

        // Deep water: slower, reversed
        float depth = (R - r) / 1.0; // 0 at surface, 1 at deep
        float deepFactor = smoothstep(0.0, 0.5, depth);
        zonalFlow = mix(zonalFlow, -zonalFlow * 0.3, deepFactor);
        meridFlow = mix(meridFlow, -meridFlow * 0.4, deepFactor);

        // Convert to 3D velocity on sphere
        // Zonal (east-west) velocity
        float vx = -zonalFlow * sin(lon) - meridFlow * sin(lat) * cos(lon);
        float vy = meridFlow * cos(lat);
        float vz = zonalFlow * cos(lon) - meridFlow * sin(lat) * sin(lon);

        x += vx * dt;
        y += vy * dt;
        z += vz * dt;

        // Temperature: warms at surface near equator, cools at depth/poles
        if (depth < 0.2) {
          temp += (1.0 - temp) * 0.01 * (1.0 - abs(lat) * 0.6);
        } else {
          temp -= temp * 0.005;
        }
        temp = clamp(temp, 0.0, 1.0);

        // Upwelling/downwelling
        float upwell = sin(lon * 3.0 + t * 0.2) * 0.1 * cos(lat * 2.0);
        float radialVel = upwell * dt;

        // Re-project to correct radius (surface vs deep)
        r = length(vec3(x, y, z));
        float targetR = R - depth + radialVel;
        targetR = clamp(targetR, R - 1.0, R);
        vec3 norm = vec3(x, y, z) / (r + 0.001);
        x = norm.x * mix(r, targetR, 0.1);
        y = norm.y * mix(r, targetR, 0.1);
        z = norm.z * mix(r, targetR, 0.1);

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

        gl_FragColor = vec4(x, y, z, temp);
      }
    `;
    const posVar = gpuCompute.addVariable('texturePosition', positionShader, posTex0);
    gpuCompute.setVariableDependencies(posVar, [posVar]);
    posVar.material.uniforms.uDt = { value: 0.015 };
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
        float temp = posData.w;

        // Color: temperature-based — warm=red/orange, cold=deep blue
        float hue = fract(mix(0.6, 0.03, temp) + uHueShift);
        float saturation = 0.7;
        float lightness = 0.1 + temp * 0.2;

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
