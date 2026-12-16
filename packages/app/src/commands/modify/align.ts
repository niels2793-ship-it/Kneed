// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    type BoundingBox,
    command,
    GetOrSelectNodeStep,
    I18n,
    type I18nKeys,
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
import { div, label, option, select } from "@chili3d/element";
import { carriedMoves } from "./moveUtils";

/** Where along one axis the parts line up with the first one: its low side, middle or high side. */
export type AlignMode = "none" | "min" | "center" | "max";

export interface AlignChoice {
    x: AlignMode;
    y: AlignMode;
    z: AlignMode;
}

type Axis = keyof AlignChoice;

function anchor(box: BoundingBox, axis: Axis, mode: AlignMode): number {
    if (mode === "min") return box.min[axis];
    if (mode === "max") return box.max[axis];
    return (box.min[axis] + box.max[axis]) / 2;
}

/** How far a part with box `box` moves along each axis to line up with `reference`. */
export function alignOffset(reference: BoundingBox, box: BoundingBox, choice: AlignChoice) {
    const along = (axis: Axis) =>
        choice[axis] === "none" ? 0 : anchor(reference, axis, choice[axis]) - anchor(box, axis, choice[axis]);
    return { x: along("x"), y: along("y"), z: along("z") };
}

function movable(node: unknown): node is VisualNode {
    return (
        node instanceof VisualNode &&
        !isReferenceGeometryNode(node) &&
        node.transformMode !== "none" &&
        !isConsumedTool(node)
    );
}

const AXES: { axis: Axis; title: I18nKeys; modes: [AlignMode, I18nKeys][] }[] = [
    {
        axis: "x",
        title: "align.x",
        modes: [
            ["none", "align.none"],
            ["min", "align.left"],
            ["center", "align.center"],
            ["max", "align.right"],
        ],
    },
    {
        axis: "y",
        title: "align.y",
        modes: [
            ["none", "align.none"],
            ["min", "align.front"],
            ["center", "align.center"],
            ["max", "align.back"],
        ],
    },
    {
        axis: "z",
        title: "align.z",
        modes: [
            ["none", "align.none"],
            ["min", "align.bottom"],
            ["center", "align.center"],
            ["max", "align.top"],
        ],
    },
];

/** Align: the other picked parts line up with the first one, per axis, by a side or the middle. */
@command({
    key: "modify.align",
    icon: "icon-move",
})
export class AlignCommand extends MultistepCommand {
    protected override getSteps(): IStep[] {
        return [new GetOrSelectNodeStep("prompt.select.models", { multiple: true })];
    }

    protected override executeMainTask() {
        const nodes = (this.stepDatas[0].nodes ?? []).filter(movable);
        const reference = nodes[0]?.boundingBox();
        if (nodes.length < 2 || !reference) {
            PubSub.default.pub("showToast", "toast.align.twoParts");
            return;
        }
        const choice: AlignChoice = { x: "none", y: "none", z: "none" };
        const rows = AXES.map(({ axis, title, modes }) => {
            const field = select(
                { onchange: (e) => (choice[axis] = (e.target as HTMLSelectElement).value as AlignMode) },
                ...modes.map(([value, key]) => option({ value, textContent: I18n.translate(key) })),
            );
            return div(
                { style: { display: "flex", alignItems: "center", gap: "8px" } },
                label({ textContent: I18n.translate(title), style: { minWidth: "120px" } }),
                field,
            );
        });
        const content = div(
            { style: { display: "flex", flexDirection: "column", gap: "10px" } },
            label({ textContent: I18n.translate("prompt.align") }),
            ...rows,
        );
        PubSub.default.pub("showDialog", "command.modify.align", content, () =>
            this.apply(nodes.slice(1), reference, choice),
        );
    }

    private apply(nodes: VisualNode[], reference: BoundingBox, choice: AlignChoice) {
        Transaction.execute(this.document, "excute modify.align", () => {
            const moves = carriedMoves(
                nodes.flatMap((node) => {
                    const box = node.boundingBox();
                    return box ? [{ node, delta: new XYZ(alignOffset(reference, box, choice)) }] : [];
                }),
            );
            for (const { node, delta } of moves) {
                if (Math.abs(delta.x) + Math.abs(delta.y) + Math.abs(delta.z) < 1e-9) continue;
                if (!node.applyTransform(Matrix4.fromTranslation(delta.x, delta.y, delta.z)))
                    PubSub.default.pub("showToast", "toast.node.transformRefused");
            }
            this.document.visual.update();
        });
    }
}
