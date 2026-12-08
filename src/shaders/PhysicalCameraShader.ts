import * as THREE from 'three';

export function createPhysicalCameraMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      tDiffuse: { value: null },
      tDepth: { value: null },
      uResolution: { value: new THREE.Vector2(1280, 853) },
      uCameraNear: { value: 0.15 },
      uCameraFar: { value: 50.0 },
      uFocalLengthMm: { value: 50.0 },
      uAperture: { value: 2.8 },
      uFocusDistanceM: { value: 3.0 },
      uSensorHeightMm: { value: 24.0 },
      uWbGain: { value: new THREE.Vector3(1.0, 1.0, 1.0) },
      uExposureGain: { value: 1.0 },
      uLumaNoise: { value: 0.0 },
      uChromaNoise: { value: 0.0 },
      uTime: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;

      uniform sampler2D tDiffuse;
      uniform sampler2D tDepth;
      uniform vec2 uResolution;
      uniform float uCameraNear;
      uniform float uCameraFar;
      uniform float uFocalLengthMm;
      uniform float uAperture;
      uniform float uFocusDistanceM;
      uniform float uSensorHeightMm;
      uniform vec3 uWbGain;
      uniform float uExposureGain;
      uniform float uLumaNoise;
      uniform float uChromaNoise;
      uniform float uTime;

      varying vec2 vUv;

      #define GOLDEN_ANGLE 2.39996323
      #define SAMPLE_COUNT 48

      // Convert hardware perspective depth [0..1] to positive linear distance x (meters) along optical axis
      float readLinearDepthM(vec2 uv) {
        float d = texture2D(tDepth, uv).x;
        float zNdc = d * 2.0 - 1.0;
        return (2.0 * uCameraNear * uCameraFar) /
               (uCameraFar + uCameraNear - zNdc * (uCameraFar - uCameraNear));
      }

      // Signed physical Circle of Confusion radius in screen pixels:
      // Negative = in front of focus plane (foreground blur)
      // Positive = behind focus plane (background blur)
      float computeSignedCocPx(float depthM) {
        float f = uFocalLengthMm;
        float N = uAperture;
        float sMm = max(f * 5.0, uFocusDistanceM * 1000.0);
        float xMm = max(f * 1.05, depthM * 1000.0);

        float blurDiameterMm = ((f * f) / (N * (sMm - f))) * ((xMm - sMm) / xMm);
        float radiusPx = 0.5 * (blurDiameterMm / uSensorHeightMm) * uResolution.y;

        // Resolution-proportional safety cap so PiP and Fullscreen match identically
        float maxRadius = 38.0 * (uResolution.y / 720.0);
        return clamp(radiusPx, -maxRadius, maxRadius);
      }

      // Hash functions for fine CMOS luminance & chroma sensor noise
      float hash12(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }

      vec3 hash32(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
        p3 += dot(p3, p3.yxz + 33.33);
        return fract((p3.xxy + p3.yzz) * p3.zyx);
      }

      // Neutral color-preserving Filmic Tone Mapping (prevents artificial hue shifts on ColorChecker)
      vec3 neutralFilmicToneMap(vec3 x) {
        // Soft shoulder curve with natural highlight roll-off
        const float a = 2.35;
        const float b = 0.03;
        const float c = 2.28;
        const float d = 0.56;
        const float e = 0.14;
        return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
      }

      vec3 linearToSrgb(vec3 lin) {
        return pow(max(lin, vec3(0.0)), vec3(1.0 / 2.2));
      }

      void main() {
        vec2 texel = 1.0 / uResolution;
        float centerDepthM = readLinearDepthM(vUv);
        float centerSignedCoc = computeSignedCocPx(centerDepthM);
        float centerRadius = abs(centerSignedCoc);

        // Quick 8-tap wide probe to detect nearby blurred foreground objects casting bokeh over sharp midground
        float maxSearchRadius = centerRadius;
        float probeScale = 26.0 * (uResolution.y / 720.0);
        for (int p = 0; p < 8; p++) {
          float ang = float(p) * 0.78539816;
          vec2 probeUv = clamp(vUv + vec2(cos(ang), sin(ang)) * texel * probeScale, 0.001, 0.999);
          float pDepth = readLinearDepthM(probeUv);
          float pSigned = computeSignedCocPx(pDepth);
          // Foreground blur (pSigned < 0) can bleed onto deeper background pixels
          if (pSigned < -0.8 && pDepth < centerDepthM) {
            maxSearchRadius = max(maxSearchRadius, abs(pSigned));
          }
          // Bright HDR bokeh bulbs behind also need search radius matching their disc radius
          if (pSigned > maxSearchRadius) {
            maxSearchRadius = max(maxSearchRadius, pSigned);
          }
        }

        vec3 hdrAccum = texture2D(tDiffuse, vUv).rgb;

        if (maxSearchRadius > 0.65) {
          // Center sample baseline weight
          float weightSum = 1.0 / max(1.0, centerRadius);
          hdrAccum *= weightSum;

          for (int i = 0; i < SAMPLE_COUNT; i++) {
            float fi = float(i) + 0.5;
            float normR = sqrt(fi / float(SAMPLE_COUNT));
            float theta = fi * GOLDEN_ANGLE;

            float offsetDistPx = normR * maxSearchRadius;
            vec2 offsetUv = vec2(cos(theta), sin(theta)) * offsetDistPx * texel;
            vec2 sampleUv = clamp(vUv + offsetUv, 0.001, 0.999);

            float sDepthM = readLinearDepthM(sampleUv);
            float sSignedCoc = computeSignedCocPx(sDepthM);
            float sRadius = abs(sSignedCoc);

            // Sample contributes only if its physical blur circle reaches the center pixel!
            float reachMask = smoothstep(offsetDistPx - 0.85, offsetDistPx + 0.65, sRadius);

            // Prevent sharp foreground pixel from absorbing background blur
            float bgLeakGuard = (sDepthM > centerDepthM + 0.12)
              ? smoothstep(0.4, 2.2, centerRadius)
              : 1.0;

            // Energy-normalized disc weight + subtle aperture edge crispness for HDR bokeh balls
            vec3 sColor = texture2D(tDiffuse, sampleUv).rgb;
            float sLuma = dot(sColor, vec3(0.2126, 0.7152, 0.0722));
            float bokehRim = 1.0 + 0.22 * smoothstep(0.7, 0.98, offsetDistPx / max(1.0, sRadius)) * smoothstep(1.5, 5.0, sLuma);

            float discWeight = (1.0 / max(1.0, sRadius)) * bokehRim;
            float w = reachMask * bgLeakGuard * discWeight;

            hdrAccum += sColor * w;
            weightSum += w;
          }

          hdrAccum /= max(1e-4, weightSum);
        }

        // 1. Apply Physical White Balance Matrix in Linear Space
        vec3 linearColor = hdrAccum * uWbGain;

        // 2. Apply Exposure Gain (2^ΔEV in Manual M mode, 1.0 in Exposure Lock Assist mode)
        linearColor *= uExposureGain;

        // 3. Tone Mapping & Gamma Encoding to sRGB Display Space
        vec3 displayColor = linearToSrgb(neutralFilmicToneMap(linearColor * 0.88));

        // 4. Physical CMOS ISO Shot Noise (Luminance) + Read Noise (Low-freq Chroma)
        if (uLumaNoise > 0.001 || uChromaNoise > 0.001) {
          float pixelLuma = dot(displayColor, vec3(0.299, 0.587, 0.114));
          // Noise is physically more prominent in shadows & midtones than clipped white highlights
          float shadowMask = mix(1.15, 0.42, smoothstep(0.05, 0.92, pixelLuma));

          vec2 grainCoord = floor(vUv * uResolution) + vec2(fract(uTime * 13.7) * 97.0);
          float lumaRand = (hash12(grainCoord) - 0.5) * 2.0;

          // Slightly coarser 2x2 Bayer-like chroma speckles
          vec2 chromaCoord = floor((vUv * uResolution) * 0.5) + vec2(fract(uTime * 7.3) * 53.0);
          vec3 chromaRand = (hash32(chromaCoord) - 0.5) * 2.0;

          displayColor += vec3(lumaRand * uLumaNoise * shadowMask);
          displayColor += chromaRand * uChromaNoise * shadowMask;
        }

        gl_FragColor = vec4(clamp(displayColor, 0.0, 1.0), 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
  });
}
