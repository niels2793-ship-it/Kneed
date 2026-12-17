// Part of the Kneed project, under the AGPL-3.0 License.
//
// The layer preview after slicing: every extruding move of the G-code drawn as lines coloured by
// what it prints (walls, infill, support, ...), a legend whose ticks hide a kind, and a slider
// that shows the print up to a chosen layer.

import { I18n, type I18nKeys } from "@chili3d/core";
import { div, input, label, span } from "@chili3d/element";
import {
    BufferGeometry,
    Color,
    Float32BufferAttribute,
    LineBasicMaterial,
    LineSegments,
    PerspectiveCamera,
    Scene,
    Vector3,
    WebGLRenderer,
} from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { FEATURE_KINDS, type FeatureKind, type GcodeLayer } from "./gcode";
import style from "./gcodePreview.module.css";

/** Colours close to what OrcaSlicer and Creality Print use, so the preview reads the same. */
export const FEATURE_COLORS: Record<FeatureKind, number> = {
    outerWall: 0xff8a3d,
    innerWall: 0xffd45e,
    infill: 0xc0392b,
    solid: 0x9b59d0,
    top: 0xff4d4d,
    support: 0x3fbf6f,
    skirt: 0x1fa391,
    other: 0x9aa3ad,
};

/** The kinds the layers use, in legend order. */
export function kindsIn(layers: GcodeLayer[]): FeatureKind[] {
    const seen = new Set<number>();
    for (const layer of layers) for (const kind of layer.kinds) seen.add(kind);
    return FEATURE_KINDS.filter((_, i) => seen.has(i));
}

/**
 * The box round what is printed, leaving out the "other" moves (the purge line along the bed's
 * edge, a prime tower) unless there is nothing else, so the camera frames the model itself.
 */
export function printedBounds(layers: GcodeLayer[]) {
    const other = FEATURE_KINDS.indexOf("other");
    const grow = (skipOther: boolean) => {
        const min = new Vector3(Infinity, Infinity, Infinity);
        const max = new Vector3(-Infinity, -Infinity, -Infinity);
        const point = new Vector3();
        for (const layer of layers) {
            layer.kinds.forEach((kind, i) => {
                if (skipOther && kind === other) return;
                for (let j = i * 6; j < i * 6 + 6; j += 3) {
                    point.set(layer.segments[j], layer.segments[j + 1], layer.segments[j + 2]);
                    min.min(point);
                    max.max(point);
                }
            });
        }
        return { min, max };
    };
    const model = grow(true);
    return Number.isFinite(model.min.x) ? model : grow(false);
}

/** The segments of `layers` whose kind is not hidden, with a colour per vertex. */
export function visibleLines(layers: GcodeLayer[], hidden: ReadonlySet<FeatureKind>) {
    const colors = FEATURE_KINDS.map((kind) => new Color(FEATURE_COLORS[kind]));
    const positions: number[] = [];
    const rgb: number[] = [];
    for (const layer of layers) {
        layer.kinds.forEach((kind, i) => {
            if (hidden.has(FEATURE_KINDS[kind])) return;
            for (let j = i * 6; j < i * 6 + 6; j++) positions.push(layer.segments[j]);
            const { r, g, b } = colors[kind];
            rgb.push(r, g, b, r, g, b);
        });
    }
    return { positions: new Float32Array(positions), colors: new Float32Array(rgb) };
}

export class GcodePreview extends HTMLElement {
    private readonly renderer: WebGLRenderer;
    private readonly scene = new Scene();
    private readonly camera = new PerspectiveCamera(40, 1, 0.1, 5000);
    private readonly controls: OrbitControls;
    private readonly lines: LineSegments;
    private readonly hiddenKinds = new Set<FeatureKind>();
    private shown = 0;
    private readonly slider = input({ className: style.slider, type: "range", min: "1" });
    private readonly label = span({ className: style.label });
    private readonly resizeObserver: ResizeObserver;
    private frame = 0;

