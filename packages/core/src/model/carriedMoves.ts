// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import type { Matrix4 } from "../math";
import { isInstanceNode } from "./instanceNodeContract";
import type { INode } from "./node";
import { VisualNode } from "./visualNode";

/**
 * The node among `moving` whose move carries `node` along: its original, when moving that
 * original writes the move into the shape the copy reads (`bakesTransform`). A command that
 * moves both must leave such a copy out, or subtract the carried move, or it goes twice as far.
 */
export function carrierOf(node: INode, moving: Iterable<INode>): VisualNode | undefined {
    if (!isInstanceNode(node)) return undefined;
    for (const other of moving) {
        if (other.id === node.sourceId && other instanceof VisualNode && other.bakesTransform) return other;
    }
    return undefined;
}

/**
 * Moves a copy that its original's move already carries: that move acts in the copy's own
 * frame, so its placement becomes M⁻¹·T·M to land where moving it in the world would have.
 * (For a plain shift that is T itself — the copy keeps its placement.)
 */
export function moveCarriedCopy(node: VisualNode, transform: Matrix4): void {
    const inverse = transform.invert();
    if (inverse !== undefined) node.transform = inverse.multiply(node.transform).multiply(transform);
}
