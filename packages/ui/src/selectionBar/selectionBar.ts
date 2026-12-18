// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    BoundingBox,
    type CommandKeys,
    CommandStore,
    I18n,
    type IApplication,
    type IDocument,
    type IEdge,
    type IFace,
    type INode,
    type IView,
    isReferenceGeometryNode,
    Localize,
    PubSub,
    ShapeNode,
    type ShapeType,
    ShapeTypes,
    VisualNode,
    type VisualShapeData,
    XYZ,
} from "@chili3d/core";
import { button, createIcon, div, input, span } from "@chili3d/element";
import { applyFilamentColor, FILAMENT_COLORS } from "./filamentColors";
import style from "./selectionBar.module.css";

/** The tools Shapr3D-style offers right where you are once one part is picked: shape it, place it. */
export const SINGLE_PART_TOOLS: CommandKeys[] = [
    "feature.pressPull",
    "feature.fillet",
    "feature.chamfer",
    "modify.moveArrows",
    "modify.duplicate",
    "modify.dropToBed",
    "feature.shell",
    "modify.layFlat",
    "modify.scale",
    "modify.mirror",
    "modify.arrayArrows",
    "edit.hideSelected",
    "modify.deleteNode",
];

/**
 * How many tools the bar shows before the rest goes behind "Meer": Shapr3D keeps its bar short,
 * and a bar of a dozen two-line labels reads as clutter.
 */
export const VISIBLE_TOOLS = 6;

/** The tools in the bar itself and those behind "Meer"; a single leftover stays in the bar. */
export function splitTools(tools: CommandKeys[]): [CommandKeys[], CommandKeys[]] {
    if (tools.length <= VISIBLE_TOOLS + 1) return [tools, []];
    return [tools.slice(0, VISIBLE_TOOLS), tools.slice(VISIBLE_TOOLS)];
}

/** With several parts picked: combine them, or place them together. */
export const MULTI_PART_TOOLS: CommandKeys[] = [
    "feature.fuse",
    "feature.cut",
    "feature.common",
    "modify.moveArrows",
    "modify.duplicate",
    "modify.align",
    "modify.mirror",
    "modify.dropToBed",
    "modify.arrangeOnBed",
    "modify.scale",
    "edit.hideSelected",
    "modify.deleteNode",
];

/** With faces of one part picked (the second click on a part). */
export const FACE_TOOLS: CommandKeys[] = [
    "feature.pressPull",
    "sketch.create",
    "feature.offsetFace",
    "feature.shell",
    "feature.hole",
    "feature.thread",
    "feature.faceText",
    "feature.draft",
    "feature.deleteFaces",
    "view.section",
    "view.lookAtFace",
];

/** With edges of one part picked. */
export const EDGE_TOOLS: CommandKeys[] = ["feature.fillet", "feature.chamfer", "feature.pressPull"];

/**
 * With regions of a sketch picked (the second click on a sketch): what a region can become.
 * A face tool such as a shell or a hole works on a solid's faces, and a sketch has none.
 */
export const SKETCH_REGION_TOOLS: CommandKeys[] = [
    "feature.extrude",
    "feature.pressPull",
    "feature.revolve",
    "sketch.enter",
];

/** With edges of a sketch picked: nothing to shape on them but the sketch itself. */
export const SKETCH_EDGE_TOOLS: CommandKeys[] = ["sketch.enter"];

/**
 * The tools for picked edges and faces: faces only, edges only, or both (what fits both) —
 * and for picks on a sketch, what a sketch's regions and curves take instead.
 */
export function toolsForShapes(types: ShapeType[], onSketch = false): CommandKeys[] {
    const faces = types.every((type) => type === ShapeTypes.face);
    if (onSketch) return faces ? SKETCH_REGION_TOOLS : SKETCH_EDGE_TOOLS;
    if (faces) return FACE_TOOLS;
    if (types.every((type) => type === ShapeTypes.edge)) return EDGE_TOOLS;
    return ["feature.pressPull"];
}

/** With one sketch picked: make a solid of it, or open it again. */
export const SKETCH_TOOLS: CommandKeys[] = [
    "feature.extrude",
    "feature.pressPull",
    "feature.revolve",
    "sketch.enter",
    "modify.deleteNode",
];

/**
 * A sketch (or any other input that is not placed geometry) cannot be moved, rounded or
 * printed: it only feeds the features. Reference geometry such as a datum plane is not one.
 */
export function isSketchLike(node: INode): boolean {
    return node instanceof VisualNode && node.transformMode === "none" && !isReferenceGeometryNode(node);
}

