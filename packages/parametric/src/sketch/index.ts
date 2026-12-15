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

import { PubSub } from "@chili3d/core";
import { SketchEditor } from "./editor/sketchEditor";
import { SketchNode } from "./sketchNode";

// Double-clicking a sketch node in the project tree enters its editing session.
PubSub.default.sub("nodeDoubleClicked", (node) => {
    if (node instanceof SketchNode && SketchEditor.getActive()?.node !== node) {
        SketchEditor.enter(node);
    }
});

/**
 * Double-clicking a part in the viewport starts Press Pull on it, as Shapr3D lets a face be
 * dragged straight away. A sketch opens its editing session instead (above).
 */
export function startPressPullOn(node: unknown): boolean {
    if (node instanceof SketchNode || SketchEditor.getActive() !== undefined) return false;
    PubSub.default.pub("executeCommand", "feature.pressPull");
    return true;
}

PubSub.default.sub("partDoubleClicked", startPressPullOn);
