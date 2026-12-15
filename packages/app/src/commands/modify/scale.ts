// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    BoundingBox,
    command,
    GetOrSelectNodeStep,
    I18n,
    type IStep,
    isConsumedTool,
    isReferenceGeometryNode,
    Matrix4,
    MultistepCommand,
    PubSub,
    Transaction,
    VisualNode,
} from "@chili3d/core";
import { div, input, label } from "@chili3d/element";

/** The smallest and largest scale the dialog takes, in percent. */
export const SCALE_LIMITS = { min: 1, max: 10000 };

/** A percentage as typed ("50", "50 %", "1,5") as a factor; undefined when it is no usable size. */
export function scaleFactor(text: string): number | undefined {
    const value = Number(text.replace("%", "").replace(",", ".").trim());
    if (!Number.isFinite(value) || value < SCALE_LIMITS.min || value > SCALE_LIMITS.max) return undefined;
    return value / 100;
}

/**
 * Uniform scale about the middle of the bottom of `box`, so a part on the bed stays on the bed
 * and in its place.
 */
export function scaleAbout(box: BoundingBox, factor: number): Matrix4 {
    const x = (box.min.x + box.max.x) / 2;
    const y = (box.min.y + box.max.y) / 2;
    const z = box.min.z;
    return Matrix4.fromTranslation(-x, -y, -z)
        .multiply(Matrix4.fromScale(factor, factor, factor))
        .multiply(Matrix4.fromTranslation(x, y, z));
}

function scalable(node: unknown): node is VisualNode {
    return (
        node instanceof VisualNode &&
        !isReferenceGeometryNode(node) &&
        node.transformMode !== "none" &&
        !isConsumedTool(node)
    );
}

/** Scale: the picked parts grow or shrink by a percentage, together, standing where they stood. */
@command({
    key: "modify.scale",
    icon: "icon-zoomin",
})
export class ScaleCommand extends MultistepCommand {
    protected override getSteps(): IStep[] {
        return [new GetOrSelectNodeStep("prompt.select.models", { multiple: true })];
    }

    protected override executeMainTask() {
        const nodes = (this.stepDatas[0].nodes ?? []).filter(scalable);
        const box = nodes.reduce<BoundingBox | undefined>(
            (all, node) => BoundingBox.combine(all, node.boundingBox()),
            undefined,
        );
        if (nodes.length === 0 || !box) {
            PubSub.default.pub("showToast", "toast.select.noSelected");
            return;
        }
        const field = input({ value: "100", onkeydown: (e) => e.stopPropagation() });
        const content = div(
            { style: { display: "flex", flexDirection: "column", gap: "10px" } },
            label({ textContent: I18n.translate("prompt.scale") }),
            field,
        );
        PubSub.default.pub("showDialog", "command.modify.scale", content, () => {
            const factor = scaleFactor(field.value);
            if (factor === undefined) {
                PubSub.default.pub("showToast", "toast.scale.invalid");
                return;
            }
            if (factor !== 1) this.apply(nodes, scaleAbout(box, factor));
        });
        setTimeout(() => field.select(), 0);
    }

    private apply(nodes: VisualNode[], matrix: Matrix4) {
        Transaction.execute(this.document, "excute modify.scale", () => {
            for (const node of nodes) {
                if (!node.applyTransform(matrix))
                    PubSub.default.pub("showToast", "toast.node.transformRefused");
            }
            this.document.visual.update();
        });
    }
}
