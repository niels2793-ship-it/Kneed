// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.
//
// A grid that follows the zoom, as Shapr3D's does: lines every 1, 5, 10, 50 and 100 mm (and finer
// or coarser steps as you zoom), each level fading in as its cells grow on screen and fading out
// before they crowd together, so the grid never pops from one spacing to the next. It is drawn in
// the plane's own coordinates, so the same material serves the print bed and a sketch plane.

import { Color, DoubleSide, ShaderMaterial, Vector2 } from "three";

const vertexShader = /* glsl */ `
varying vec2 vPos;
void main() {
    vPos = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const fragmentShader = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
uniform vec2 uHalf;
uniform float uFade;
varying vec2 vPos;

// how much a line of spacing s covers this pixel: 1 on the line, 0 a pixel or more away
float lineAt(vec2 p, vec2 w, float s) {
    vec2 d = abs(fract(p / s + 0.5) - 0.5) * s / max(w, vec2(1e-6));
    return 1.0 - smoothstep(0.0, 1.0, min(d.x, d.y));
}

// a level's strength from the size of its cells on screen, in pixels: continuous, so a level
// that takes over another's role (zooming past a decade) never jumps
float weight(float cellPx) {
    return 0.4 * smoothstep(6.0, 40.0, cellPx) + 0.4 * smoothstep(40.0, 320.0, cellPx);
}

void main() {
    if (abs(vPos.x) > uHalf.x || abs(vPos.y) > uHalf.y) discard;
    vec2 w = fwidth(vPos);
    float px = max(max(w.x, w.y), 1e-6);
    // the finest step of the 1 - 5 - 10 series whose cells are at least 6 pixels
    float e = log(px * 6.0) / log(10.0);
    float k = floor(e);
    float f = e - k;
    bool five = f > 1e-5 && f <= 0.69897;
    float s0 = f <= 1e-5 ? pow(10.0, k) : (five ? 5.0 * pow(10.0, k) : pow(10.0, k + 1.0));
    // the step after a 5 is a 10 (twice), after a 10 a 50 (five times)
    float s1 = five ? s0 * 2.0 : s0 * 5.0;
    float a = lineAt(vPos, w, s0) * weight(s0 / px);
    a = max(a, lineAt(vPos, w, s1) * weight(s1 / px));
    a = max(a, lineAt(vPos, w, s0 * 10.0) * weight(s0 * 10.0 / px));
    a = max(a, lineAt(vPos, w, s1 * 10.0) * weight(s1 * 10.0 / px));
    a = max(a, lineAt(vPos, w, s0 * 100.0) * weight(s0 * 100.0 / px));
    if (uFade > 0.0) a *= 1.0 - smoothstep(uFade * 0.55, uFade, length(vPos));
    if (a <= 0.003) discard;
    gl_FragColor = vec4(uColor, a * uOpacity);
}
`;

export interface GridOptions {
    color: number;
    /** Multiplies every line's strength. */
    opacity: number;
    /** Half the width and depth the grid covers, in its own coordinates; Infinity for no edge. */
    half?: [number, number];
    /** Fades the grid out towards this distance from its origin; 0 keeps it even. */
    fade?: number;
}

export function createGridMaterial(options: GridOptions): ShaderMaterial {
    const [hx, hy] = options.half ?? [1e9, 1e9];
    return new ShaderMaterial({
        uniforms: {
            uColor: { value: new Color(options.color) },
            uOpacity: { value: options.opacity },
            uHalf: { value: new Vector2(hx, hy) },
            uFade: { value: options.fade ?? 0 },
        },
        vertexShader,
        fragmentShader,
        transparent: true,
        depthWrite: false,
        // drawn a hair in front of the plate it lies on, so the two never fight over a pixel
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -4,
        side: DoubleSide,
    });
}
