// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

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