/** A picked face's plane in world space, or undefined when it is not flat. */
function worldPlaneOf(data: VisualShapeData): { origin: XYZ; normal: XYZ } | undefined {
    if (data.shape.shapeType !== ShapeTypes.face) return undefined;
    const face = data.shape as IFace;
    const surface = face.surface();
    const flat = surface.isPlanar();
    surface.dispose();
    if (!flat) return undefined;
    const [point, normal] = face.normal(0, 0);
    const n = data.transform.ofVector(normal).normalize();
    return n ? { origin: data.transform.ofPoint(point), normal: n } : undefined;
}

/** The gap between two parallel flat faces in mm — what Shapr3D shows for such a pair. */
export function faceGap(a: VisualShapeData, b: VisualShapeData): number | undefined {
    const pa = worldPlaneOf(a);
    const pb = worldPlaneOf(b);
    if (!pa || !pb || !pa.normal.isParallelTo(pb.normal, 1e-4)) return undefined;
    return Math.abs(pb.origin.sub(pa.origin).dot(pa.normal));
}

/**
 * The distance Shapr3D shows for two picks: the gap between two parallel flat faces, otherwise
 * the shortest distance between them. Undefined when they touch (two edges of one corner),
 * where their summed size says more, or when the kernel cannot measure them.
 */
export function pairDistance(a: VisualShapeData, b: VisualShapeData): number | undefined {
    const gap = faceGap(a, b);
    if (gap !== undefined) return gap;
    const wa = a.shape.transformedMul(a.transform);
    const wb = b.shape.transformedMul(b.transform);
    try {
        const d = wa.extremaDistance(wb);
        return Number.isFinite(d) && d > 1e-6 ? d : undefined;
    } catch {
        return undefined;
    } finally {
        wa.dispose();
        wb.dispose();
    }
}

/** How much a picked shape's transform stretches lengths (1 unless the part was scaled). */
function stretchOf(data: VisualShapeData): number {
    return data.transform.ofVector(XYZ.unitX).length();
}

/**
 * What Shapr3D shows for picked faces or edges: their total area ("1200 mm²") or total length
 * ("40 mm"); "" for a mixed pick or any other kind of shape.
 */
export function formatPickedMeasure(shapes: VisualShapeData[]): string {
    if (shapes.length === 0) return "";
    const type = shapes[0].shape.shapeType;
    if (shapes.some((data) => data.shape.shapeType !== type)) return "";
    if (type === ShapeTypes.face) {
        const area = shapes.reduce(
            (sum, data) => sum + (data.shape as IFace).area() * stretchOf(data) ** 2,
            0,
        );
        if (!(area > 0)) return "";
        const outline = shapes.length === 1 ? faceOutline(shapes[0], area) : undefined;
        return outline === undefined ? `${trim(area)} mm²` : `${outline} · ${trim(area)} mm²`;
    }
    if (type === ShapeTypes.edge) {
        const length = shapes.reduce(
            (sum, data) => sum + (data.shape as IEdge).length() * stretchOf(data),
            0,
        );
        return length > 0 ? `${trim(length)} mm` : "";
    }
    return "";
}

/**
 * A flat face's size as Shapr3D reads it: "40 × 30 mm" for a rectangle, "⌀ 10 mm" for a disc,
 * nothing for any other outline. Told from the face's tight box: a rectangle fills it, a disc
 * fills π/4 of a square one.
 */
export function faceOutline(data: VisualShapeData, area: number): string | undefined {
    let box: ReturnType<IFace["orientedBoundingBox"]>;
    try {
        box = data.shape.orientedBoundingBox();
    } catch {
        return undefined;
    }
    const scale = stretchOf(data);
    const [w, h] = [box.size.x, box.size.y, box.size.z].map((half) => 2 * half * scale).sort((a, b) => b - a);
    if (!(w > 0 && h > 0)) return undefined;
    const close = (a: number, b: number) => Math.abs(a - b) <= 0.002 * b;
    if (close(w * h, area)) return `${trim(w)} × ${trim(h)} mm`;
    if (close(w, h) && close((Math.PI / 4) * w * h, area)) return `⌀ ${trim(w)} mm`;
    return undefined;
}

/** `pairDistance`, or undefined when the kernel throws on the way in. */
function pairDistanceOrNone(a: VisualShapeData, b: VisualShapeData): number | undefined {
    try {
        return pairDistance(a, b);
    } catch {
        return undefined;
    }
}

/** `formatPickedMeasure`, or "" when the kernel cannot measure what was picked. */
function measureOrEmpty(shapes: VisualShapeData[]): string {
    try {
        return formatPickedMeasure(shapes);
    } catch {
        return "";
    }
}

/** The tools for this many picked parts. */
export function toolsFor(count: number): CommandKeys[] {
    return count > 1 ? MULTI_PART_TOOLS : SINGLE_PART_TOOLS;
}

const trim = (value: number) => String(Math.round(value * 10) / 10);

