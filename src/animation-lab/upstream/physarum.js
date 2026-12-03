import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GPUComputationRenderer } from 'three/addons/misc/GPUComputationRenderer.js';
export default function createSimulation(scope) {
    const { renderer } = scope;
    const WIDTH = 256;
    const PARTICLE_COUNT = WIDTH * WIDTH;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, scope.width / scope.height, 0.1, 2000);
    camera.position.set(0, 5, 25);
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
            const phi = Math.acos(2 * Math.random() - 1);
            const r = Math.cbrt(Math.random()) * 6.0;
            data[idx] = r * Math.sin(phi) * Math.cos(theta);
            data[idx + 1] = r * Math.sin(phi) * Math.sin(theta);
            data[idx + 2] = r * Math.cos(phi);
            data[idx + 3] = Math.random() * Math.PI * 2;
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

      float noise3D(vec3 p) {
        vec3 i = floor(p);
        vec3 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float n000 = hash(i.xy + i.z * 37.0);
        float n100 = hash(i.xy + vec2(1,0) + i.z * 37.0);
        float n010 = hash(i.xy + vec2(0,1) + i.z * 37.0);
        float n110 = hash(i.xy + vec2(1,1) + i.z * 37.0);
        float n001 = hash(i.xy + (i.z+1.0) * 37.0);
        float n101 = hash(i.xy + vec2(1,0) + (i.z+1.0) * 37.0);
        float n011 = hash(i.xy + vec2(0,1) + (i.z+1.0) * 37.0);
        float n111 = hash(i.xy + vec2(1,1) + (i.z+1.0) * 37.0);
        return mix(
          mix(mix(n000,n100,f.x), mix(n010,n110,f.x), f.y),
          mix(mix(n001,n101,f.x), mix(n011,n111,f.x), f.y),
          f.z);
      }

      void main() {
        vec2 uv = gl_FragCoord.xy / resolution.xy;
        vec4 pos = texture2D(texturePosition, uv);
        float x = pos.x, y = pos.y, z = pos.z;
        // w stores heading angle (in radians, around Y axis)
        float heading = pos.w;

        float dt = uDt * uSpeed;
        float t = uTime;

        // Agent parameters
        float moveSpeed = 3.0;
        float sensorDist = 1.2;
        float sensorAngle = 0.5; // ~30 degrees
        float turnSpeed = 2.5;

        // Current forward direction (on XZ plane, with Y variation)
        vec3 fwd = vec3(cos(heading), sin(heading * 0.3) * 0.2, sin(heading));
        fwd = normalize(fwd);

        // Sensor positions
        vec3 sensorF = vec3(x, y, z) + fwd * sensorDist;

        // Rotate heading for left/right sensors
        float headL = heading + sensorAngle;
        float headR = heading - sensorAngle;
        vec3 fwdL = normalize(vec3(cos(headL), sin(headL*0.3)*0.2, sin(headL)));
        vec3 fwdR = normalize(vec3(cos(headR), sin(headR*0.3)*0.2, sin(headR)));
        vec3 sensorL = vec3(x, y, z) + fwdL * sensorDist;
        vec3 sensorR = vec3(x, y, z) + fwdR * sensorDist;

        // "Pheromone" field approximated by evolving noise
        // Use multiple octaves for organic veining
        float scale = 0.3;
        float timeScale = t * 0.03;
        float fwdSample = noise3D(sensorF * scale + timeScale)
                        + 0.5 * noise3D(sensorF * scale * 2.0 + timeScale * 1.5);
        float leftSample = noise3D(sensorL * scale + timeScale)
                         + 0.5 * noise3D(sensorL * scale * 2.0 + timeScale * 1.5);
        float rightSample = noise3D(sensorR * scale + timeScale)
                          + 0.5 * noise3D(sensorR * scale * 2.0 + timeScale * 1.5);

        // Steering: turn toward highest concentration
        if (fwdSample > leftSample && fwdSample > rightSample) {
          // Keep going straight
        } else if (leftSample > rightSample) {
          heading += turnSpeed * dt;
        } else {
          heading -= turnSpeed * dt;
        }

        // Add random jitter to heading
        vec2 seed = uv * 1000.0 + uFrame;
        heading += (hash(seed) - 0.5) * 0.3 * dt;

        // Move forward
        fwd = normalize(vec3(cos(heading), sin(heading * 0.3) * 0.2, sin(heading)));
        x += fwd.x * moveSpeed * dt;
        y += fwd.y * moveSpeed * dt;
        z += fwd.z * moveSpeed * dt;

        // Boundary: wrap in a sphere
        float r = length(vec3(x, y, z));
        if (r > 8.0) {
          x *= 8.0 / r * 0.95;
          y *= 8.0 / r * 0.95;
          z *= 8.0 / r * 0.95;
          heading += 3.14159; // reverse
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

        float speed = moveSpeed;
        gl_FragColor = vec4(x, y, z, heading);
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
        float heading = posData.w;

        // Color: heading-based — warm organic tones (yellows, oranges, greens)
        float hue = fract(heading / 6.28318 * 0.3 + 0.3 + uHueShift);
        float saturation = 0.6;
        float lightness = 0.12 + 0.15;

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
