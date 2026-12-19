// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    Config,
    currentWorkspace,
    DimensionAnnotation,
    dimensionLayoutFor,
    type IDocument,
    type IEdge,
    type IFace,
    type IHtmlText,
    type INode,
    type INodeFilter,
    type IView,
    isReferenceGeometryNode,
    type Matrix4,
    NOT_REFERENCE_GEOMETRY_FILTER,
    NodeSelectionHandler,
    ObjectSnap,
    Plane,
    PubSub,
    type ShapeType,
    ShapeTypes,
    Transaction,
    VisualNode,
    type VisualShapeData,
    VisualStates,
    type XYZ,
} from "@chili3d/core";
import { BedDrag } from "./bedDrag";
import { edgeHoverPoint, edgeHoverText, faceHoverText, transformScale } from "./edgeHoverLabel";

/** Screen-pixel radius around a grip point that grabs that point instead of the text. */
const GRIP_HIT_PX = 12;
/** Movement below this stays a click, so plain selection still works on annotations. */
const DRAG_START_PX = 3;

type DimensionGrip = "startPoint" | "endPoint" | "centerPoint" | "textPoint";

interface PendingDimensionDrag {
    readonly node: DimensionAnnotation;
    readonly grip: DimensionGrip;
    readonly plane: Plane;
    /** World-to-local of the annotation; drag points arrive in world space. */
    readonly inverse?: Matrix4;
}

interface ActiveDimensionDrag extends PendingDimensionDrag {
    readonly transaction: Transaction;
    /** Geometric feature snap for the measurement endpoints; the text point moves freely. */
    readonly objectSnap?: ObjectSnap;
}

/** How far apart two hits may lie and still be one spot on screen: a sketch drawn on a face. */
const SAME_SPOT = 1e-3;

/**
 * A sketch region under the pointer, when nothing stands in front of it. A sketch on a face of a
 * part lies on that face, so a region level with the front face counts as in front.
 */
function sketchRegionAt(view: IView, event: PointerEvent): VisualShapeData | undefined {
    const hits = view.detectShapes(
        ShapeTypes.face,
        event.offsetX,
        event.offsetY,
        undefined,
        NOT_REFERENCE_GEOMETRY_FILTER,
    );
    const front = hits[0];
    if (front === undefined) return undefined;
    return hits.find(
        (hit) =>
            isSketchNode(hit.owner.node) &&
            (hit === front ||
                (hit.point !== undefined &&
                    front.point !== undefined &&
                    hit.point.distanceTo(front.point) < SAME_SPOT)),
    );
}

/** A sketch, or other unplaced input, rather than a part: it only feeds the features. */
function isSketchNode(node: INode): boolean {
    return node instanceof VisualNode && node.transformMode === "none" && !isReferenceGeometryNode(node);
}

export class ShowPropertyEventHandler extends NodeSelectionHandler {
    private _pendingDrag?: PendingDimensionDrag;
    private _drag?: ActiveDimensionDrag;
    /** A part pressed on in the Printen workspace; it slides once the pointer moves. */
    private _pendingBed?: BedDrag;
    private _bedDragging = false;

    constructor(document: IDocument) {
        super(document, true);
        document.selection.onNodeChanged.sub(this.handleSelectionChanged);
        document.selection.onShapeChanged.sub(this.handleShapesChanged);
    }

    protected readonly handleSelectionChanged = (selected: INode[]) => {
        PubSub.default.pub("showProperties", this.document, selected);
    };

    /**
     * A face or edge picked on a part shows that part's properties, as Shapr3D keeps the part's
     * panel open while you work on its faces; clearing the pick empties the panel again.
     */
    protected readonly handleShapesChanged = (shapes: VisualShapeData[]) => {
        if (this.document.selection.getSelectedNodeLength() > 0) return;
        const owners = [...new Set(shapes.map((shape) => shape.owner.node))];
        PubSub.default.pub("showProperties", this.document, owners);
    };

    /**
     * As in Shapr3D, a click picks what is under the pointer straight away: the edge when one is
     * close, else the face. The whole part is a double-click (or a click in the parts list).
     * Shift adds to the pick. Only the Printen workspace, where parts are slid over the bed,
     * still picks the part first.
     */
    protected override select(view: IView, event: PointerEvent): number {
        const picked = this.selectSubShape(view, event);
        if (picked !== undefined) return picked;
        const selection = this.document.selection;
        if (selection.getSelectedShapes().length > 0)
            selection.setSelectedShapes([], VisualStates.faceSelected, false);
        return super.select(view, event);
    }

