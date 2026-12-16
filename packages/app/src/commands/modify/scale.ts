// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    BoundingBox,
    carrierOf,
    command,
    GetOrSelectNodeStep,
    I18n,
    type IStep,
    isConsumedTool,
    isReferenceGeometryNode,
    Matrix4,
    MultistepCommand,
    moveCarriedCopy,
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

/** The factor that makes a side of `current` mm come out at the typed size; undefined when unusable. */
export function factorForSize(current: number, text: string): number | undefined {
    const value = Number(text.replace("mm", "").replace(",", ".").trim());
    if (!Number.isFinite(value) || value <= 0 || current <= 0) return undefined;
    const factor = value / current;
    const percent = factor * 100;
    return percent < SCALE_LIMITS.min || percent > SCALE_LIMITS.max ? undefined : factor;
}

const trim = (value: number) => String(Math.round(value * 100) / 100);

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
        this.ask(nodes, box);
    }

    /** The dialog: a percentage, or one side in mm; the other fields follow, the scale stays uniform. */
    private ask(nodes: VisualNode[], box: BoundingBox) {
        const sides = [box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z];
        let factor: number | undefined = 1;
        const percent = input({
            value: "100",
            style: { width: "70px" },
            onkeydown: (e) => e.stopPropagation(),
        });
        const fields = sides.map((side) =>
            input({ value: trim(side), style: { width: "70px" }, onkeydown: (e) => e.stopPropagation() }),
        );
        const show = (from: HTMLInputElement) => {
            if (factor === undefined) return;
            if (from !== percent) percent.value = trim(factor * 100);
            fields.forEach((field, i) => {
                if (field !== from) field.value = trim(sides[i] * factor!);
            });
        };
        percent.oninput = () => {
            factor = scaleFactor(percent.value);
            show(percent);
        };
        fields.forEach((field, i) => {
            field.oninput = () => {
                factor = factorForSize(sides[i], field.value);
                show(field);
            };
        });
        const row = (key: "prompt.scale" | "prompt.scale.size", ...children: HTMLElement[]) =>
            div(
                { style: { display: "flex", alignItems: "center", gap: "6px" } },
                label({ textContent: I18n.translate(key), style: { minWidth: "150px" } }),
                ...children,
            );
        const content = div(
            { style: { display: "flex", flexDirection: "column", gap: "10px" } },
            row("prompt.scale", percent),
            row("prompt.scale.size", ...fields),
        );
        PubSub.default.pub("showDialog", "command.modify.scale", content, () => {
            if (factor === undefined) {
                PubSub.default.pub("showToast", "toast.scale.invalid");
                return;
            }
            if (factor !== 1) this.apply(nodes, scaleAbout(box, factor));
        });
        setTimeout(() => percent.select(), 0);
    }

    private apply(nodes: VisualNode[], matrix: Matrix4) {
        Transaction.execute(this.document, "excute modify.scale", () => {
            for (const node of nodes) {
                // a linked copy scaled with its original is carried by it already
                if (carrierOf(node, nodes) !== undefined) moveCarriedCopy(node, matrix);
                else if (!node.applyTransform(matrix))
                    PubSub.default.pub("showToast", "toast.node.transformRefused");
            }
            this.document.visual.update();
        });
    }
}
