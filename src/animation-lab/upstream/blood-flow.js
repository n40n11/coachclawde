import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GPUComputationRenderer } from 'three/addons/misc/GPUComputationRenderer.js';
export default function createSimulation(scope) {
    const { renderer } = scope;
    const WIDTH = 256;
    const PARTICLE_COUNT = WIDTH * WIDTH;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, scope.width / scope.height, 0.1, 2000);
    camera.position.set(0, 5, 18);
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
            const loopAngle = Math.random() * Math.PI * 2;
            const tubeAngle = Math.random() * Math.PI * 2;
            const R = 5.0;
            const r = 1.5 * Math.random();
            data[idx] = (R + r * Math.cos(tubeAngle)) * Math.cos(loopAngle);
            data[idx + 1] = r * Math.sin(tubeAngle);
            data[idx + 2] = (R + r * Math.cos(tubeAngle)) * Math.sin(loopAngle);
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
          vec4 pos = texture2D(texturePosition, uv);
          float x = pos.x, y = pos.y, z = pos.z;
          // w: phase in the circulatory cycle (0=artery, 0.5=capillary, 1=vein)
          float phase = pos.w;

          float dt = uDt * uSpeed;
          float t = uTime;
          float idx = gl_FragCoord.y * resolution.x + gl_FragCoord.x;

          // Pulse: heart beat drives flow speed
          float heartRate = 1.2; // beats per second
          float pulse = 0.7 + 0.3 * sin(t * heartRate * 6.28318);

          // Flow along a toroidal loop (simplified circulatory system)
          // Use angle along the torus as the flow parameter
          float R = 5.0; // major radius (loop)
          float r = 1.5; // minor radius (vessel)

          // Current angle on the main loop
          float loopAngle = atan(z, x);

          // Flow velocity: faster in arteries (angle 0-PI), slower in capillaries (PI), faster in veins (PI-2PI)
          phase = mod(loopAngle / 6.28318 + 0.5, 1.0); // 0-1 around the loop

          // Speed varies: fast artery -> slow capillary -> fast vein
          float flowSpeed = 2.0 + pulse * 2.0;
          if (phase > 0.4 && phase < 0.6) flowSpeed *= 0.3; // capillary slowdown

          // Advance angle
          loopAngle += flowSpeed * dt / R;

          // Vessel radius varies: large artery -> tiny capillary -> large vein
          float vesselR = r;
          if (phase > 0.3 && phase < 0.7) {
              float capPhase = (phase - 0.3) / 0.4;
              vesselR *= 0.3 + 0.7 * abs(capPhase * 2.0 - 1.0);
          }

          // Position on torus with variable vessel radius
          float h1 = hash(vec2(idx, 1.0));
          float h2 = hash(vec2(idx, 2.0));
          float tubeAngle = h1 * 6.28318 + t * 0.5; // rotate in vessel cross-section
          float tubeR = h2 * vesselR;

          x = (R + tubeR * cos(tubeAngle)) * cos(loopAngle);
          y = tubeR * sin(tubeAngle);
          z = (R + tubeR * cos(tubeAngle)) * sin(loopAngle);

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

          // Store phase for coloring (artery=red, vein=blue)
          gl_FragColor = vec4(x, y, z, phase);
      }
    `;
    const posVar = gpuCompute.addVariable('texturePosition', positionShader, posTex0);
    gpuCompute.setVariableDependencies(posVar, [posVar]);
    posVar.material.uniforms.uDt = { value: 0.012 };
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
      uniform float uPulse;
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

        // Color: artery red (0.0), capillary purple (0.83), vein blue (0.6)
        float hue;
        if (phase < 0.5) {
          hue = mix(0.0, 0.83, phase * 2.0);
        } else {
          hue = mix(0.83, 0.6, (phase - 0.5) * 2.0);
        }
        hue = fract(hue + uHueShift);
        float saturation = 0.7;
        float lightness = 0.12 + uPulse * 0.1;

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
            uPointSize: { value: 1.0 },
            uScale: { value: 1.2 },
            uPulse: { value: 0.7 },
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
        const speed = parseFloat(speedSlider.value);
        const time = posVar.material.uniforms.uTime.value + 0.016 * speed;
        posVar.material.uniforms.uSpeed.value = speed;
        posVar.material.uniforms.uFrame.value += 1.0;
        posVar.material.uniforms.uTime.value = time;
        material.uniforms.uHueShift.value = parseFloat(hueSlider.value);
        material.uniforms.uPointSize.value = parseFloat(sizeSlider.value);
        const heartRate = 1.2;
        const pulse = 0.7 + 0.3 * Math.sin(time * heartRate * 6.28318);
        material.uniforms.uPulse.value = pulse;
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