    private selectSubShape(view: IView, event: PointerEvent): number | undefined {
        if (Math.abs(this.mouse.x - event.offsetX) > 3 || Math.abs(this.mouse.y - event.offsetY) > 3) {
            return undefined;
        }
        const hit = this.subShapeAt(view, event);
        if (!hit) return undefined;
        const selection = this.document.selection;
        if (selection.getSelectedNodeLength() > 0) selection.setSelectedNodes([], false);
        const face = hit.shape.shapeType === ShapeTypes.face;
        return selection.setSelectedShapes(
            [hit],
            face ? VisualStates.faceSelected : VisualStates.edgeSelected,
            event.shiftKey,
        );
    }

    /**
     * The edge (preferred) or face under the pointer. A sketch lying on a face answers first
     * with its region: that is the one meant to be extruded.
     */
    private subShapeAt(view: IView, event: PointerEvent): VisualShapeData | undefined {
        if (currentWorkspace() === "print") return this.drilledOrRegionAt(view, event);
        return sketchRegionAt(view, event) ?? this.partSubShapeAt(view, event);
    }

    /** The edge or face of whichever part is under the pointer; sketches and planes are not parts. */
    private partSubShapeAt(view: IView, event: PointerEvent): VisualShapeData | undefined {
        const both = (ShapeTypes.edge | ShapeTypes.face) as ShapeType;
        const hit = view.detectShapes(
            both,
            event.offsetX,
            event.offsetY,
            undefined,
            NOT_REFERENCE_GEOMETRY_FILTER,
        )[0];
        return hit === undefined || isSketchNode(hit.owner.node) ? undefined : hit;
    }

    /** Printen: the part first, and only then its edges and faces. */
    private drilledOrRegionAt(view: IView, event: PointerEvent): VisualShapeData | undefined {
        const selection = this.document.selection;
        const owners = new Set<INode>([
            ...selection.getSelectedNodes(),
            ...selection.getSelectedShapes().map((shape) => shape.owner.node),
        ]);
        const drilled = owners.size === 1 ? this.drilledSubShapeAt(view, event, [...owners][0]) : undefined;
        return drilled ?? sketchRegionAt(view, event);
    }

    private drilledSubShapeAt(view: IView, event: PointerEvent, part: INode): VisualShapeData | undefined {
        const onPart: INodeFilter = { allow: (node: INode) => node === part };
        // One pick for both, so a face in front hides the edges behind it: an edge-only pick sees
        // through the part and took a hidden back edge over the face under the pointer.
        // `detectShapes` still puts an edge first when it lies on that face (one is close).
        const both = (ShapeTypes.edge | ShapeTypes.face) as ShapeType;
        return view.detectShapes(both, event.offsetX, event.offsetY, undefined, onPart)[0];
    }

    /** What the next click would pick, lit while the pointer is over it. */
    private _subHighlight?: VisualShapeData;

    protected override setHighlight(view: IView, event: PointerEvent) {
        const hit = this.mouse.isDown ? undefined : this.subShapeAt(view, event);
        // the same edge or face as a move ago keeps its label: no rebuild on every pointer move
        const key = hit && `${hit.owner.node.id}:${hit.shape.shapeType}:${hit.indexes.join(",")}`;
        this.cleanSubHighlight(key !== undefined && key === this._edgeLabelKey);
        if (!hit) {
            super.setHighlight(view, event);
            return;
        }
        super.cleanHighlights();
        const state =
            hit.shape.shapeType === ShapeTypes.face ? VisualStates.faceHighlight : VisualStates.edgeHighlight;
        this.document.visual.highlighter.addState(hit.owner, state, hit.shape.shapeType, ...hit.indexes);
        this._subHighlight = hit;
        if (key !== this._edgeLabelKey) {
            this.showEdgeLabel(view, hit);
            this._edgeLabelKey = key;
        }
        view.update();
    }

    /** The hovered edge's size, or a round face's diameter, beside it as Shapr3D shows it. */
    private _edgeLabel?: IHtmlText;
    private _edgeLabelKey?: string;

    private showEdgeLabel(view: IView, hit: VisualShapeData) {
        const scale = transformScale(hit.transform);
        let text: string | undefined;
        let point: XYZ | undefined;
        if (hit.shape.shapeType === ShapeTypes.edge) {
            text = edgeHoverText(hit.shape as IEdge, scale);
            point = edgeHoverPoint(hit.shape as IEdge, hit.transform);
        } else if (hit.shape.shapeType === ShapeTypes.face) {
            text = faceHoverText(hit.shape as IFace, scale);
            point = hit.point;
        }
        if (text === undefined || point === undefined) return;
        this._edgeLabel = view.htmlText(text, point, { hideDelete: true });
    }

    protected override cleanHighlights(): void {
        this.cleanSubHighlight();
        super.cleanHighlights();
    }

