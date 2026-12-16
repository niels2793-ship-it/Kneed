// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    type BoundingBox,
    command,
    type IApplication,
    type ICommand,
    Matrix4,
    PubSub,
    storedBed,
    Transaction,
    type VisualNode,
    XYZ,
} from "@chili3d/core";
import { isPickablePart } from "../clipboard";
import { moveBy } from "./dropToBed";

/** The space between two parts on the bed, in millimetres. */
export const ARRANGE_GAP = 5;
const DEFAULT_BED = { width: 260, depth: 260 };

export interface Footprint {
    width: number;
    depth: number;
}

/**
 * Rows of parts, deepest first, left to right: where each footprint's front-left corner goes,
 * with the whole layout centred on a bed centred on the origin. `fits` is false when the rows
 * run past the bed — the parts are placed all the same, so the user sees what is too much.
 */
export function shelfPack(
    parts: readonly Footprint[],
    bed: Footprint,
    gap = ARRANGE_GAP,
): { corners: { x: number; y: number }[]; fits: boolean } {
    const order = parts.map((_, i) => i).sort((a, b) => parts[b].depth - parts[a].depth);
    const corners: { x: number; y: number }[] = new Array(parts.length);
    let x = 0;
    let y = 0;
    let rowDepth = 0;
    let usedWidth = 0;
    for (const i of order) {
        const part = parts[i];
        if (x > 0 && x + part.width > bed.width) {
            y += rowDepth + gap;
            x = 0;
            rowDepth = 0;
        }
        corners[i] = { x, y };
        usedWidth = Math.max(usedWidth, x + part.width);
        x += part.width + gap;
        rowDepth = Math.max(rowDepth, part.depth);
    }
    const usedDepth = y + rowDepth;
    const shiftX = -usedWidth / 2;
    const shiftY = -usedDepth / 2;
    return {
        corners: corners.map((c) => ({ x: c.x + shiftX, y: c.y + shiftY })),
        fits: usedWidth <= bed.width && usedDepth <= bed.depth,
    };
}

/** Arrange on bed: the selected parts (or every visible part) side by side on the print bed. */
@command({ key: "modify.arrangeOnBed", icon: "icon-array" })
export class ArrangeOnBedCommand implements ICommand {
    async execute(application: IApplication): Promise<void> {
        const document = application.activeView?.document;
        if (document === undefined) return;
        const selected = document.selection.getSelectedNodes().filter(isPickablePart);
        const nodes: VisualNode[] =
            selected.length > 0
                ? selected
                : document.modelManager.findNodes(isPickablePart).filter(isPickablePart);
        const parts = nodes
            .map((node) => ({ node, box: node.boundingBox() }))
            .filter((x): x is { node: VisualNode; box: BoundingBox } => x.box !== undefined);
        if (parts.length === 0) {
            PubSub.default.pub("showToast", "toast.select.noSelected");
            return;
        }
        const bed = storedBed() ?? DEFAULT_BED;
        const footprints = parts.map(({ box }) => ({
            width: box.max.x - box.min.x,
            depth: box.max.y - box.min.y,
        }));
        const { corners, fits } = shelfPack(footprints, bed);
        const moves = carriedMoves(
            parts.map(({ node, box }, i) => ({
                node,
                delta: new XYZ({ x: corners[i].x - box.min.x, y: corners[i].y - box.min.y, z: -box.min.z }),
            })),
        );
        Transaction.execute(document, "excute modify.arrangeOnBed", () => {
            for (const { node, delta } of moves) {
                if (delta.length() > 1e-6) moveBy(node, Matrix4.fromTranslation(delta.x, delta.y, delta.z));
            }
            document.visual.update();
        });
        if (!fits) PubSub.default.pub("showToast", "toast.arrange.tooBig");
    }
}

/**
 * A linked copy reads its original's shape, and moving a parametric body bakes the move into
 * that shape (`applyTransform`) — so the copy is carried along. Its own move is what is left.
 */
export function carriedMoves<T extends { node: VisualNode; delta: XYZ }>(moves: readonly T[]): T[] {
    const baked = new Map<string, XYZ>();
    for (const { node, delta } of moves) {
        if (typeof (node as { applyTransform?: unknown }).applyTransform === "function")
            baked.set(node.id, delta);
    }
    return moves.map((move) => {
        const sourceId = (move.node as { isInstance?: boolean; sourceId?: string }).isInstance
            ? (move.node as { sourceId?: string }).sourceId
            : undefined;
        const carried = sourceId === undefined ? undefined : baked.get(sourceId);
        return carried === undefined ? move : { ...move, delta: move.delta.sub(carried) };
    });
}
