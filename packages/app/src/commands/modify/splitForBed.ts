// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    command,
    EditableShapeNode,
    GetOrSelectNodeStep,
    I18n,
    type IShape,
    type IStep,
    MultistepCommand,
    PubSub,
    ShapeNode,
    splitPlan,
    splitShape,
    Transaction,
} from "@chili3d/core";
import { div, input, label } from "@chili3d/element";

/** A K2 bed is 260 mm; a little less leaves room for a brim. */
export const DEFAULT_PIECE_LENGTH = 250;

/** "250" or "180,5" → mm; anything not between 10 and 1000 is refused. */
export function pieceLength(text: string): number | undefined {
    const value = Number(text.trim().replace(",", "."));
    return Number.isFinite(value) && value >= 10 && value <= 1000 ? value : undefined;
}

/**
 * Split for the bed: a part longer than the printer can take is cut across its longest side into
 * equal pieces that each fit, laid out with a gap. The pieces replace the part.
 */
@command({ key: "modify.splitForBed", icon: "icon-split" })
export class SplitForBedCommand extends MultistepCommand {
    protected override getSteps(): IStep[] {
        return [new GetOrSelectNodeStep("prompt.select.models", { multiple: true })];
    }

    protected override executeMainTask() {
        const nodes = (this.stepDatas[0].nodes ?? []).filter(
            (node): node is ShapeNode => node instanceof ShapeNode && node.shape.isOk,
        );
        if (nodes.length === 0) {
            PubSub.default.pub("showToast", "toast.select.noSelected");
            return;
        }
        const length = input({
            value: String(DEFAULT_PIECE_LENGTH),
            style: { width: "70px" },
            onkeydown: (e) => e.stopPropagation(),
        });
        const content = div(
            { style: { display: "flex", alignItems: "center", gap: "8px" } },
            label({ textContent: I18n.translate("splitForBed.length") }),
            length,
        );
        PubSub.default.pub("showDialog", "command.modify.splitForBed", content, () => {
            const max = pieceLength(length.value);
            if (max === undefined) {
                PubSub.default.pub("showToast", "splitForBed.invalid");
                return;
            }
            PubSub.default.pub("showToast", "bolt.busy");
            setTimeout(() => this.split(nodes, max), 50);
        });
    }

    private split(nodes: ShapeNode[], max: number) {
        let cut = 0;
        Transaction.execute(this.document, "excute modify.splitForBed", () => {
            for (const node of nodes) {
                const pieces = piecesOf(node, max);
                if (!pieces) continue;
                replace(node, pieces);
                cut++;
            }
            this.document.visual.update();
        });
        PubSub.default.pub("showToast", cut > 0 ? "splitForBed.done:{0}" : "splitForBed.fits", cut);
    }
}

function piecesOf(node: ShapeNode, max: number): IShape[] | undefined {
    const world = node.shape.value.transformedMul(node.worldTransform());
    const box = world.boundingBox();
    const plan = splitPlan([box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z], max);
    if (!plan) return undefined;
    const pieces = splitShape(shapeFactory, world, plan);
    if (!pieces.isOk) {
        PubSub.default.pub("showToast", "error.default:{0}", pieces.error);
        return undefined;
    }
    return pieces.value;
}

function replace(node: ShapeNode, pieces: IShape[]) {
    const parent = node.parent;
    if (!parent) return;
    pieces.forEach((shape, i) => {
        const name = `${node.name} ${i + 1}/${pieces.length}`;
        parent.add(new EditableShapeNode({ document: node.document, name, shape }));
    });
    parent.remove(node);
}