    private cleanSubHighlight(keepLabel = false) {
        if (!keepLabel) {
            this._edgeLabel?.dispose();
            this._edgeLabel = undefined;
            this._edgeLabelKey = undefined;
        }
        const hit = this._subHighlight;
        if (!hit) return;
        const state =
            hit.shape.shapeType === ShapeTypes.face ? VisualStates.faceHighlight : VisualStates.edgeHighlight;
        this.document.visual.highlighter.removeState(hit.owner, state, hit.shape.shapeType, ...hit.indexes);
        this._subHighlight = undefined;
    }

    override pointerDown(view: IView, event: PointerEvent): void {
        if (event.button === 0 && event.isPrimary) {
            this._pendingDrag = this.hitDimension(view, event);
            this._pendingBed = this._pendingDrag ? undefined : BedDrag.at(view, event);
            if (this._pendingDrag || this._pendingBed) {
                // Mirrors SelectionHandler.pointerDown minus the rectangle: dragging an
                // annotation must not start a rubber band.
                event.preventDefault();
                this.mouse = { isDown: true, x: event.offsetX, y: event.offsetY };
                this.pointerEventMap.set(event.pointerId, event);
                return;
            }
        }
        super.pointerDown(view, event);
    }

    override pointerMove(view: IView, event: PointerEvent): void {
        if (this._pendingBed && (this._bedDragging || this.movedBeyond(DRAG_START_PX, event))) {
            this._bedDragging = true;
            this._pendingBed.move(view, event);
            return;
        }
        if (this._pendingDrag && !this._drag && this.movedBeyond(DRAG_START_PX, event)) {
            const transaction = new Transaction(this.document, "drag annotation");
            transaction.start();
            const objectSnap = this._pendingDrag.grip === "textPoint" ? undefined : this.createObjectSnap();
            this._drag = { ...this._pendingDrag, transaction, objectSnap };
        }
        if (this._drag) {
            const point = this.dragPoint(view, this._drag, event);
            if (point !== undefined) {
                this._drag.node[this._drag.grip] = this._drag.inverse?.ofPoint(point) ?? point;
            }
            view.update();
            return;
        }
        super.pointerMove(view, event);
    }

    /** Where the dragged grip goes: a snapped feature point if one is near, else the drag plane. */
    private dragPoint(view: IView, drag: ActiveDimensionDrag, event: PointerEvent): XYZ | undefined {
        if (drag.objectSnap) {
            // Faces are detected so the snap's occlusion filter can drop what the face under
            // the cursor hides, and moved last: snapOnShape reads feature points from the
            // first shapes, and a face has none.
            const detected = view.detectShapes(
                (ShapeTypes.edge | ShapeTypes.vertex | ShapeTypes.face) as ShapeType,
                event.offsetX,
                event.offsetY,
                undefined,
                NOT_REFERENCE_GEOMETRY_FILTER,
            );
            const shapes = [
                ...detected.filter((x) => x.shape.shapeType !== ShapeTypes.face),
                ...detected.filter((x) => x.shape.shapeType === ShapeTypes.face),
            ];
            const snaped = drag.objectSnap.snap({ view, mx: event.offsetX, my: event.offsetY, shapes });
            drag.objectSnap.handleSnaped?.(this.document, snaped);
            if (snaped?.point !== undefined) return snaped.point;
        }
        return drag.plane.intersectRay(view.rayAt(event.offsetX, event.offsetY));
    }

    protected createObjectSnap(): ObjectSnap {
        return new ObjectSnap(Config.instance.snapType);
    }

    override pointerUp(view: IView, event: PointerEvent): void {
        const bed = this._pendingBed;
        this._pendingBed = undefined;
        if (bed && this._bedDragging) {
            this._bedDragging = false;
            bed.commit();
            this.mouse.isDown = false;
            this.pointerEventMap.delete(event.pointerId);
            view.update();
            return;
        }
        if (this._drag) {
            this.endDrag("commit");
            this.mouse.isDown = false;
            this.pointerEventMap.delete(event.pointerId);
            view.update();
            return;
        }
        this._pendingDrag = undefined;
        super.pointerUp(view, event);
    }

    override pointerOut(view: IView, event: PointerEvent): void {
        // The pointer left the canvas mid-drag: keep what was dragged so far.
        this.endDrag("commit");
        this.endBedDrag("commit");
        super.pointerOut(view, event);
    }

    override keyDown(view: IView, event: KeyboardEvent): void {
        if (event.key === "Escape" && this._drag) {
            this.endDrag("rollback");
            return;
        }
        if (event.key === "Escape" && this._bedDragging) {
            this.endBedDrag("rollback");
            view.update();
            return;
        }
        super.keyDown(view, event);
    }

