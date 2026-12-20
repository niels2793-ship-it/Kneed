// Part of the Kneed project, under the AGPL-3.0 License.
//
// The layer preview after slicing: every extruding move of the G-code drawn as a shaded strand
// of plastic (thin lines for a print too big for that), coloured by what it prints (walls,
// infill, support, ...), a legend whose ticks hide a kind, a slider that shows the print up to a
// chosen layer and a second one that plays the moves within that layer, a nozzle at the last.

import { type BedSize, I18n, type I18nKeys, Localize } from "@chili3d/core";
import { div, input, label, option, select, span } from "@chili3d/element";
import {
    BufferGeometry,
    Color,
    ConeGeometry,
    CylinderGeometry,
    DirectionalLight,
    Float32BufferAttribute,
    Group,
    HemisphereLight,
    InstancedBufferAttribute,
    InstancedMesh,
    LineBasicMaterial,
    LineSegments,
    type Material,
    Mesh,
    MeshBasicMaterial,
    MeshLambertMaterial,
    type Object3D,
    PerspectiveCamera,
    PlaneGeometry,
    Scene,
    Vector3,
    WebGLRenderer,
} from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { FEATURE_KINDS, type FeatureKind, featureTotals, filamentGrams, type GcodeLayer } from "./gcode";
import style from "./gcodePreview.module.css";

/** Colours close to what OrcaSlicer and Creality Print use, so the preview reads the same. */
export const FEATURE_COLORS: Record<FeatureKind, number> = {
    outerWall: 0xff8a3d,
    innerWall: 0xffd45e,
    infill: 0xc0392b,
    solid: 0x9b59d0,
    top: 0xf06292,
    support: 0x3fbf6f,
    skirt: 0x1fa391,
    other: 0x9aa3ad,
};

/**
 * Per kind its share of the print time and its filament in grams, as the legend shows it:
 * "38 % · 4.1 g". The time is the moves at their feed rates — without acceleration it runs short
 * of the slicer's estimate, so only the share is shown, which holds up.
 */
export function featureStats(layers: GcodeLayer[]): Map<FeatureKind, string> {
    const totals = featureTotals(layers);
    const allSeconds = totals.reduce((sum, t) => sum + t.seconds, 0) || 1;
    const stats = new Map<FeatureKind, string>();
    totals.forEach(({ filament, seconds }, i) => {
        const share = Math.round((seconds / allSeconds) * 100);
        const grams = filamentGrams(filament).toLocaleString(undefined, { maximumFractionDigits: 1 });
        stats.set(FEATURE_KINDS[i], `${share} % · ${grams} g`);
    });
    return stats;
}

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

/** What the colours of the preview tell: what is printed, or how. */
export const COLOR_MODES = ["feature", "speed", "flow", "layerHeight", "tool"] as const;
export type ColorMode = (typeof COLOR_MODES)[number];

/** A colour per filament slot, for a print whose real colours the G-code does not carry. */
export const TOOL_COLORS = [0x4f9cf9, 0xf97316, 0x34d399, 0xf472b6, 0xfacc15, 0xa78bfa, 0x94a3b8, 0xef4444];

/** Cold to hot: blue for the low end of the scale, through green and yellow, to red. */
export function rampColor(share: number): Color {
    const t = Math.min(1, Math.max(0, share));
    return new Color().setHSL((240 * (1 - t)) / 360, 0.85, 0.55);
}

/** The number a move is coloured by in a measuring mode: mm/s, mm³/s or mm. */
function moveValue(layer: GcodeLayer, below: number, i: number, mode: ColorMode): number {
    if (mode === "layerHeight") return Math.round((layer.z - below) * 1000) / 1000;
    const s = layer.segments;
    const seconds = layer.seconds[i];
    if (!(seconds > 0)) return 0;
    if (mode === "speed") return Math.hypot(s[i * 6 + 3] - s[i * 6], s[i * 6 + 4] - s[i * 6 + 1]) / seconds;
    return (layer.filament[i] * Math.PI * 0.875 ** 2) / seconds;
}

