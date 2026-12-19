// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

export * from "./autoConstraints";
export * from "./cornerOps";
export * from "./editor/sketchEditor";
export * from "./externalRef";
export * from "./garlic";
export * from "./ribbon";
export * from "./sketchModel";
export * from "./sketchNode";
export * from "./solver";
export * from "./svgImport";

import "./commands";

import { PubSub, VisualNode, VisualStates } from "@chili3d/core";
import { SketchEditor } from "./editor/sketchEditor";
import { SketchNode } from "./sketchNode";

// Double-clicking a sketch node in the project tree enters its editing session.
PubSub.default.sub("nodeDoubleClicked", (node) => {
    if (node instanceof SketchNode && SketchEditor.getActive()?.node !== node) {
        SketchEditor.enter(node);
    }
});

/**
 * Double-clicking a part in the viewport picks the whole part, as in Shapr3D, where a single
 * click picks the face or edge under the pointer. A sketch opens its editing session instead
 * (above).
 */
export function selectWholePart(node: unknown): boolean {
    if (node instanceof SketchNode || SketchEditor.getActive() !== undefined) return false;
    if (!(node instanceof VisualNode)) return false;
    const selection = node.document.selection;
    selection.setSelectedShapes([], VisualStates.faceSelected, false);
    selection.setSelectedNodes([node], false);
    return true;
}

PubSub.default.sub("partDoubleClicked", selectWholePart);
