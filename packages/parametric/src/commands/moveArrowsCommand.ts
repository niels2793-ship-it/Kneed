// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    ARROW_COLOR,
    ARROW_HOVER_COLOR,
    ARROW_HOVER_TOLERANCE,
    AsyncController,
    CancelableCommand,
    type ContactBox,
    carrierOf,
    cloneForCopyNode,
    command,
    contactOffsets,
    distanceToSegment,
    type EdgeMeshData,
    type FaceMeshData,
    GeometryNode,
    type IDocument,
    type INode,
    type IView,
    isConsumedTool,
    isReferenceGeometryNode,
    Matrix4,
    moveCarriedCopy,
    nearestContact,
    Plane,
    Precision,
    PubSub,
    property,
    type ShapeMeshData,
    Transaction,
    turnArrowMeshes,
    VisualNode,
    XYZ,
} from "@chili3d/core";
import { AxisDragHandler, type DragPreview } from "./axisDragHandler";

const AXES = [XYZ.unitX, XYZ.unitY, XYZ.unitZ];
/**
 * The handles are the same quiet white as every other arrow, lit in the accent while hovered or
 * dragged; what tells a slide from a turn is the shape — a straight arrow or a curved one.
 */
const AXIS_COLORS = [ARROW_COLOR, ARROW_COLOR, ARROW_COLOR];
const AXIS_HOVER_COLORS = [ARROW_HOVER_COLOR, ARROW_HOVER_COLOR, ARROW_HOVER_COLOR];

/** A part the gizmo may move: placed geometry, not a datum or a tool a body consumed. */
export function movableByArrows(node: INode): node is VisualNode {
    return (
        node instanceof VisualNode &&
        !isReferenceGeometryNode(node) &&
        node.transformMode !== "none" &&
        !isConsumedTool(node)
    );
}

/** The parts' faces and edges in world space: the ghost the preview slides around. */
function worldMeshes(nodes: readonly VisualNode[]): ShapeMeshData[] {
    const meshes: ShapeMeshData[] = [];
    for (const node of nodes) {
        if (!(node instanceof GeometryNode)) continue;
        const world: Matrix4 = node.worldTransform();
        const { faces, edges } = node.mesh;
        if (faces?.position.length) {
            meshes.push({
                ...faces,
                position: new Float32Array(world.ofPoints(faces.position)),
                normal: new Float32Array(world.ofVectors(faces.normal)),
            } as FaceMeshData);
        }
        if (edges?.position.length) {
            meshes.push({
                ...edges,
                position: new Float32Array(world.ofPoints(edges.position)),
            } as EdgeMeshData);
        }
    }
    return meshes;
}

/** The boxes of the visible parts that are not being moved (nor inside one that is). */
function otherPartBoxes(document: IDocument, moving: readonly VisualNode[]): ContactBox[] {
    const isMoving = (node: INode) => {
        for (let n: INode | undefined = node; n !== undefined; n = n.parent) {
            if (moving.includes(n as VisualNode)) return true;
        }
        return false;
    };
    const boxes: ContactBox[] = [];
    const parts = document.modelManager.findNodes(
        (node) => node instanceof GeometryNode && node.visible && node.parentVisible && !isMoving(node),
    );
    for (const node of parts) {
        const box = (node as GeometryNode).boundingBox();
        if (box !== undefined) boxes.push(box);
    }
    return boxes;
}

/** The box around all the parts, in world millimetres. */
function ownBox(nodes: readonly VisualNode[]): ContactBox | undefined {
    const lo = [Infinity, Infinity, Infinity];
    const hi = [-Infinity, -Infinity, -Infinity];
    for (const node of nodes) {
        const box = node.boundingBox();
        if (!box) continue;
        [box.min.x, box.min.y, box.min.z].forEach((v, i) => (lo[i] = Math.min(lo[i], v)));
        [box.max.x, box.max.y, box.max.z].forEach((v, i) => (hi[i] = Math.max(hi[i], v)));
    }
    if (!Number.isFinite(lo[0])) return undefined;
    return { min: { x: lo[0], y: lo[1], z: lo[2] }, max: { x: hi[0], y: hi[1], z: hi[2] } };
}