export interface ColorScale {
    /** The colour of move `i` of layer `layer`. */
    colorOf(layer: number, i: number): Color;
    /** For a measuring mode: the two ends of the scale. */
    range?: { min: number; max: number };
    /** For the filament mode: the slots the print uses. */
    tools?: number[];
}

/**
 * How `mode` colours the moves. A measuring mode runs its scale between the 1st and the 99th
 * percentile, so one odd move (a slow first dot, a fast wipe) does not flatten the rest.
 */
export function colorScale(layers: GcodeLayer[], mode: ColorMode): ColorScale {
    if (mode === "feature") {
        const palette = FEATURE_KINDS.map((kind) => new Color(FEATURE_COLORS[kind]));
        return { colorOf: (layer, i) => palette[layers[layer].kinds[i]] };
    }
    if (mode === "tool") {
        const palette = TOOL_COLORS.map((color) => new Color(color));
        const tools = [...new Set(layers.flatMap((layer) => [...layer.tools]))].sort((a, b) => a - b);
        return { colorOf: (layer, i) => palette[layers[layer].tools[i] % palette.length], tools };
    }
    let below = 0;
    const values = layers.map((layer) => {
        const of = Float32Array.from(layer.kinds, (_, i) => moveValue(layer, below, i, mode));
        below = layer.z;
        return of;
    });
    const all = Float32Array.from(values.flatMap((of) => [...of])).sort();
    const at = (share: number) => all[Math.min(all.length - 1, Math.floor(share * all.length))] ?? 0;
    const [min, max] = [at(0.01), at(0.99)];
    const span = max - min;
    const steps = Array.from({ length: 65 }, (_, i) => rampColor(i / 64));
    return {
        colorOf: (layer, i) =>
            steps[span > 0 ? Math.round(Math.min(1, Math.max(0, (values[layer][i] - min) / span)) * 64) : 32],
        range: { min, max },
    };
}

/** The segments of `layers` whose kind is not hidden, with a colour per vertex. */
export function visibleLines(
    layers: GcodeLayer[],
    hidden: ReadonlySet<FeatureKind>,
    scale: ColorScale = colorScale(layers, "feature"),
    firstLayer = 0,
) {
    const positions: number[] = [];
    const rgb: number[] = [];
    for (const [index, layer] of layers.entries()) {
        layer.kinds.forEach((kind, i) => {
            if (hidden.has(FEATURE_KINDS[kind])) return;
            for (let j = i * 6; j < i * 6 + 6; j++) positions.push(layer.segments[j]);
            const { r, g, b } = scale.colorOf(firstLayer + index, i);
            rgb.push(r, g, b, r, g, b);
        });
    }
    return { positions: new Float32Array(positions), colors: new Float32Array(rgb) };
}

/** Line width the strands are drawn with: a 0.4 mm nozzle lays a little wider than itself. */
const STRAND_WIDTH = 0.45;
/** Above this many moves the strands would take too much memory; the preview draws lines. */
export const MAX_STRANDS = 1_500_000;

/**
 * Per visible move, an instance matrix that turns a unit strand (a six-sided prism along x,
 * centred on the origin) into the move: as long as the move plus one width so neighbours join,
 * the width across, the layer's own height up, its top at the layer's z. `layerEnds[i]` counts
 * the instances up to and including layer i, so showing fewer layers is just a smaller count.
 */