/** "40 × 20 × 15 mm": the size of the box around the picked parts, as a 3D print needs it. */
export function formatSize(box: BoundingBox | undefined): string {
    if (!box) return "";
    const size = [box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z];
    return `${size.map(trim).join(" × ")} mm`;
}

/** "12.3 cm³": the volume of the picked solids, or "" when any of them is no closed solid. */
export function formatVolume(volumes: number[]): string {
    if (volumes.length === 0 || volumes.some((v) => !(v > 0))) return "";
    const cm3 = volumes.reduce((sum, v) => sum + v, 0) / 1000;
    return `${cm3 < 10 ? Math.round(cm3 * 100) / 100 : trim(cm3)} cm³`;
}

function volumesOf(parts: VisualNode[]): number[] {
    return parts.map((part) => {
        if (!(part instanceof ShapeNode) || !part.shape.isOk) return 0;
        const shape = part.shape.value;
        return shape.shapeType === ShapeTypes.solid || shape.shapeType === ShapeTypes.compound
            ? Math.abs(shape.volume())
            : 0;
    });
}

function boxAround(parts: VisualNode[]): BoundingBox | undefined {
    return parts.reduce<BoundingBox | undefined>(
        (box, part) => BoundingBox.combine(box, part.boundingBox()),
        undefined,
    );
}

/** Shows a row of tools for the picked parts while nothing else runs; hides itself otherwise. */
export class SelectionBar extends HTMLElement {
    private document?: IDocument;
    private shown?: CommandKeys[];
    private readonly size = div({
        className: style.size,
        title: I18n.translate("command.modify.scale"),
        onclick: () => PubSub.default.pub("executeCommand", "modify.scale"),
    });
    private readonly palette = div({ className: style.palette, hidden: true });
    private readonly colorTool = this.paletteTool();
    private readonly menu = div({ className: style.menu, hidden: true });

    constructor(readonly app: IApplication) {
        super();
        this.className = style.root;
        this.hidden = true;
    }

    private tool(key: CommandKeys) {
        const icon = createIcon(CommandStore.getComandData(key)?.icon ?? "icon-select");
        icon.classList.add(style.icon);
        return button(
            {
                className: style.tool,
                dataset: { command: key },
                onclick: () => PubSub.default.pub("executeCommand", key),
            },
            icon,
            span({ textContent: new Localize(`command.${key}`) }),
        );
    }

    /** A line in the "Meer" list: icon and name, runs its command and closes the list. */
    private menuItem(key: CommandKeys) {
        const icon = createIcon(CommandStore.getComandData(key)?.icon ?? "icon-select");
        icon.classList.add(style.icon);
        return button(
            {
                className: style.menuItem,
                dataset: { command: key },
                onclick: () => {
                    this.menu.hidden = true;
                    PubSub.default.pub("executeCommand", key);
                },
            },
            icon,
            span({ textContent: new Localize(`command.${key}`) }),
        );
    }

    /** The "Meer" button: opens the rest of the tools as a list above the bar. */
    private moreTool() {
        return button(
            {
                className: style.tool,
                dataset: { command: "more" },
                onclick: (e: MouseEvent) => {
                    this.palette.hidden = true;
                    this.menu.hidden = !this.menu.hidden;
                    const tool = e.currentTarget as HTMLElement;
                    this.menu.style.left = `${tool.offsetLeft + tool.offsetWidth}px`;
                },
            },
            div({ className: style.moreIcon, textContent: "⋯" }),
            span({ textContent: new Localize("common.more") }),
        );
    }

    /** The "Kleur" button: opens a row of filament colours above the bar, and a picker for any other. */
    private paletteTool() {
        const colour = (name: string, color: number) => {
            const document = this.document;
            if (document) applyFilamentColor(document, document.selection.getSelectedNodes(), name, color);
            this.palette.hidden = true;
        };
        const swatches: HTMLElement[] = FILAMENT_COLORS.map(({ name, color }) =>
            button({
                className: style.swatch,
                title: new Localize(name),
                style: { backgroundColor: `#${color.toString(16).padStart(6, "0")}` },
                onclick: () => colour(I18n.translate(name), color),
            }),
        );
        // The browser's own colour picker, behind a rainbow swatch; the hex code names the material.
        const picker = input({
            type: "color",
            className: style.customColor,
            title: new Localize("filament.custom"),
            onchange: (e: Event) => {
                const value = (e.target as HTMLInputElement).value;
                colour(value.toUpperCase(), Number.parseInt(value.slice(1), 16));
            },
        });
        swatches.push(picker);
        this.palette.append(...swatches);
        const icon = div({ className: style.colorIcon });
        return button(
            {
                className: style.tool,
                dataset: { command: "color" },
                onclick: (e: MouseEvent) => {
                    this.menu.hidden = true;
                    this.palette.hidden = !this.palette.hidden;
                    // Over the button that opened it, not the middle of the bar
                    const tool = e.currentTarget as HTMLElement;
                    this.palette.style.left = `${tool.offsetLeft + tool.offsetWidth / 2}px`;
                },
            },
            icon,
            span({ textContent: new Localize("common.color") }),
        );
    }