    override disposeInternal() {
        this.endDrag("rollback");
        this.endBedDrag("rollback");
        this.document.selection.onNodeChanged.remove(this.handleSelectionChanged);
        this.document.selection.onShapeChanged.remove(this.handleShapesChanged);
        super.disposeInternal();
    }

    private endBedDrag(action: "commit" | "rollback") {
        const bed = this._pendingBed;
        const dragging = this._bedDragging;
        this._pendingBed = undefined;
        this._bedDragging = false;
        if (!bed || !dragging) return;
        if (action === "commit") bed.commit();
        else bed.cancel();
    }

    private endDrag(action: "commit" | "rollback") {
        const drag = this._drag;
        this._pendingDrag = undefined;
        this._drag = undefined;
        if (!drag) return;
        drag.objectSnap?.clear();
        if (action === "commit") {
            this.settleAssociation(drag);
            drag.transaction.commit();
        } else {
            drag.transaction.rollback();
        }
    }

    /**
     * A bound dimension's attachment points are derived from geometry: dragging the
     * text point only moves the stored placement (the association survives), and a
     * linear dimension's end grip detaches just that end — the other stays anchored.
     * Anything else is a hand edit to derived geometry, so it drops the association
     * whole. All writes land in the drag's transaction, so undo restores it.
     */
    private settleAssociation(drag: ActiveDimensionDrag): void {
        const association = drag.node.association;
        if (association === undefined) return;

        if (drag.grip === "textPoint") {
            drag.node.refreshAssociationPlacement();
            return;
        }

        const grip = drag.grip;
        if (association.kind === "pointPair" && grip !== "centerPoint") {
            const world = drag.node.worldTransform().ofPoint(drag.node[grip]);
            // The association stores world coordinates; its free anchor is the grip's
            // new position, while the other end keeps following its geometry.
            drag.node.association =
                grip === "startPoint"
                    ? { ...association, start: { point: { x: world.x, y: world.y, z: world.z } } }
                    : { ...association, end: { point: { x: world.x, y: world.y, z: world.z } } };
            return;
        }

        drag.node.association = undefined;
    }

    private movedBeyond(px: number, event: PointerEvent) {
        return Math.abs(event.offsetX - this.mouse.x) > px || Math.abs(event.offsetY - this.mouse.y) > px;
    }

    private hitDimension(view: IView, event: PointerEvent): PendingDimensionDrag | undefined {
        for (const visual of view.detectVisual(event.offsetX, event.offsetY)) {
            const node = view.document.visual.context.getNode(visual);
            if (node instanceof DimensionAnnotation) {
                const grip = this.nearestGrip(view, node, event);
                const drag = dimensionDragPlane(node, grip);
                return drag ? { node, grip, ...drag } : undefined;
            }
        }
        return undefined;
    }

    private nearestGrip(view: IView, node: DimensionAnnotation, event: PointerEvent): DimensionGrip {
        const world = node.worldTransform();
        let grip: DimensionGrip = "textPoint";
        let best = GRIP_HIT_PX;
        for (const candidate of ["startPoint", "endPoint", "centerPoint"] as const) {
            const point = node[candidate];
            if (point === undefined) continue; // only an angular dimension has a vertex grip
            const s = view.worldToScreen(world.ofPoint(point));
            const distance = Math.hypot(s.x - event.offsetX, s.y - event.offsetY);
            if (distance < best) {
                best = distance;
                grip = candidate;
            }
        }
        return grip;
    }
}

/**
 * The plane a grip moves in: the dimension's own plane (in world space), anchored at
 * the grip so the first drag frame does not jump. Undefined for a degenerate
 * (invisible) dimension. `inverse` maps world drag points back to annotation-local.
 */
function dimensionDragPlane(
    node: DimensionAnnotation,
    grip: DimensionGrip,
): { plane: Plane; inverse?: Matrix4 } | undefined {
    const world = node.worldTransform();
    const center = node.centerPoint;
    const planeNormal = node.planeNormal;
    const layout = dimensionLayoutFor(
        node.dimensionType,
        world.ofPoint(node.startPoint),
        world.ofPoint(node.endPoint),
        world.ofPoint(node.textPoint),
        1,
        center === undefined ? undefined : world.ofPoint(center),
        planeNormal === undefined ? undefined : world.ofVector(planeNormal).normalize(),
    );
    if (layout === undefined) return undefined;
    const origin = node[grip];
    if (origin === undefined) return undefined;
    return {
        plane: new Plane({
            origin: world.ofPoint(origin),
            normal: layout.normal,
            xvec: layout.direction,
        }),
        inverse: world.invert(),
    };
}