export function strandInstances(
    layers: GcodeLayer[],
    hidden: ReadonlySet<FeatureKind>,
    scale: ColorScale = colorScale(layers, "feature"),
) {
    const total = layers.reduce((sum, layer) => sum + layer.kinds.length, 0);
    const matrices = new Float32Array(total * 16);
    const colors = new Float32Array(total * 3);
    const ends = new Float32Array(total * 3);
    const layerEnds: number[] = [];
    let n = 0;
    let below = 0;
    for (const [index, layer] of layers.entries()) {
        const height = Math.min(1, Math.max(0.05, layer.z - below));
        below = layer.z;
        const s = layer.segments;
        layer.kinds.forEach((kind, i) => {
            if (hidden.has(FEATURE_KINDS[kind])) return;
            const [x1, y1, x2, y2] = [s[i * 6], s[i * 6 + 1], s[i * 6 + 3], s[i * 6 + 4]];
            const length = Math.hypot(x2 - x1, y2 - y1);
            const c = length > 0 ? (x2 - x1) / length : 1;
            const t = length > 0 ? (y2 - y1) / length : 0;
            const along = length + STRAND_WIDTH;
            matrices.set(
                [c * along, t * along, 0, 0, -t * STRAND_WIDTH, c * STRAND_WIDTH, 0, 0, 0, 0, height, 0],
                n * 16,
            );
            matrices.set([(x1 + x2) / 2, (y1 + y2) / 2, layer.z - height / 2, 1], n * 16 + 12);
            const { r, g, b } = scale.colorOf(index, i);
            colors.set([r, g, b], n * 3);
            ends.set([x2, y2, layer.z], n * 3);
            n++;
        });
        layerEnds.push(n);
    }
    return {
        matrices: matrices.subarray(0, n * 16),
        colors: colors.subarray(0, n * 3),
        ends: ends.subarray(0, n * 3),
        layerEnds,
    };
}

/** How much of the top layer shows: `moves` of its `of` visible moves, the last ending at `end`. */
interface TopLayer {
    moves: number;
    of: number;
    end?: Vector3;
}

/** What the preview draws: everything built once, a layer count only changing how much shows. */
interface ExtrusionView {
    readonly object: Object3D;
    /** The layers up to `count`, of the last only its first `moves` (all when undefined). */
    showLayers(count: number, moves?: number): TopLayer;
    dispose(): void;
}

function strandView(
    layers: GcodeLayer[],
    hidden: ReadonlySet<FeatureKind>,
    scale: ColorScale,
): ExtrusionView {
    const { matrices, colors, ends, layerEnds } = strandInstances(layers, hidden, scale);
    const strand = new CylinderGeometry(0.5, 0.5, 1, 6, 1, true).rotateZ(-Math.PI / 2);
    const material = new MeshLambertMaterial();
    const count = layerEnds.at(-1) ?? 0;
    const mesh = new InstancedMesh(strand, material, Math.max(1, count));
    mesh.instanceMatrix = new InstancedBufferAttribute(count > 0 ? matrices : new Float32Array(16), 16);
    mesh.instanceColor = new InstancedBufferAttribute(count > 0 ? colors : new Float32Array(3), 3);
    mesh.frustumCulled = false;
    return {
        object: mesh,
        showLayers: (shown, moves) => {
            const start = shown > 1 ? layerEnds[shown - 2] : 0;
            const of = shown > 0 ? layerEnds[shown - 1] - start : 0;
            const played = Math.min(of, Math.max(0, moves ?? of));
            mesh.count = start + played;
            const last = mesh.count - 1;
            const end =
                played > 0 ? new Vector3(ends[last * 3], ends[last * 3 + 1], ends[last * 3 + 2]) : undefined;
            return { moves: played, of, end };
        },
        dispose: () => {
            strand.dispose();
            material.dispose();
            mesh.dispose();
        },
    };
}

function lineView(layers: GcodeLayer[], hidden: ReadonlySet<FeatureKind>, scale: ColorScale): ExtrusionView {
    const material = new LineBasicMaterial({ vertexColors: true });
    const lines = new LineSegments(new BufferGeometry(), material);
    return {
        object: lines,
        showLayers: (shown, wanted) => {
            const all = visibleLines(layers.slice(0, shown), hidden, scale);
            const of =
                shown > 0
                    ? visibleLines([layers[shown - 1]], hidden, scale, shown - 1).positions.length / 6
                    : 0;
            const moves = Math.min(of, Math.max(0, wanted ?? of));
            const keep = (all.positions.length / 6 - of + moves) * 6;
            const positions = all.positions.subarray(0, keep);
            const colors = all.colors.subarray(0, keep);
            const end =
                moves > 0
                    ? new Vector3(positions[keep - 3], positions[keep - 2], positions[keep - 1])
                    : undefined;
            lines.geometry.dispose();
            lines.geometry = new BufferGeometry();
            lines.geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
            lines.geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
            return { moves, of, end };
        },
        dispose: () => {
            lines.geometry.dispose();
            material.dispose();
        },
    };
}

