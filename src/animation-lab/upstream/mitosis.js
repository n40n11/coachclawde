import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GPUComputationRenderer } from 'three/addons/misc/GPUComputationRenderer.js';
export default function createSimulation(scope) {
    const { renderer } = scope;
    const WIDTH = 256;
    const PARTICLE_COUNT = WIDTH * WIDTH;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, scope.width / scope.height, 0.1, 2000);
    camera.position.set(0, 3, 22);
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
            data[idx] = (Math.random() * 2.0 - 1.0) * 4.0;
            data[idx + 1] = (Math.random() * 2.0 - 1.0) * 4.0;
            data[idx + 2] = (Math.random() * 2.0 - 1.0) * 4.0;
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
        float golden = 1.6180339887;

        // Cycle: 12 seconds per division
        float cycle = 12.0;
        float t = mod(uTime * uSpeed, cycle);
        float phase = t / cycle; // 0-1

        // Fixed particle position in unit sphere (derived from index)
        float h1 = fract(idx * golden);
        float h2 = fract(idx * golden * golden);
        float h3 = fract(idx * golden * golden * golden);
        float theta = acos(2.0 * h1 - 1.0);
        float phi = h2 * 6.28318;
        float rBase = pow(h3, 0.333) * 4.0; // uniform in volume

        vec3 basePos = rBase * vec3(sin(theta)*cos(phi), cos(theta), sin(theta)*sin(phi));

        // === DIVISION PHASES ===

        // Phase 0-0.2: Resting cell (sphere)
        // Phase 0.2-0.4: Elongation (stretch along x)
        // Phase 0.4-0.7: Cleavage furrow (pinch in middle)
        // Phase 0.7-0.9: Separation (two cells pull apart)
        // Phase 0.9-1.0: Reset (snap back to sphere)

        float elongation = smoothstep(0.15, 0.4, phase) * 1.8;
        float furrow = smoothstep(0.35, 0.65, phase);
        float separation = smoothstep(0.6, 0.85, phase) * 4.0;
        float reset = smoothstep(0.88, 1.0, phase);

        // Apply elongation (stretch x)
        vec3 pos = basePos;
        pos.x *= 1.0 + elongation * (1.0 - reset);

        // Cleavage furrow: pinch y and z at x=0
        float furrowWidth = 2.0;
        float furrowDepth = furrow * 0.85 * (1.0 - reset);
        float pinch = 1.0 - furrowDepth * exp(-pos.x * pos.x / (furrowWidth * furrowWidth));
        pos.y *= max(pinch, 0.1);
        pos.z *= max(pinch, 0.1);

        // Separation: push two halves apart
        float side = sign(basePos.x + 0.001);
        pos.x += side * separation * (1.0 - reset);

        // Spindle fibers: some particles (near center) stretch along x-axis
        float nearCenter = exp(-dot(basePos.yz, basePos.yz) * 0.5);
        if (nearCenter > 0.5 && phase > 0.2 && phase < 0.7) {
          float fiberStretch = smoothstep(0.2, 0.4, phase) * (1.0 - smoothstep(0.6, 0.7, phase));
          pos.x *= 1.0 + fiberStretch * 2.0 * nearCenter;
          pos.y *= mix(1.0, 0.2, fiberStretch * nearCenter);
          pos.z *= mix(1.0, 0.2, fiberStretch * nearCenter);
        }

        // Reset animation: lerp back to sphere
        if (reset > 0.01) {
          pos = mix(pos, basePos, reset);
        }

        // Mouse attraction
        if (uMouseActive > 0.01) {
          vec3 toMouse = uMouse - pos;
          float mouseDist = length(toMouse);
          float mouseForce = uMouseActive * 0.3 / (mouseDist * mouseDist + 1.0);
          pos += toMouse * mouseForce * uDt * uSpeed;
        }

        gl_FragColor = vec4(pos, phase);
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
        float phase = posData.w;

        // Determine nearCenter for spindle fiber coloring
        // Reconstruct basePos info from aTexCoord index
        float idx = aTexCoord.y * 256.0 * 256.0 + aTexCoord.x * 256.0;
        float golden = 1.6180339887;
        float h1 = fract(idx * golden);
        float h2 = fract(idx * golden * golden);
        float h3 = fract(idx * golden * golden * golden);
        float theta = acos(2.0 * h1 - 1.0);
        float rBase = pow(h3, 0.333) * 4.0;
        float nearCenter = exp(-rBase * rBase * sin(theta) * sin(theta) * 0.5);

        // Color: phase determines palette
        // Resting = cool blue-cyan (hue 0.55)
        // Dividing = warm magenta-pink (hue 0.85)
        // Spindle fibers = bright green (near center during division)
        float dividing = smoothstep(0.15, 0.4, phase) * (1.0 - smoothstep(0.88, 1.0, phase));
        float baseHue = mix(0.55, 0.85, dividing);

        // Spindle fiber override
        float isSpindle = nearCenter * step(0.5, nearCenter) * smoothstep(0.2, 0.35, phase) * (1.0 - smoothstep(0.65, 0.75, phase));
        baseHue = mix(baseHue, 0.35, isSpindle * 0.8);

        float hue = fract(baseHue + uHueShift);
        float saturation = 0.6 + dividing * 0.2;
        float lightness = 0.12 + dividing * 0.08 + isSpindle * 0.15;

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
            uScale: { value: 1.3 },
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