    constructor(private readonly layers: GcodeLayer[]) {
        super();
        this.className = style.root;
        const canvasHost = div({ className: style.canvas });
        canvasHost.append(this.legend());
        this.append(canvasHost, div({ className: style.bar }, this.slider, this.label));

        this.renderer = new WebGLRenderer({ antialias: true });
        this.renderer.setPixelRatio(window.devicePixelRatio);
        this.scene.background = new Color(0x24272c);
        canvasHost.append(this.renderer.domElement);
        this.camera.up.set(0, 0, 1);
        this.controls = new OrbitControls(this.camera, this.renderer.domElement);
        this.controls.addEventListener("change", this.requestRender);

        this.lines = new LineSegments(new BufferGeometry(), new LineBasicMaterial({ vertexColors: true }));
        this.scene.add(this.lines);

        this.slider.max = String(Math.max(1, layers.length));
        this.slider.value = this.slider.max;
        this.slider.oninput = () => this.showUpTo(Number(this.slider.value));
        this.resizeObserver = new ResizeObserver(this.resize);
        this.resizeObserver.observe(canvasHost);

        this.frameAll();
        this.showUpTo(layers.length);
    }

    private legend() {
        return div(
            { className: style.legend },
            ...kindsIn(this.layers).map((kind) => {
                const tick = input({ type: "checkbox", checked: true });
                tick.onchange = () => {
                    if (tick.checked) this.hiddenKinds.delete(kind);
                    else this.hiddenKinds.add(kind);
                    this.showUpTo(this.shown);
                };
                const swatch = span({ className: style.swatch });
                swatch.style.background = `#${FEATURE_COLORS[kind].toString(16).padStart(6, "0")}`;
                const name = span({ textContent: I18n.translate(`print.feature.${kind}` as I18nKeys) });
                return label({ className: style.legendItem }, tick, swatch, name);
            }),
        );
    }

    private frameAll() {
        const { min, max } = printedBounds(this.layers);
        if (!Number.isFinite(min.x)) return;
        const center = min.clone().add(max).multiplyScalar(0.5);
        const size = max.clone().sub(min).length() || 50;
        this.controls.target.copy(center);
        this.camera.position.copy(center).add(new Vector3(size * 0.9, -size * 1.1, size * 0.8));
        this.controls.update();
    }

    private showUpTo(count: number) {
        this.shown = count;
        const current = this.layers[count - 1];
        const { positions, colors } = visibleLines(
            this.layers.slice(0, Math.max(0, count)),
            this.hiddenKinds,
        );
        this.lines.geometry.dispose();
        this.lines.geometry = new BufferGeometry();
        this.lines.geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
        this.lines.geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
        const z = current ? current.z.toFixed(2) : "0";
        const pause = current?.pauseAfter ? ` · ${I18n.translate("print.pauseAfterLayer")}` : "";
        this.label.textContent = `${I18n.translate("print.layer")} ${count} / ${this.layers.length} · Z ${z} mm${pause}`;
        this.requestRender();
    }

    private readonly resize = () => {
        const host = this.renderer.domElement.parentElement;
        if (!host) return;
        const width = Math.max(1, host.clientWidth);
        const height = Math.max(1, host.clientHeight);
        this.renderer.setSize(width, height);
        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
        this.requestRender();
    };

    private readonly requestRender = () => {
        if (this.frame) return;
        this.frame = requestAnimationFrame(() => {
            this.frame = 0;
            this.renderer.render(this.scene, this.camera);
        });
    };

    disconnectedCallback() {
        this.dispose();
    }

    dispose() {
        if (this.frame) cancelAnimationFrame(this.frame);
        this.resizeObserver.disconnect();
        this.controls.dispose();
        this.lines.geometry.dispose();
        (this.lines.material as LineBasicMaterial).dispose();
        this.renderer.dispose();
    }
}

customElements.define("kneed-gcode-preview", GcodePreview);
