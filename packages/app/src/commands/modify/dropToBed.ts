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
} from "@chili3d/core";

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
    icon: "icon-move",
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
        Transaction.execute(this.document, "excute modify.dropToBed", () => {
            for (const node of nodes) {
                const distance = dropDistance(node);
                if (distance === undefined || Math.abs(distance) < 1e-9) continue;
                moveBy(node, Matrix4.fromTranslation(0, 0, distance));
            }
            this.document.visual.update();
        });
    }
}

export function moveBy(node: VisualNode, transform: Matrix4) {
    const apply = (node as { applyTransform?: (matrix: Matrix4) => boolean }).applyTransform;
    if (apply === undefined) node.transform = node.transform.multiply(transform);
    else if (apply.call(node, transform) === false)
        PubSub.default.pub("showToast", "toast.node.transformRefused");
}
