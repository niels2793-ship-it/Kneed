// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    ARROW_HOVER_COLOR,
    ARROW_HOVER_TOLERANCE,
    AsyncController,
    CancelableCommand,
    command,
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
    Precision,
    PubSub,
    type ShapeMeshData,
    Transaction,
    VisualNode,
    XYZ,
} from "@chili3d/core";
import { AxisDragHandler, type DragPreview } from "./axisDragHandler";

const AXES = [XYZ.unitX, XYZ.unitY, XYZ.unitZ];
/** The usual red/green/blue triad, so an arrow says which world axis it moves along. */
const AXIS_COLORS = [0xef4444, 0x22c55e, 0x3b82f6];

/** A part the gizmo may move: placed geometry, not a datum or a tool a body consumed. */
export function movableByArrows(node: INode): node is VisualNode {
    return (
        node instanceof VisualNode &&
        !isReferenceGeometryNode(node) &&
        node.transformMode !== "none" &&
        !isConsumedTool(node)
    );
}

/** Adds `offset` to every point of a flat xyz array. */
export function shiftPoints(points: ArrayLike<number>, offset: XYZ): Float32Array {
    const out = new Float32Array(points.length);
    for (let i = 0; i < points.length; i += 3) {
        out[i] = points[i] + offset.x;
        out[i + 1] = points[i + 1] + offset.y;
        out[i + 2] = points[i + 2] + offset.z;
    }
    return out;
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
 * Shapr3D-style move: three arrows on the parts' centre, one per world axis. Hover one and
 * drag it (or type a distance) to slide the parts along it; drags along different arrows add
 * up, and Enter or the check mark commits the total as one move.
 */
export class MoveArrowsHandler extends AxisDragHandler {
    /** The move so far, in world millimetres. */
    offset: XYZ = XYZ.zero;
    /** The arrow a drag or a typed number applies to: the last one hovered (Z at first). */
    private _active = 2;
    private _hovered: number | undefined;
    private _arrowHovered = false;
    private _triadIds: number[] = [];
    private readonly _ghost: ShapeMeshData[];

    constructor(
        document: IDocument,
        controller: AsyncController,
        readonly nodes: readonly VisualNode[],
        private readonly center: XYZ,
    ) {
        super(document, controller);
        this._ghost = worldMeshes(nodes);
        this.start();
    }

    protected override axis(): { origin: XYZ; normal: XYZ } {
        return { origin: this.center, normal: AXES[this._active] };
    }

    /** Degenerate: the base's single arrow is off, the triad is drawn in `refreshArrow`. */
    protected override arrowSegment(): { start: XYZ; end: XYZ } {
        const at = this.center.add(this.offset);
        return { start: at, end: at };
    }

    protected override scaleAnchor(): XYZ {
        return this.center.add(this.offset);
    }

    protected override currentValue(): number {
        return this.offset.dot(AXES[this._active]);
    }

    protected override setCurrentValue(value: number): void {
        const axis = AXES[this._active];
        this.offset = this.offset.add(axis.multiply(value - this.offset.dot(axis)));
    }

    protected override get arrowHovered(): boolean {
        return this._arrowHovered;
    }
    protected override set arrowHovered(value: boolean) {
        this._arrowHovered = value;
    }

    protected override canConfirm(): boolean {
        return this.offset.length() > Precision.Float;
    }

    protected override buildPreview(): DragPreview {
        if (this.offset.length() <= Precision.Float) return { meshes: [] };
        const meshes = this._ghost.map((mesh) => ({
            ...mesh,
            position: shiftPoints(mesh.position, this.offset),
        }));
        return { meshes, hide: [...this.nodes] };
    }

    protected override onHover(view: IView, event: PointerEvent): void {
        if (this.arrowLength === undefined) this.refreshArrow(view);
        if (this.gestureActive) return;
        const hit = this.axisAt(view, event);
        if (hit === this._hovered) return;
        this._hovered = hit;
        if (hit !== undefined) this._active = hit;
        this.refreshArrow(view);
    }

    protected override isOverArrow(view: IView, event: PointerEvent): boolean {
        const hit = this.axisAt(view, event);
        if (hit !== undefined && !this.gestureActive) this._active = hit;
        return hit !== undefined;
    }

    protected override refreshArrow(view?: IView): void {
        super.refreshArrow(view);
        const start = this.center.add(this.offset);
        const context = this.document.visual.context;
        AXES.forEach((axis, i) => {
            const color = i === this._hovered || (this.gestureActive && i === this._active);
            const meshes = this.arrowMeshesAt(start, axis, color ? ARROW_HOVER_COLOR : AXIS_COLORS[i]);
            for (const mesh of meshes) {
                this._triadIds.push(context.displayMesh([mesh], { meshOpacity: 1, onTop: true }));
            }
        });
        this.document.visual.update();
    }

    protected override removeHandle(): void {
        super.removeHandle();
        for (const id of this._triadIds) this.document.visual.context.removeMesh(id);
        this._triadIds = [];
    }

    /** The arrow under the pointer, by screen distance to its shaft. */
    private axisAt(view: IView, event: PointerEvent): number | undefined {
        const start = this.center.add(this.offset);
        const a = view.worldToScreen(start);
        let best: number | undefined;
        let bestDistance = ARROW_HOVER_TOLERANCE;
        AXES.forEach((axis, i) => {
            const b = view.worldToScreen(start.add(axis.multiply(this.handleLength)));
            const distance = distanceToSegment(event.offsetX, event.offsetY, a, b);
            if (distance <= bestDistance) {
                best = i;
                bestDistance = distance;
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
        if (this.controller.result?.status !== "success" || !handler.offset.length()) return;
        this.apply(nodes, handler.offset);
    }

    private async pickParts(): Promise<VisualNode[]> {
        const selected = this.document.selection.getSelectedVisualNodes().filter(movableByArrows);
        if (selected.length > 0) return selected;
        this.controller = new AsyncController();
        const picked = await this.document.picker.pickNode("prompt.select.models", this.controller, {
            multi: true,
            nodeFilter: { allow: movableByArrows },
        });
        return picked.filter(movableByArrows);
    }

    private apply(nodes: readonly VisualNode[], offset: XYZ): void {
        Transaction.execute(this.document, "excute modify.moveArrows", () => {
            for (const node of nodes) moveBy(node, offset);
            this.document.visual.update();
        });
    }
}

/** A parametric body records the move through its own hook; anything else just moves. */
function moveBy(node: VisualNode, offset: XYZ): void {
    const transform = Matrix4.fromTranslation(offset.x, offset.y, offset.z);
    const apply = (node as { applyTransform?: (matrix: Matrix4) => boolean }).applyTransform;
    if (apply === undefined) node.transform = node.transform.multiply(transform);
    else if (apply.call(node, transform) === false)
        PubSub.default.pub("showToast", "toast.node.transformRefused");
}
