import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GPUComputationRenderer } from 'three/addons/misc/GPUComputationRenderer.js';
export default function createSimulation(scope) {
    const { renderer } = scope;
    const WIDTH = 256;
    const PARTICLE_COUNT = WIDTH * WIDTH;
    const PI2 = Math.PI * 2;
    const R = 2.0, r = 0.8, P = 3, Q = 7;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, scope.width / scope.height, 0.1, 2000);
    camera.position.set(0, 0, 10);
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
            const t = (i / PARTICLE_COUNT) * PI2 + (Math.random() - 0.5) * 0.01;
            const cosQt = Math.cos(Q * t);
            const sinQt = Math.sin(Q * t);
            const cosPt = Math.cos(P * t);
            const sinPt = Math.sin(P * t);
            const ringR = R + r * cosQt;
            let x = ringR * cosPt;
            let y = ringR * sinPt;
            let z = r * sinQt;
            const dt = 0.001;
            const t2 = t + dt;
            const cosQt2 = Math.cos(Q * t2);
            const sinQt2 = Math.sin(Q * t2);
            const cosPt2 = Math.cos(P * t2);
            const sinPt2 = Math.sin(P * t2);
            const ringR2 = R + r * cosQt2;
            const tx = ringR2 * cosPt2 - x;
            const ty = ringR2 * sinPt2 - y;
            const tz = r * sinQt2 - z;
            const tLen = Math.sqrt(tx * tx + ty * ty + tz * tz) + 1e-6;
            const tnx = tx / tLen, tny = ty / tLen, tnz = tz / tLen;
            let ux, uy, uz;
            if (Math.abs(tny) < 0.99) {
                ux = tnz;
                uy = 0;
                uz = -tnx;
            }
            else {
                ux = 0;
                uy = -tnz;
                uz = tny;
            }
            const uLen = Math.sqrt(ux * ux + uy * uy + uz * uz) + 1e-6;
            ux /= uLen;
            uy /= uLen;
            uz /= uLen;
            const vx = tny * uz - tnz * uy;
            const vy = tnz * ux - tnx * uz;
            const vz = tnx * uy - tny * ux;
            const angle = Math.random() * PI2;
            const radius = Math.random() * 0.15;
            const offX = (ux * Math.cos(angle) + vx * Math.sin(angle)) * radius;
            const offY = (uy * Math.cos(angle) + vy * Math.sin(angle)) * radius;
            const offZ = (uz * Math.cos(angle) + vz * Math.sin(angle)) * radius;
            data[idx] = x + offX;
            data[idx + 1] = y + offY;
            data[idx + 2] = z + offZ;
            data[idx + 3] = t;
        }
    }
    seedTexture(posTex0);
    const positionShader = `
      uniform vec3 uMouse;
      uniform float uMouseActive;
      uniform float uDt;
      uniform float uSpeed;
      uniform float uFrame;

      #define PI2 6.28318530718
      #define R 2.0
      #define r 0.8
      #define P 3.0
      #define Q 7.0

      // Hash-based noise for GPU
      float hash(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }

      float noise(vec2 p) {
        return hash(p) * 2.0 - 1.0;
      }

      // Smooth noise using bilinear interpolation
      float smoothNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y) * 2.0 - 1.0;
      }

      void main() {
        vec2 uv = gl_FragCoord.xy / resolution.xy;
        vec4 pos = texture2D(texturePosition, uv);

        float t = pos.w;

        // Increment t to flow along the curve
        float dt = uDt * uSpeed;
        t += dt;

        // Wrap t into [0, 2*PI)
        t = mod(t, PI2);

        // Compute torus knot position
        float cosQt = cos(Q * t);
        float sinQt = sin(Q * t);
        float cosPt = cos(P * t);
        float sinPt = sin(P * t);

        float ringR = R + r * cosQt;
        float x = ringR * cosPt;
        float y = ringR * sinPt;
        float z = r * sinQt;

        // Compute tangent vector (derivative of the parametric curve)
        float dxdt = -Q * r * sinQt * cosPt - P * ringR * sinPt;
        float dydt = -Q * r * sinQt * sinPt + P * ringR * cosPt;
        float dzdt = Q * r * cosQt;
        vec3 tangent = normalize(vec3(dxdt, dydt, dzdt));

        // Build perpendicular frame using cross products
        vec3 up = abs(tangent.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
        vec3 perp1 = normalize(cross(tangent, up));
        vec3 perp2 = cross(tangent, perp1);

        // Oscillation perpendicular to curve using noise
        vec2 seed = uv * 500.0;
        float phase = uFrame * 0.02 + t * 3.0;
        float n1 = smoothNoise(seed + vec2(phase, 0.0)) * 0.06;
        float n2 = smoothNoise(seed + vec2(0.0, phase)) * 0.06;

        // Apply perpendicular oscillation
        x += perp1.x * n1 + perp2.x * n2;
        y += perp1.y * n1 + perp2.y * n2;
        z += perp1.z * n1 + perp2.z * n2;

        // Mouse attraction
        if (uMouseActive > 0.01) {
          vec3 toMouse = uMouse - vec3(x, y, z);
          float mouseDist = length(toMouse);
          float mouseForce = uMouseActive * 0.3 / (mouseDist * mouseDist + 1.0);
          x += toMouse.x * mouseForce * dt;
          y += toMouse.y * mouseForce * dt;
          z += toMouse.z * mouseForce * dt;
        }


        gl_FragColor = vec4(x, y, z, t);
      }
    `;
    const posVar = gpuCompute.addVariable('texturePosition', positionShader, posTex0);
    gpuCompute.setVariableDependencies(posVar, [posVar]);
    posVar.material.uniforms.uDt = { value: 0.008 };
    posVar.material.uniforms.uSpeed = { value: 1.0 };
    posVar.material.uniforms.uFrame = { value: 0.0 };
    posVar.material.uniforms.uMouse = { value: new THREE.Vector3(0, 0, -1000) };
    posVar.material.uniforms.uMouseActive = { value: 0.0 };
    posVar.wrapS = THREE.RepeatWrapping;
    posVar.wrapT = THREE.RepeatWrapping;
    const err = gpuCompute.init();
    if (err !== null) {
        throw new Error(err);
    }
    const vertexShader = `
      uniform sampler2D uPositionTexture;
      uniform float uHueShift;
      uniform float uPointSize;
      uniform float uScale;
      attribute vec2 aTexCoord;
      varying vec3 vColor;
      varying float vAlpha;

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
        float t = posData.w;

        vec3 pos = vec3(x, y, z) * uScale;

        // Map hue to t parameter (rainbow along the knot)
        float hue = fract(t / 6.28318530718 + uHueShift);
        float saturation = 0.85;

        // Compute distance from ideal curve for brightness
        float cosQt = cos(7.0 * t);
        float sinQt = sin(7.0 * t);
        float cosPt = cos(3.0 * t);
        float sinPt = sin(3.0 * t);
        float ringR = 2.0 + 0.8 * cosQt;
        vec3 idealPos = vec3(ringR * cosPt, ringR * sinPt, 0.8 * sinQt);
        float dist = length(vec3(x, y, z) - idealPos);

        // Brightness: brighter at center, dimmer at edges of oscillation
        float lightness = 0.1 + 0.15 * (1.0 - clamp(dist / 0.15, 0.0, 1.0));

        vColor = hsl2rgb(hue, saturation, lightness);
        vAlpha = 0.35 + 0.21 * (1.0 - clamp(dist / 0.15, 0.0, 1.0));

        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        gl_PointSize = uPointSize * (50.0 / -mvPosition.z);
        gl_PointSize = max(gl_PointSize, 0.3);
        gl_Position = projectionMatrix * mvPosition;
      }
    `;
    const fragmentShader = `
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        if (d > 1.0) discard;
        float alpha = (1.0 - d * d) * 0.12;
        gl_FragColor = vec4(vColor, alpha);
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
            uScale: { value: 2.5 },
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