/** The bed under the print, in G-code coordinates (0,0 at a corner): a plate with a 10 mm grid. */
export function bedObject(bed: BedSize): Object3D {
    const group = new Group();
    const plate = new Mesh(
        new PlaneGeometry(bed.width, bed.depth).translate(bed.width / 2, bed.depth / 2, -0.05),
        new MeshBasicMaterial({ color: 0x31353b }),
    );
    const points: number[] = [];
    for (let x = 0; x <= bed.width + 1e-6; x += 10) points.push(x, 0, 0, x, bed.depth, 0);
    for (let y = 0; y <= bed.depth + 1e-6; y += 10) points.push(0, y, 0, bed.width, y, 0);
    const grid = new BufferGeometry();
    grid.setAttribute("position", new Float32BufferAttribute(points, 3));
    group.add(plate, new LineSegments(grid, new LineBasicMaterial({ color: 0x454a52 })));
    return group;
}

export class GcodePreview extends HTMLElement {
    private readonly renderer: WebGLRenderer;
    private readonly scene = new Scene();
    private readonly camera = new PerspectiveCamera(40, 1, 0.1, 5000);
    private readonly controls: OrbitControls;
    private view: ExtrusionView;
    private readonly strands: boolean;
    private readonly bed?: Object3D;
    private readonly hiddenKinds = new Set<FeatureKind>();
    private mode: ColorMode = "feature";
    private scale: ColorScale;
    private readonly scaleLegend = div({ className: style.scale });
    private shown = 0;
    private readonly slider = input({ className: style.slider, type: "range", min: "1" });
    private readonly label = span({ className: style.label });
    private readonly moveSlider = input({ className: style.slider, type: "range", min: "0" });
    private readonly moveLabel = span({ className: style.label });
    /** Where the nozzle is after the last move shown. */
    private readonly nozzle = new Mesh(
        new ConeGeometry(0.7, 2, 16).rotateX(-Math.PI / 2),
        new MeshLambertMaterial({ color: 0xd8dde3 }),
    );
    private readonly resizeObserver: ResizeObserver;
    private frame = 0;

    constructor(
        private readonly layers: GcodeLayer[],
        bed?: BedSize,
    ) {
        super();
        this.className = style.root;
        this.scale = colorScale(layers, this.mode);
        const canvasHost = div({ className: style.canvas });
        canvasHost.append(this.legend());
        this.append(
            canvasHost,
            div({ className: style.bar }, this.slider, this.label),
            div({ className: style.bar }, this.moveSlider, this.moveLabel),
        );

        this.renderer = new WebGLRenderer({ antialias: true });
        this.renderer.setPixelRatio(window.devicePixelRatio);
        this.scene.background = new Color(0x24272c);
        canvasHost.append(this.renderer.domElement);
        this.camera.up.set(0, 0, 1);
        this.controls = new OrbitControls(this.camera, this.renderer.domElement);
        this.controls.addEventListener("change", this.requestRender);

        const headLight = new DirectionalLight(0xffffff, 1.6);
        headLight.position.set(0.5, 0.3, 1);
        this.camera.add(headLight);
        this.scene.add(this.camera, new HemisphereLight(0xffffff, 0x3a3f47, 1.4));
        this.strands = layers.reduce((sum, layer) => sum + layer.kinds.length, 0) <= MAX_STRANDS;
        this.view = this.buildView();
        this.scene.add(this.view.object);
        this.bed = bed ? bedObject(bed) : undefined;
        if (this.bed) this.scene.add(this.bed);

        this.slider.max = String(Math.max(1, layers.length));
        this.slider.value = this.slider.max;
        this.slider.oninput = () => this.showUpTo(Number(this.slider.value));
        this.moveSlider.oninput = () => this.showUpTo(this.shown, Number(this.moveSlider.value));
        this.scene.add(this.nozzle);
        this.resizeObserver = new ResizeObserver(this.resize);
        this.resizeObserver.observe(canvasHost);

        this.frameAll();
        this.showUpTo(layers.length);
    }

