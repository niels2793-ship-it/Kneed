// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    BoundingBox,
    cloneForCopyNode,
    command,
    GetOrSelectNodeStep,
    type IStep,
    isConsumedTool,
    isReferenceGeometryNode,
    Matrix4,
    MultistepCommand,
    PubSub,
    Transaction,
    VisualNode,
} from "@chili3d/core";

/** The gap between a part and its copy, in millimetres. */
export const DUPLICATE_GAP = 5;

/** How far a copy moves along x so it lands just beside the parts it copies. */
export function duplicateOffset(box: BoundingBox | undefined): number {
    if (!box) return DUPLICATE_GAP;
    return box.max.x - box.min.x + DUPLICATE_GAP;
}

/**
 * Duplicate: a copy of the picked parts right beside them, picked in their place — Shapr3D's
 * Ctrl+D. Copies are made the way Move with copy makes them (`cloneForCopyNode`).
 */
@command({
    key: "modify.duplicate",
    icon: "icon-copy",
})
export class DuplicateCommand extends MultistepCommand {
    protected override getSteps(): IStep[] {
        return [new GetOrSelectNodeStep("prompt.select.models", { multiple: true })];
    }

    protected override executeMainTask() {
        const nodes = (this.stepDatas[0].nodes ?? []).filter(
            (node): node is VisualNode =>
                node instanceof VisualNode && !isReferenceGeometryNode(node) && !isConsumedTool(node),
        );
        if (nodes.length === 0) {
            PubSub.default.pub("showToast", "toast.select.noSelected");
            return;
        }
        const box = nodes.reduce<BoundingBox | undefined>(
            (all, node) => BoundingBox.combine(all, node.boundingBox()),
            undefined,
        );
        const shift = Matrix4.fromTranslation(duplicateOffset(box), 0, 0);
        Transaction.execute(this.document, "excute modify.duplicate", () => {
            const copies = nodes.map((node) => cloneForCopyNode(node, shift));
            this.document.modelManager.addNode(...copies);
            this.document.selection.setSelectedNodes(copies, false);
            this.document.visual.update();
        });
    }
}
