// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { type IDocument, storedBed, type VisualNode } from "@chili3d/core";
import { nodeColor, savedSlots } from "./colorSlots";
import { build3mf, type ColorPart } from "./threeMf";

const DEFAULT_BED = { width: 260, depth: 260 };

/**
 * A 3MF of the given parts for another slicer (Creality Print, Orca, Bambu Studio): each part a
 * part of one object, with the CFS slot its colour has in the Printen panel, centred on the bed.
 */
export async function export3mf(
    document: IDocument,
    nodes: VisualNode[],
    stlOf: (node: VisualNode) => Promise<Uint8Array | undefined>,
): Promise<Uint8Array | undefined> {
    const colors = nodes.map((node) => nodeColor(document, node));
    const slots = savedSlots(colors);
    const parts: ColorPart[] = [];
    for (const [i, node] of nodes.entries()) {
        const stl = await stlOf(node);
        if (!stl || stl.byteLength <= 84) continue;
        parts.push({ name: node.name, slot: slots[colors[i]] ?? 1, stl });
    }
    if (parts.length === 0) return undefined;
    const bed = storedBed() ?? DEFAULT_BED;
    return build3mf(parts, { x: bed.width / 2, y: bed.depth / 2 });
}
