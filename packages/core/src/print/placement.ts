// Part of the Kneed project, under the AGPL-3.0 License.
//
// Placing parts on the bed by number, as a slicer does: where the middle of their footprint is,
// and a turn about the vertical through it.

import type { IDocument } from "../document";
import { Transaction } from "../foundation";
import { Matrix4, XYZ } from "../math";
import { carrierOf, moveCarriedCopy, type VisualNode } from "../model";

/** The middle of the parts' footprint, at the bed; undefined when none has a size. */
export function placementCentre(nodes: readonly VisualNode[]): XYZ | undefined {
    let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const node of nodes) {
        const box = node.boundingBox();
        if (!box) continue;
        [x0, x1] = [Math.min(x0, box.min.x), Math.max(x1, box.max.x)];
        [y0, y1] = [Math.min(y0, box.min.y), Math.max(y1, box.max.y)];
    }
    if (!Number.isFinite(x0)) return undefined;
    return new XYZ((x0 + x1) / 2, (y0 + y1) / 2, 0);
}

/** A parametric body records the move through its own hook; anything else just moves. */
function moveBy(node: VisualNode, transform: Matrix4): boolean {
    const apply = (node as { applyTransform?: (matrix: Matrix4) => boolean }).applyTransform;
    if (apply !== undefined) return apply.call(node, transform) !== false;
    node.transform = node.transform.multiply(transform);
    return true;
}

/** Moves the parts together by `transform`, in one undoable step; false when one refused. */
export function placeParts(document: IDocument, nodes: readonly VisualNode[], transform: Matrix4): boolean {
    let moved = true;
    Transaction.execute(document, "place parts", () => {
        for (const node of nodes) {
            if (carrierOf(node, nodes) !== undefined) moveCarriedCopy(node, transform);
            else if (!moveBy(node, transform)) moved = false;
        }
    });
    document.visual.update();
    return moved;
}

/** Puts the middle of the parts' footprint at (x, y); a coordinate left undefined stays. */
export function movePartsTo(
    document: IDocument,
    nodes: readonly VisualNode[],
    x: number | undefined,
    y: number | undefined,
): boolean {
    const centre = placementCentre(nodes);
    if (centre === undefined) return false;
    const [dx, dy] = [(x ?? centre.x) - centre.x, (y ?? centre.y) - centre.y];
    if (Math.abs(dx) < 1e-9 && Math.abs(dy) < 1e-9) return true;
    return placeParts(document, nodes, Matrix4.fromTranslation(dx, dy, 0));
}

/** Turns the parts together by `degrees` (counter-clockwise from above) where they stand. */
export function turnParts(document: IDocument, nodes: readonly VisualNode[], degrees: number): boolean {
    const centre = placementCentre(nodes);
    if (centre === undefined || !Number.isFinite(degrees)) return false;
    if (degrees % 360 === 0) return true;
    return placeParts(document, nodes, Matrix4.fromAxisRad(centre, XYZ.unitZ, (degrees * Math.PI) / 180));
}
