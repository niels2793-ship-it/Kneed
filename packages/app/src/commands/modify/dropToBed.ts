// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    command,
    GetOrSelectNodeStep,
    type INode,
    type IStep,
    isConsumedTool,
    isReferenceGeometryNode,
    Matrix4,
    MultistepCommand,
    PubSub,
    Transaction,
    VisualNode,
    XYZ,
} from "@chili3d/core";
import { carriedMoves, moveBy } from "./moveUtils";

/** How far `node` must move up (positive) or down to stand on the bed; undefined when it has no size. */
export function dropDistance(node: VisualNode): number | undefined {
    const box = node.boundingBox();
    if (!box || !Number.isFinite(box.min.z)) return undefined;
    return -box.min.z;
}

function movable(node: INode): node is VisualNode {
    return (
        node instanceof VisualNode &&
        !isReferenceGeometryNode(node) &&
        node.transformMode !== "none" &&
        !isConsumedTool(node)
    );
}

/** Drop to bed: every picked part moves straight up or down until its lowest point is at z = 0. */
@command({
    key: "modify.dropToBed",
    icon: "icon-dropToBed",
})
export class DropToBedCommand extends MultistepCommand {
    protected override getSteps(): IStep[] {
        return [new GetOrSelectNodeStep("prompt.select.models", { multiple: true })];
    }

    protected override executeMainTask() {
        const nodes = (this.stepDatas[0].nodes ?? []).filter(movable);
        if (nodes.length === 0) {
            PubSub.default.pub("showToast", "toast.select.noSelected");
            return;
        }
        const moves = carriedMoves(
            nodes.map((node) => ({ node, delta: new XYZ({ x: 0, y: 0, z: dropDistance(node) ?? 0 }) })),
        );
        Transaction.execute(this.document, "excute modify.dropToBed", () => {
            for (const { node, delta } of moves) {
                if (Math.abs(delta.z) < 1e-9) continue;
                moveBy(node, Matrix4.fromTranslation(0, 0, delta.z));
            }
            this.document.visual.update();
        });
    }
}