    private readonly resizeObserver =
        typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(() => this.fit());

    connectedCallback() {
        if (this.parentElement) this.resizeObserver?.observe(this.parentElement);
        document.addEventListener("pointerdown", this.onPointerDown);
        PubSub.default.sub("activeViewChanged", this.onActiveViewChanged);
        this.app.onPropertyChanged(this.onAppChanged);
        this.onActiveViewChanged(this.app.activeView);
    }

    disconnectedCallback() {
        this.resizeObserver?.disconnect();
        document.removeEventListener("pointerdown", this.onPointerDown);
        PubSub.default.remove("activeViewChanged", this.onActiveViewChanged);
        this.app.removePropertyChanged(this.onAppChanged);
        this.watch(undefined);
    }

    private readonly onActiveViewChanged = (view: IView | undefined) => {
        this.watch(view?.document);
        this.update();
    };

    private readonly onAppChanged = (property: keyof IApplication) => {
        if (property === "executingCommand") this.update();
    };

    private readonly onSelection = () => this.update();

    /** A click anywhere but the bar closes its open list or palette. */
    private readonly onPointerDown = (e: PointerEvent) => {
        if (e.target instanceof Node && this.contains(e.target)) return;
        this.menu.hidden = true;
        this.palette.hidden = true;
    };

    private watch(document: IDocument | undefined) {
        this.document?.selection.onNodeChanged.remove(this.onSelection);
        this.document?.selection.onShapeChanged.remove(this.onSelection);
        this.document = document;
        this.document?.selection.onNodeChanged.sub(this.onSelection);
        this.document?.selection.onShapeChanged.sub(this.onSelection);
    }

    private update() {
        const nodes: INode[] = this.document?.selection.getSelectedNodes() ?? [];
        const parts = nodes.filter((node) => node instanceof VisualNode);
        const shapes = parts.length === 0 ? (this.document?.selection.getSelectedShapes() ?? []) : [];
        this.hidden = (parts.length === 0 && shapes.length === 0) || this.app.executingCommand !== undefined;
        if (this.hidden) {
            this.palette.hidden = true;
            this.menu.hidden = true;
            return;
        }
        requestAnimationFrame(() => this.fit());
        if (shapes.length > 0) {
            const onSketch = shapes.every((shape) => isSketchLike(shape.owner.node));
            this.showTools(
                toolsForShapes(
                    shapes.map((shape) => shape.shape.shapeType),
                    onSketch,
                ),
                false,
            );
            const gap = shapes.length === 2 ? pairDistanceOrNone(shapes[0], shapes[1]) : undefined;
            this.size.textContent = gap === undefined ? measureOrEmpty(shapes) : `↔ ${trim(gap)} mm`;
            return;
        }
        if (parts.length === 1 && isSketchLike(parts[0])) {
            this.showTools(SKETCH_TOOLS, false);
            this.size.textContent = "";
            return;
        }
        this.showTools(toolsFor(parts.length));
        const size = formatSize(boxAround(parts as VisualNode[]));
        const volume = formatVolume(volumesOf(parts as VisualNode[]));
        this.size.textContent = volume ? `${size} · ${volume}` : size;
    }

    /** Puts these tools in the bar, unless they are there already. */
    showTools(tools: CommandKeys[], withColor = true) {
        if (tools === this.shown) return;
        this.shown = tools;
        this.palette.hidden = true;
        this.menu.hidden = true;
        const color = withColor ? [this.colorTool] : [];
        const [inBar, rest] = splitTools(tools);
        this.menu.replaceChildren(...rest.map((key) => this.menuItem(key)));
        const more = rest.length > 0 ? [this.moreTool()] : [];
        this.replaceChildren(
            this.palette,
            this.menu,
            this.size,
            ...color,
            ...inBar.map((key) => this.tool(key)),
            ...more,
        );
        requestAnimationFrame(() => this.fit());
    }

    /** Drops the labels when the bar is wider than the view; their names then show as tooltips. */
    fit() {
        this.classList.remove(style.compact);
        for (const tool of this.querySelectorAll<HTMLElement>(`.${style.tool}`))
            tool.removeAttribute("title");
        const room = (this.parentElement?.clientWidth ?? 0) - 32;
        if (room <= 0 || this.scrollWidth <= room) return;
        this.classList.add(style.compact);
        for (const tool of this.querySelectorAll<HTMLElement>(`.${style.tool}`)) {
            const label = tool.querySelector("span")?.textContent;
            if (label) tool.title = label;
        }
    }
}

customElements.define("kneed-selection-bar", SelectionBar);
