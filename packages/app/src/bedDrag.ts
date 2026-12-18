// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    type ContactBox,
    contactOffsets,
    currentWorkspace,
    GeometryNode,
    type IDocument,
    type INode,
    type IView,
    isConsumedTool,
    isReferenceGeometryNode,
    Matrix4,
    nearestContact,
    Plane,
    Transaction,
    VisualNode,
    XYZ,
} from "@chili3d/core";
import { moveBy } from "./commands/modify/moveUtils";

/** How close, on screen, a dragged part must come to another before it sticks to it. */
const MAGNET_PX = 8;

/** A part that may be slid over the bed: placed geometry, not a datum or a consumed tool. */
function slidable(node: INode | undefined): node is VisualNode {
    return (
        node instanceof VisualNode &&
        !isReferenceGeometryNode(node) &&
        node.transformMode !== "none" &&
        !isConsumedTool(node)
    );
}

function unionBox(nodes: readonly VisualNode[]): ContactBox | undefined {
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

function otherBoxes(document: IDocument, moving: readonly VisualNode[]): ContactBox[] {
    const parts = document.modelManager.findNodes(
        (node) =>
            node instanceof GeometryNode &&
            node.visible &&
            node.parentVisible &&
            !moving.some((m) => m === node || isInside(node, m)),
    );
    return parts.flatMap((node) => {
        const box = (node as GeometryNode).boundingBox();
        return box ? [box] : [];
    });
}

function isInside(node: INode, ancestor: INode): boolean {
    for (let n = node.parent; n !== undefined; n = n.parent) if (n === ancestor) return true;
    return false;
}

/**
 * The slide along X and Y that the pointer asks for, pulled onto a spot where the parts touch or
 * line up with another part when one is within `tolerance` along that axis.
 */
export function magnetSlide(
    raw: { x: number; y: number },
    moving: ContactBox,
    others: readonly ContactBox[],
    tolerance: number,
): { x: number; y: number } {
    const x = nearestContact(raw.x, contactOffsets(moving, others, 0), tolerance) ?? raw.x;
    const y = nearestContact(raw.y, contactOffsets(moving, others, 1), tolerance) ?? raw.y;
    return { x, y };
}

/**
 * Creality Print's way of placing parts in the Printen workspace: press on a part and slide it
 * over the bed, its height kept. The parts follow the pointer live; letting go places them in
 * one undo step, Escape puts them back. It sticks against other parts as it comes close.
 */
export class BedDrag {
    private readonly originals: Matrix4[];
    private readonly box: ContactBox | undefined;
    private readonly others: ContactBox[];
    private slide = { x: 0, y: 0 };
    /** The live moves, held here so none of them reaches the undo list; rolled back at the end. */
    private live?: Transaction;

    private constructor(
        private readonly document: IDocument,
        readonly nodes: readonly VisualNode[],
        private readonly plane: Plane,
        private readonly grab: XYZ,
    ) {
        this.originals = nodes.map((node) => node.transform);
        this.box = unionBox(nodes);
        this.others = otherBoxes(document, nodes);
    }

    /**
     * A drag ready to start if the pointer is on a part in the Printen workspace: the picked
     * parts when it is one of them, else that part alone.
     */
    static at(view: IView, event: PointerEvent): BedDrag | undefined {
        if (currentWorkspace() !== "print" || event.shiftKey || event.ctrlKey) return undefined;
        const document = view.document;
        const hit = view.detectVisual(event.offsetX, event.offsetY).at(0);
        const node = hit && document.visual.context.getNode(hit);
        if (!slidable(node)) return undefined;
        const selected = document.selection.getSelectedVisualNodes().filter(slidable);
        const nodes = selected.includes(node) ? selected : [node];
        const bottom = unionBox(nodes)?.min.z ?? 0;
        const plane = Plane.XY.translateTo(new XYZ(0, 0, bottom));
        const grab = plane.intersectRay(view.rayAt(event.offsetX, event.offsetY));
        if (grab === undefined) return undefined;
        return new BedDrag(document, nodes, plane, grab);
    }

    move(view: IView, event: PointerEvent): void {
        const here = this.plane.intersectRay(view.rayAt(event.offsetX, event.offsetY));
        if (here === undefined) return;
        const raw = { x: here.x - this.grab.x, y: here.y - this.grab.y };
        const aside = this.plane.intersectRay(view.rayAt(event.offsetX + MAGNET_PX, event.offsetY));
        const tolerance = aside === undefined ? 0 : aside.distanceTo(here);
        this.slide = this.box === undefined ? raw : magnetSlide(raw, this.box, this.others, tolerance);
        const shift = Matrix4.fromTranslation(this.slide.x, this.slide.y, 0);
        if (this.live === undefined) {
            this.live = new Transaction(this.document, "drag on bed");
            this.live.start();
        }
        this.nodes.forEach((node, i) => {
            node.transform = this.originals[i].multiply(shift);
        });
        view.update();
    }

    /** Puts the parts back where they were, recording nothing. */
    cancel(): void {
        this.live?.rollback();
        this.live = undefined;
    }

    /** Places the parts where the drag left them, as one undo step. */
    commit(): void {
        this.cancel();
        if (Math.hypot(this.slide.x, this.slide.y) === 0) return;
        const shift = Matrix4.fromTranslation(this.slide.x, this.slide.y, 0);
        Transaction.execute(this.document, "excute modify.moveArrows", () => {
            for (const node of this.nodes) moveBy(node, shift);
            this.document.visual.update();
        });
        // what was dragged is what the next tool works on, as in Creality Print
        this.document.selection.setSelectedNodes([...this.nodes], false);
    }
}
