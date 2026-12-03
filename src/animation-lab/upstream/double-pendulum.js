import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GPUComputationRenderer } from 'three/addons/misc/GPUComputationRenderer.js';
export default function createSimulation(scope) {
    const { renderer } = scope;
    const WIDTH = 256;
    const PARTICLE_COUNT = WIDTH * WIDTH;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, scope.width / scope.height, 0.1, 2000);
    camera.position.set(0, 0, 22);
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
            data[idx] = Math.PI + (Math.random() - 0.5) * 0.01;
            data[idx + 1] = Math.PI + (Math.random() - 0.5) * 0.01;
            data[idx + 2] = (Math.random() - 0.5) * 0.001;
            data[idx + 3] = (Math.random() - 0.5) * 0.001;
        }
    }
    seedTexture(posTex0);
    const positionShader = `
      uniform float uDt;
      uniform float uSpeed;
      uniform float uFrame;

      float hash(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }

      void main() {
        vec2 uv = gl_FragCoord.xy / resolution.xy;
        vec4 state = texture2D(texturePosition, uv);

        // State: x=theta1, y=theta2, z=omega1, w=omega2
        float t1 = state.x;
        float t2 = state.y;
        float w1 = state.z;
        float w2 = state.w;

        float g = 9.81;
        float L1 = 3.0, L2 = 3.0;
        float m1 = 1.0, m2 = 1.0;

        float dt = uDt * uSpeed;

        // Double pendulum equations of motion
        float delta = t1 - t2;
        float den = 2.0 * m1 + m2 - m2 * cos(2.0 * delta);

        float alpha1 = (-g * (2.0*m1 + m2) * sin(t1) - m2*g*sin(t1 - 2.0*t2)
                        - 2.0*sin(delta)*m2*(w2*w2*L2 + w1*w1*L1*cos(delta))) / (L1 * den);

        float alpha2 = (2.0*sin(delta)*(w1*w1*L1*(m1+m2) + g*(m1+m2)*cos(t1)
                        + w2*w2*L2*m2*cos(delta))) / (L2 * den);

        // Simple Euler integration (adequate for visual chaos)
        w1 += alpha1 * dt;
        w2 += alpha2 * dt;
        t1 += w1 * dt;
        t2 += w2 * dt;

        // Light damping to prevent energy blow-up
        w1 *= 0.9999;
        w2 *= 0.9999;

        // Output state (NOT position — vertex shader will compute position)
        gl_FragColor = vec4(t1, t2, w1, w2);
      }
    `;
    const posVar = gpuCompute.addVariable('texturePosition', positionShader, posTex0);
    gpuCompute.setVariableDependencies(posVar, [posVar]);
    posVar.material.uniforms.uDt = { value: 0.015 };
    posVar.material.uniforms.uSpeed = { value: 1.0 };
    posVar.material.uniforms.uFrame = { value: 0.0 };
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
        float t1 = posData.x;
        float t2 = posData.y;
        float speed = length(posData.zw); // angular velocities

        float L1 = 3.0, L2 = 3.0;
        // Tip of second pendulum
        float x = L1 * sin(t1) + L2 * sin(t2);
        float y = -L1 * cos(t1) - L2 * cos(t2);
        float z = sin(aTexCoord.x * 6.28318 + aTexCoord.y * 3.0) * 0.5;

        vec3 pos = vec3(x, y, z) * uScale;

        // Color: angular velocity magnitude -> hue (slow=cool, fast=warm), speed -> lightness
        float hue = fract(speed * 0.05 + uHueShift);
        float saturation = 0.85;
        float lightness = 0.12 + min(speed * 0.02, 0.25);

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
    function advance(now, delta) {
        posVar.material.uniforms.uSpeed.value = parseFloat(speedSlider.value);
        posVar.material.uniforms.uFrame.value += 1.0;
        material.uniforms.uHueShift.value = parseFloat(hueSlider.value);
        material.uniforms.uPointSize.value = parseFloat(sizeSlider.value);
        gpuCompute.compute();
        material.uniforms.uPositionTexture.value =
            gpuCompute.getCurrentRenderTarget(posVar).texture;
        pivot.rotation.x += 0.0008;
        orbitControls.update();
    }
    return { scene, camera, points, orbitControls, advance };
}
