// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    command,
    drillPinHoles,
    EditableShapeNode,
    GetOrSelectNodeStep,
    I18n,
    type IShape,
    type IStep,
    MultistepCommand,
    PubSub,
    pinShapes,
    Result,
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
        const pins = input({ type: "checkbox", checked: true });
        const content = div(
            { style: { display: "flex", flexDirection: "column", gap: "8px" } },
            div(
                { style: { display: "flex", alignItems: "center", gap: "8px" } },
                label({ textContent: I18n.translate("splitForBed.length") }),
                length,
            ),
            label(
                { style: { display: "flex", alignItems: "center", gap: "8px" } },
                pins,
                I18n.translate("splitForBed.pins"),
            ),
        );
        PubSub.default.pub("showDialog", "command.modify.splitForBed", content, () => {
            const max = pieceLength(length.value);
            if (max === undefined) {
                PubSub.default.pub("showToast", "splitForBed.invalid");
                return;
            }
            PubSub.default.pub("showToast", "bolt.busy");
            setTimeout(() => this.split(nodes, max, pins.checked), 50);
        });
    }

    private split(nodes: ShapeNode[], max: number, withPins: boolean) {
        let cut = 0;
        Transaction.execute(this.document, "excute modify.splitForBed", () => {
            for (const node of nodes) {
                const pieces = piecesOf(node, max, withPins);
                if (!pieces) continue;
                replace(node, pieces);
                cut++;
            }
            this.document.visual.update();
        });
        PubSub.default.pub("showToast", cut > 0 ? "splitForBed.done:{0}" : "splitForBed.fits", cut);
    }
}

/** The pieces of the part, and, with pins, the loose pins after them (named apart by `replace`). */
function piecesOf(node: ShapeNode, max: number, withPins: boolean): Pieces | undefined {
    const world = node.shape.value.transformedMul(node.worldTransform());
    const box = world.boundingBox();
    const plan = splitPlan([box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z], max);
    if (!plan) return undefined;
    const drilled = withPins
        ? drillPinHoles(shapeFactory, world, plan)
        : Result.ok({ shape: world, pins: 0 });
    if (!drilled.isOk) return failed(drilled.error);
    const pieces = splitShape(shapeFactory, drilled.value.shape, plan);
    if (!pieces.isOk) return failed(pieces.error);
    const pins = pinShapes(shapeFactory, drilled.value.pins, box);
    if (!pins.isOk) return failed(pins.error);
    return { pieces: pieces.value, pins: pins.value };
}

function failed(error: string): undefined {
    PubSub.default.pub("showToast", "error.default:{0}", error);
    return undefined;
}

interface Pieces {
    pieces: IShape[];
    pins: IShape[];
}

function replace(node: ShapeNode, { pieces, pins }: Pieces) {
    const parent = node.parent;
    if (!parent) return;
    pieces.forEach((shape, i) => {
        const name = `${node.name} ${i + 1}/${pieces.length}`;
        parent.add(new EditableShapeNode({ document: node.document, name, shape }));
    });
    pins.forEach((shape, i) => {
        const name = `${node.name} ${I18n.translate("splitForBed.pin")} ${i + 1}`;
        parent.add(new EditableShapeNode({ document: node.document, name, shape }));
    });
    parent.remove(node);
}