    private legend() {
        const stats = featureStats(this.layers);
        return div(
            { className: style.legend },
            this.modePicker(),
            this.scaleLegend,
            ...kindsIn(this.layers).map((kind) => {
                const tick = input({ type: "checkbox", checked: true });
                tick.onchange = () => {
                    if (tick.checked) this.hiddenKinds.delete(kind);
                    else this.hiddenKinds.add(kind);
                    this.rebuild();
                };
                const swatch = span({ className: style.swatch });
                swatch.style.background = `#${FEATURE_COLORS[kind].toString(16).padStart(6, "0")}`;
                const name = span({ textContent: I18n.translate(`print.feature.${kind}` as I18nKeys) });
                const numbers = span({ className: style.legendStats, textContent: stats.get(kind) ?? "" });
                return label({ className: style.legendItem }, tick, swatch, name, numbers);
            }),
        );
    }

    /** The list that chooses what the colours tell: the kind of line, its speed, its flow … */
    private modePicker() {
        const picker = select(
            { className: style.mode },
            ...COLOR_MODES.map((mode) =>
                option({ value: mode, textContent: new Localize(`print.colorBy.${mode}` as I18nKeys) }),
            ),
        );
        picker.onchange = () => {
            this.mode = COLOR_MODES.find((mode) => mode === picker.value) ?? "feature";
            this.scale = colorScale(this.layers, this.mode);
            this.showScale();
            this.rebuild();
        };
        return picker;
    }

    /** Under the list: what the colours of a measuring mode stand for. */
    private showScale() {
        const { range, tools } = this.scale;
        const swatchOf = (color: number, text: string) => {
            const swatch = span({ className: style.swatch });
            swatch.style.background = `#${color.toString(16).padStart(6, "0")}`;
            return div({ className: style.legendItem }, swatch, span({ textContent: text }));
        };
        if (tools) {
            const name = I18n.translate("print.colorBy.slot");
            this.scaleLegend.replaceChildren(
                ...tools.map((tool) =>
                    swatchOf(TOOL_COLORS[tool % TOOL_COLORS.length], `${name} ${tool + 1}`),
                ),
            );
        } else if (range) {
            const unit = { speed: "mm/s", flow: "mm³/s", layerHeight: "mm" }[this.mode as "speed"];
            const digits = this.mode === "speed" ? 0 : 2;
            this.scaleLegend.replaceChildren(
                div({ className: style.ramp }),
                div(
                    { className: style.rampEnds },
                    span({ textContent: range.min.toFixed(digits) }),
                    span({ textContent: `${range.max.toFixed(digits)} ${unit}` }),
                ),
            );
        } else this.scaleLegend.replaceChildren();
    }

    private buildView() {
        return this.strands
            ? strandView(this.layers, this.hiddenKinds, this.scale)
            : lineView(this.layers, this.hiddenKinds, this.scale);
    }

    /** A kind was hidden or shown: the instances change, so the view is built again. */
    private rebuild() {
        this.scene.remove(this.view.object);
        this.view.dispose();
        this.view = this.buildView();
        this.scene.add(this.view.object);
        this.showUpTo(this.shown);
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

    /** The layers up to `count`, of the last its first `moves`; a new layer shows whole. */
    private showUpTo(count: number, moves?: number) {
        this.shown = count;
        const current = this.layers[count - 1];
        const top = this.view.showLayers(Math.max(0, count), moves);
        this.moveSlider.max = String(top.of);
        this.moveSlider.value = String(top.moves);
        this.moveLabel.textContent = `${I18n.translate("print.move")} ${top.moves} / ${top.of}`;
        this.nozzle.visible = top.end !== undefined && top.moves < top.of;
        if (top.end) this.nozzle.position.copy(top.end).add(new Vector3(0, 0, 1));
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
        this.view.dispose();
        this.nozzle.geometry.dispose();
        this.bed?.traverse((part) => {
            if (part instanceof Mesh || part instanceof LineSegments) {
                part.geometry.dispose();
                (part.material as Material).dispose();
            }
        });
        (this.nozzle.material as MeshLambertMaterial).dispose();
        this.renderer.dispose();
    }
}

customElements.define("kneed-gcode-preview", GcodePreview);
