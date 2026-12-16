// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { carrierOf, type Matrix4, PubSub, type VisualNode, type XYZ } from "@chili3d/core";

/** A parametric body records the move through its own hook; anything else just moves. */
export function moveBy(node: VisualNode, transform: Matrix4) {
    const apply = (node as { applyTransform?: (matrix: Matrix4) => boolean }).applyTransform;
    if (apply === undefined) node.transform = node.transform.multiply(transform);
    else if (apply.call(node, transform) === false)
        PubSub.default.pub("showToast", "toast.node.transformRefused");
}

/**
 * A linked copy reads its original's shape, and moving a parametric body bakes the move into
 * that shape — so a copy moving with its original is carried along. Its own move is what is left.
 */
export function carriedMoves<T extends { node: VisualNode; delta: XYZ }>(moves: readonly T[]): T[] {
    const nodes = moves.map((move) => move.node);
    return moves.map((move) => {
        const carrier = carrierOf(move.node, nodes);
        const carried = carrier === undefined ? undefined : moves.find((m) => m.node === carrier)?.delta;
        return carried === undefined ? move : { ...move, delta: move.delta.sub(carried) };
    });
}