function centerOf(nodes: readonly VisualNode[]): XYZ | undefined {
    const lo = [Infinity, Infinity, Infinity];
    const hi = [-Infinity, -Infinity, -Infinity];
    for (const node of nodes) {
        const box = node.boundingBox();
        if (!box) continue;
        const [a, b] = [box.min, box.max];
        [a.x, a.y, a.z].forEach((v, i) => (lo[i] = Math.min(lo[i], v)));
        [b.x, b.y, b.z].forEach((v, i) => (hi[i] = Math.max(hi[i], v)));
    }
    if (!Number.isFinite(lo[0]) || !Number.isFinite(hi[0])) return undefined;
    return new XYZ((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2);
}

/**
 * A turn handle is a quarter arc between two arrows, as in Shapr3D, inside the arrow tips so
 * the arrows stay the longest thing on screen; it stops short of the arrows on both ends.
 */
const RING_SCALE = 0.74;
const MOVE_HANDLE_SCALE = 1.5;
/** Where along its axis a move arrow begins, as a share of the handle's length. */
const ARROW_STANDOFF = 0.42;
/** A turn handle is drawn a little finer than the arrows it sits between. */
const TURN_HANDLE_SHARE = 0.42;
const RING_FROM = (20 * Math.PI) / 180;
const RING_TO = (70 * Math.PI) / 180;
const RING_SEGMENTS = 64;
/** A ring drag turns in steps of this many degrees (Shift for free). */
const ANGLE_STEP = 5;
/** A reference direction in each ring's plane, the zero of its angle. */
const RING_REFS = [XYZ.unitY, XYZ.unitZ, XYZ.unitX];

/** Handles 0-2 are the arrows along X/Y/Z, 3-5 the rings turning about them. */
const isRing = (handle: number) => handle >= 3;
const axisOf = (handle: number) => AXES[handle % 3];

/**
 * Points along a circle in the plane normal to `axis`, as line-segment pairs: the whole circle,
 * or the arc from `from` to `to` (radians, from `ref` towards `axis × ref`).
 */
export function ringSegments(
    center: XYZ,
    axis: XYZ,
    ref: XYZ,
    radius: number,
    from = 0,
    to = 2 * Math.PI,
): number[] {
    const side = axis.cross(ref);
    const at = (i: number) => {
        const t = from + ((to - from) * i) / RING_SEGMENTS;
        return center.add(ref.multiply(radius * Math.cos(t))).add(side.multiply(radius * Math.sin(t)));
    };
    const out: number[] = [];
    for (let i = 0; i < RING_SEGMENTS; i++) {
        const [a, b] = [at(i), at(i + 1)];
        out.push(a.x, a.y, a.z, b.x, b.y, b.z);
    }
    return out;
}

/** The placement a move-and-turn amounts to: the turns about the parts' centre, then the slide. */
export function moveTransform(center: XYZ, offset: XYZ, angles: readonly number[]): Matrix4 {
    let m = Matrix4.fromTranslation(0, 0, 0);
    angles.forEach((deg, i) => {
        if (Math.abs(deg) > Precision.Float)
            m = m.multiply(Matrix4.fromAxisRad(center, AXES[i], (deg * Math.PI) / 180));
    });
    return m.multiply(Matrix4.fromTranslation(offset.x, offset.y, offset.z));
}

/**
 * Shapr3D-style move: three arrows on the parts' centre, one per world axis, and a ring
 * about each. Hover one and drag it (or type a distance or angle) to slide or turn the
 * parts; gestures add up, and Enter or the check mark commits the total as one placement.
 */
export class MoveArrowsHandler extends AxisDragHandler {
    /** The slide so far, in world millimetres. */
    offset: XYZ = XYZ.zero;
    /** The turns so far about world X, Y, Z through the centre, in degrees. */
    readonly angles = [0, 0, 0];
    /** The handle a drag or a typed number applies to: the last one hovered (Z arrow at first). */
    private _active = 2;
    private _hovered: number | undefined;
    private _arrowHovered = false;
    private _triadIds: number[] = [];
    /** The last angle a ring drag read, to unwrap the jump at ±180°. */
    private _lastAngle = 0;
    private readonly _ghost: ShapeMeshData[];
    /** The other visible parts, which a dragged arrow slides up against. */
    private readonly _others: ContactBox[];

    /**
     * `copies`, when given, makes this a pattern rather than a move: the parts stay put, the
     * arrows set the step between copies, `copies()` of them in all (the originals counted),
     * and there are no turn rings. The originals' own box is then one more thing to slide up
     * against, so the first copy lands flush beside them.
     */
    constructor(
        document: IDocument,
        controller: AsyncController,
        readonly nodes: readonly VisualNode[],
        private readonly center: XYZ,
        private readonly copies?: () => number,
    ) {
        super(document, controller);
        this._ghost = worldMeshes(nodes);
        this._others = otherPartBoxes(document, nodes);
        if (copies !== undefined) {
            const own = ownBox(nodes);
            if (own !== undefined) this._others.push(own);
        }
        this.start();
    }

    /** The whole placement the gestures add up to. */
    get transform(): Matrix4 {
        return moveTransform(this.center, this.offset, this.angles);
    }

    get isIdentity(): boolean {
        return (
            this.offset.length() <= Precision.Float &&
            this.angles.every((a) => Math.abs(a) <= Precision.Float)
        );
    }

    private get pivot(): XYZ {
        return this.center.add(this.offset);
    }

    protected override axis(): { origin: XYZ; normal: XYZ } {
        return { origin: isRing(this._active) ? this.pivot : this.center, normal: axisOf(this._active) };
    }

    /** Degenerate: the base's single arrow is off, the handles are drawn in `refreshArrow`. */
    protected override arrowSegment(): { start: XYZ; end: XYZ } {
        return { start: this.pivot, end: this.pivot };
    }

    protected override scaleAnchor(): XYZ {
        return this.pivot;
    }

    protected override projectValue(view: IView, event: PointerEvent): number {
        if (!isRing(this._active)) return super.projectValue(view, event);
        const i = this._active - 3;
        const plane = new Plane({ origin: this.pivot, normal: AXES[i], xvec: RING_REFS[i] });
        const hit = plane.intersectRay(view.rayAt(event.offsetX, event.offsetY));
        if (hit === undefined) return this._lastAngle;
        const v = hit.sub(this.pivot);
        const ref = RING_REFS[i];
        let angle = (Math.atan2(ref.cross(v).dot(AXES[i]), ref.dot(v)) * 180) / Math.PI;
        while (angle - this._lastAngle > 180) angle -= 360;
        while (angle - this._lastAngle < -180) angle += 360;
        this._lastAngle = angle;
        return angle;
    }

    /** An arrow drag sticks where the parts touch or line up with another part, or the bed. */
    protected override magnet(value: number, tolerance: number): number | undefined {
        if (isRing(this._active)) return undefined;
        const box = this.movingBox();
        if (box === undefined) return undefined;
        return nearestContact(value, contactOffsets(box, this._others, this._active), tolerance);
    }

    /**
     * Where the parts' box stands with the turns and the slide so far, except the slide along
     * the active arrow: the contact values are slides along it, measured from nought.
     */
    private movingBox(): ContactBox | undefined {
        const axis = AXES[this._active];
        const across = this.offset.sub(axis.multiply(this.offset.dot(axis)));
        const m = moveTransform(this.center, across, this.angles);
        const lo = [Infinity, Infinity, Infinity];
        const hi = [-Infinity, -Infinity, -Infinity];
        for (const mesh of this._ghost) {
            const p = m.ofPoints(mesh.position);
            for (let i = 0; i < p.length; i += 3) {
                for (let k = 0; k < 3; k++) {
                    lo[k] = Math.min(lo[k], p[i + k]);
                    hi[k] = Math.max(hi[k], p[i + k]);
                }
            }
        }
        if (!Number.isFinite(lo[0])) return undefined;
        return { min: { x: lo[0], y: lo[1], z: lo[2] }, max: { x: hi[0], y: hi[1], z: hi[2] } };
    }

    /** Arrow drags land on round steps (Shift for free), like the extrude's arrow. */
    protected override get roundsLength(): boolean {
        return !isRing(this._active);
    }

    protected override currentValue(): number {
        if (isRing(this._active)) return this.angles[this._active - 3];
        return this.offset.dot(AXES[this._active]);
    }

    /** Set only while a pointer drag writes the value: typed angles are taken as typed. */
    private _snapAngle = false;

    protected override updateDrag(view: IView, event: PointerEvent): void {
        this._snapAngle = !event.shiftKey;
        try {
            super.updateDrag(view, event);
        } finally {
            this._snapAngle = false;
        }
    }

    protected override setCurrentValue(value: number): void {
        if (isRing(this._active)) {
            this.angles[this._active - 3] = this._snapAngle
                ? Math.round(value / ANGLE_STEP) * ANGLE_STEP
                : value;
            return;
        }
        const axis = AXES[this._active];
        this.offset = this.offset.add(axis.multiply(value - this.offset.dot(axis)));
    }

    protected override dragText(): string {
        return String(Number(this.currentValue().toFixed(2)));
    }

    protected override get arrowHovered(): boolean {
        return this._arrowHovered;
    }
    protected override set arrowHovered(value: boolean) {
        this._arrowHovered = value;
    }

    protected override canConfirm(): boolean {
        return !this.isIdentity;
    }

    /** The placement of every copy after the originals, for a pattern; empty for a move. */
    get copyTransforms(): Matrix4[] {
        const count = this.copies?.() ?? 0;
        const out: Matrix4[] = [];
        for (let i = 1; i < count; i++) {
            const step = this.offset.multiply(i);
            out.push(Matrix4.fromTranslation(step.x, step.y, step.z));
        }
        return out;
    }

    protected override buildPreview(): DragPreview {
        if (this.isIdentity) return { meshes: [] };
        if (this.copies !== undefined) {
            return { meshes: this.copyTransforms.flatMap((m) => this.ghostAt(m)) };
        }
        return { meshes: this.ghostAt(this.transform), hide: [...this.nodes] };
    }

    private ghostAt(m: Matrix4): ShapeMeshData[] {
        return this._ghost.map((mesh) => {
            const moved = { ...mesh, position: new Float32Array(m.ofPoints(mesh.position)) };
            const normal = (mesh as FaceMeshData).normal;
            return normal ? { ...moved, normal: new Float32Array(m.ofVectors(normal)) } : moved;
        });
    }

    protected override onHover(view: IView, event: PointerEvent): void {
        if (this.arrowLength === undefined) this.refreshArrow(view);
        if (this.gestureActive) return;
        const hit = this.handleAt(view, event);
        if (hit === this._hovered) return;
        this._hovered = hit;
        if (hit !== undefined) this.activate(hit);
        this.refreshArrow(view);
    }

    protected override isOverArrow(view: IView, event: PointerEvent): boolean {
        const hit = this.handleAt(view, event);
        if (hit !== undefined && !this.gestureActive) this.activate(hit);
        return hit !== undefined;
    }

    private activate(handle: number): void {
        this._active = handle;
        if (isRing(handle)) this._lastAngle = this.angles[handle - 3];
    }

    protected override refreshArrow(view?: IView): void {
        super.refreshArrow(view);
        const start = this.pivot;
        const context = this.document.visual.context;
        const lit = (i: number) => i === this._hovered || (this.gestureActive && i === this._active);
        AXES.forEach((axis, i) => {
            // three arrows from one spot would pile their heads and stems up: each stands off the
            // pivot instead, a short arrow at the far end of its axis
            const meshes = this.arrowMeshesAt(
                start.add(axis.multiply(this.handleLength * ARROW_STANDOFF)),
                axis,
                lit(i) ? AXIS_HOVER_COLORS[i] : AXIS_COLORS[i],
                this.handleLength * (1 - ARROW_STANDOFF),
            );
            for (const mesh of meshes) {
                this._triadIds.push(context.displayMesh([mesh], { meshOpacity: 1, onTop: true }));
            }
            if (this.copies !== undefined) return;
            const turn = turnArrowMeshes({
                center: start,
                axis,
                ref: RING_REFS[i],
                radius: this.ringRadius,
                from: RING_FROM,
                to: RING_TO,
                size: this.handleLength * TURN_HANDLE_SHARE,
                color: lit(i + 3) ? AXIS_HOVER_COLORS[i] : AXIS_COLORS[i],
                heads: "both",
            });
            this._triadIds.push(context.displayMesh(turn, { meshOpacity: 1, onTop: true }));
        });
        this.document.visual.update();
    }

    protected override removeHandle(): void {
        super.removeHandle();
        for (const id of this._triadIds) this.document.visual.context.removeMesh(id);
        this._triadIds = [];
    }

    /** Three arrows and three arcs share one spot: drawn half again as large as one arrow. */
    protected override get handleLength(): number {
        return super.handleLength * MOVE_HANDLE_SCALE;
    }

    private get ringRadius(): number {
        return this.handleLength * RING_SCALE;
    }

    /** The turn handle about axis `i`: the quarter arc between the next two arrows. */
    private ringAt(center: XYZ, i: number): number[] {
        return ringSegments(center, AXES[i], RING_REFS[i], this.ringRadius, RING_FROM, RING_TO);
    }

    /** The handle under the pointer, by screen distance: arrows first, then rings. */
    private handleAt(view: IView, event: PointerEvent): number | undefined {
        const start = this.pivot;
        const a = view.worldToScreen(start);
        let best: number | undefined;
        let bestDistance = ARROW_HOVER_TOLERANCE;
        const consider = (handle: number, p: XYZ, q: XYZ, from = view.worldToScreen(p)) => {
            const distance = distanceToSegment(event.offsetX, event.offsetY, from, view.worldToScreen(q));
            if (distance <= bestDistance) {
                best = handle;
                bestDistance = distance;
            }
        };
        AXES.forEach((axis, i) => consider(i, start, start.add(axis.multiply(this.handleLength)), a));
        if (best !== undefined || this.copies !== undefined) return best;
        AXES.forEach((axis, i) => {
            const pts = this.ringAt(start, i);
            for (let k = 0; k < pts.length; k += 6) {
                consider(
                    i + 3,
                    new XYZ(pts[k], pts[k + 1], pts[k + 2]),
                    new XYZ(pts[k + 3], pts[k + 4], pts[k + 5]),
                );
            }
        });
        return best;
    }
}

@command({
    key: "modify.moveArrows",
    icon: "icon-move",
})
export class MoveArrowsCommand extends CancelableCommand {
    /** Leave the parts where they are and place moved copies instead. */
    @property("common.clone")
    get isClone(): boolean {
        return this.getPrivateValue("isClone", false);
    }
    set isClone(value: boolean) {
        this.setProperty("isClone", value);
    }

    protected override async executeAsync(): Promise<void> {
        const nodes = await this.pickParts();
        if (nodes.length === 0) return;
        const center = centerOf(nodes);
        if (center === undefined) return;

        this.controller = new AsyncController();
        const handler = new MoveArrowsHandler(this.document, this.controller, nodes, center);
        try {
            await this.document.picker.pickAsync(
                handler,
                "prompt.moveArrows",
                this.controller,
                "none",
                "draw",
            );
        } finally {
            handler.dispose();
        }
        if (this.controller.result?.status !== "success" || handler.isIdentity) return;
        this.apply(nodes, handler.transform);
    }

    private async pickParts(): Promise<VisualNode[]> {
        return pickMovableParts(this.document, () => (this.controller = new AsyncController()));
    }

    private apply(nodes: readonly VisualNode[], transform: Matrix4): void {
        Transaction.execute(this.document, "excute modify.moveArrows", () => {
            for (const node of nodes) {
                if (this.isClone) node.parent?.insertAfter(node, cloneForCopyNode(node, transform));
                else if (carrierOf(node, nodes) !== undefined) moveCarriedCopy(node, transform);
                else moveBy(node, transform);
            }
            this.reselectMovedParts(nodes);
            this.document.visual.update();
        });
    }

    /**
     * A face or edge that only named the part is stale once the part moved — the kernel rebuilt
     * it, and its highlight is a copy still standing where the part was. The part stays picked.
     */
    private reselectMovedParts(nodes: readonly VisualNode[]): void {
        const selection = this.document.selection;
        if (this.isClone || selection.getSelectedShapes().length === 0) return;
        selection.clearSelection();
        selection.setSelectedNodes([...nodes], false);
    }
}

/** A parametric body records the move through its own hook; anything else just moves. */
function moveBy(node: VisualNode, transform: Matrix4): void {
    const apply = (node as { applyTransform?: (matrix: Matrix4) => boolean }).applyTransform;
    if (apply === undefined) node.transform = node.transform.multiply(transform);
    else if (apply.call(node, transform) === false)
        PubSub.default.pub("showToast", "toast.node.transformRefused");
}

/**
 * The parts a move or pattern works on: the picked parts, else the parts owning a picked face or
 * edge (clicked through), else a fresh pick.
 */
async function pickMovableParts(
    document: IDocument,
    newController: () => AsyncController,
): Promise<VisualNode[]> {
    const selected = document.selection.getSelectedVisualNodes().filter(movableByArrows);
    if (selected.length > 0) return selected;
    const owners = new Set(document.selection.getSelectedShapes().map((shape) => shape.owner.node));
    const fromShapes = [...owners].filter(movableByArrows);
    if (fromShapes.length > 0) return fromShapes;
    const picked = await document.picker.pickNode("prompt.select.models", newController(), {
        multi: true,
        nodeFilter: { allow: movableByArrows },
    });
    return picked.filter(movableByArrows);
}

/** Fewest copies a pattern makes, the originals counted: one would be no pattern at all. */
const MIN_COPIES = 2;

/**
 * Shapr3D-style pattern of loose parts: three arrows on the parts; drag one (or type a number)
 * to set the step between copies along it, and the copies hang as ghosts while you do. The
 * first copy sticks flush beside the originals, or against another part. The count is in the
 * panel and the ghosts follow it at once. Enter or the check mark places the copies.
 */
@command({
    key: "modify.arrayArrows",
    icon: "icon-array",
})
export class ArrayArrowsCommand extends CancelableCommand {
    private handler?: MoveArrowsHandler;

    @property("common.count")
    get count(): number {
        return this.getPrivateValue("count", 3);
    }
    set count(value: number) {
        const copies = Math.max(MIN_COPIES, Math.round(value));
        this.setProperty("count", copies, () => this.handler?.refresh());
    }

    protected override async executeAsync(): Promise<void> {
        const nodes = await pickMovableParts(this.document, () => (this.controller = new AsyncController()));
        if (nodes.length === 0) return;
        const center = centerOf(nodes);
        if (center === undefined) return;

        this.controller = new AsyncController();
        const handler = new MoveArrowsHandler(
            this.document,
            this.controller,
            nodes,
            center,
            () => this.count,
        );
        this.handler = handler;
        try {
            await this.document.picker.pickAsync(
                handler,
                "prompt.arrayArrows",
                this.controller,
                "none",
                "draw",
            );
        } finally {
            this.handler = undefined;
            handler.dispose();
        }
        if (this.controller.result?.status !== "success" || handler.isIdentity) return;
        this.placeCopies(nodes, handler.copyTransforms);
    }

    private placeCopies(nodes: readonly VisualNode[], transforms: readonly Matrix4[]): void {
        Transaction.execute(this.document, "excute modify.arrayArrows", () => {
            for (const node of nodes) {
                let after: INode = node;
                for (const transform of transforms) {
                    const copy = cloneForCopyNode(node, transform);
                    node.parent?.insertAfter(after, copy);
                    after = copy;
                }
            }
            this.document.visual.update();
        });
    }
}
