// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    addPegs,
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
    plateOf,
    printableNodes,
    putOnPlate,
    Result,
    ShapeNode,
    splitPlan,
    splitShape,
    Transaction,
} from "@chili3d/core";
import { div, input, label, option, select } from "@chili3d/element";

/** A K2 bed is 260 mm; a little less leaves room for a brim. */
export const DEFAULT_PIECE_LENGTH = 250;

/** "250" or "180,5" → mm; anything not between 10 and 1000 is refused. */
export function pieceLength(text: string): number | undefined {
    const value = Number(text.trim().replace(",", "."));
    return Number.isFinite(value) && value >= 10 && value <= 1000 ? value : undefined;
}

/** How the pieces are held together: not at all, loose pins (glued in), or pins printed on. */
export const PIN_STYLES = ["none", "loose", "fixed"] as const;
export type PinStyle = (typeof PIN_STYLES)[number];

export interface SplitChoice {
    max: number;
    pins: PinStyle;
    /** Every piece on a plate of its own, so a long part prints in turns. */
    ownPlates: boolean;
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
        const pins = select(
            { onkeydown: (e) => e.stopPropagation() },
            ...PIN_STYLES.map((p) =>
                option({ value: p, textContent: I18n.translate(`splitForBed.pins.${p}`) }),
            ),
        );
        pins.value = "fixed";
        const ownPlates = input({ type: "checkbox" });
        const row = (...children: (HTMLElement | string)[]) =>
            label({ style: { display: "flex", alignItems: "center", gap: "8px" } }, ...children);
        const content = div(
            { style: { display: "flex", flexDirection: "column", gap: "8px" } },
            row(I18n.translate("splitForBed.length"), length),
            row(I18n.translate("splitForBed.pins"), pins),
            row(ownPlates, I18n.translate("splitForBed.ownPlates")),
        );
        PubSub.default.pub("showDialog", "command.modify.splitForBed", content, () => {
            const max = pieceLength(length.value);
            if (max === undefined) {
                PubSub.default.pub("showToast", "splitForBed.invalid");
                return;
            }
            PubSub.default.pub("showToast", "bolt.busy");
            const choice = { max, pins: pins.value as PinStyle, ownPlates: ownPlates.checked };
            setTimeout(() => this.split(nodes, choice), 50);
        });
    }

    private split(nodes: ShapeNode[], choice: SplitChoice) {
        let cut = 0;
        Transaction.execute(this.document, "excute modify.splitForBed", () => {
            let nextPlate = Math.max(1, ...printableNodes(this.document, true).map(plateOf)) + 1;
            for (const node of nodes) {
                const pieces = piecesOf(node, choice);
                if (!pieces) continue;
                const added = replace(node, pieces);
                if (choice.ownPlates) {
                    // the first piece (and loose pins) stay where the part was, the rest each get a new plate
                    for (const piece of added.slice(1, pieces.pieces.length))
                        putOnPlate([piece], nextPlate++);
                }
                cut++;
            }
            this.document.visual.update();
        });
        PubSub.default.pub("showToast", cut > 0 ? "splitForBed.done:{0}" : "splitForBed.fits", cut);
    }
}

/** The pieces of the part, and, with loose pins, the pins after them (named apart by `replace`). */
function piecesOf(node: ShapeNode, { max, pins }: SplitChoice): Pieces | undefined {
    const world = node.shape.value.transformedMul(node.worldTransform());
    const box = world.boundingBox();
    const plan = splitPlan([box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z], max);
    if (!plan) return undefined;
    const drilled =
        pins === "none"
            ? Result.ok({ shape: world, pins: 0, cuts: [] })
            : drillPinHoles(shapeFactory, world, plan, pins === "fixed");
    if (!drilled.isOk) return failed(drilled.error);
    const split = splitShape(shapeFactory, drilled.value.shape, plan);
    if (!split.isOk) return failed(split.error);
    const pieces = pins === "fixed" ? addPegs(shapeFactory, split.value, plan, drilled.value.cuts) : split;
    if (!pieces.isOk) return failed(pieces.error);
    const loose = pinShapes(shapeFactory, pins === "loose" ? drilled.value.pins : 0, box);
    if (!loose.isOk) return failed(loose.error);
    return { pieces: pieces.value, pins: loose.value };
}

function failed(error: string): undefined {
    PubSub.default.pub("showToast", "error.default:{0}", error);
    return undefined;
}

interface Pieces {
    pieces: IShape[];
    pins: IShape[];
}

/** Puts the pieces, then the loose pins, where the part was; returns them in that order. */
function replace(node: ShapeNode, { pieces, pins }: Pieces): EditableShapeNode[] {
    const parent = node.parent;
    if (!parent) return [];
    const names = [
        ...pieces.map((_, i) => `${node.name} ${i + 1}/${pieces.length}`),
        ...pins.map((_, i) => `${node.name} ${I18n.translate("splitForBed.pin")} ${i + 1}`),
    ];
    const added = [...pieces, ...pins].map(
        (shape, i) => new EditableShapeNode({ document: node.document, name: names[i], shape }),
    );
    // the part's plate goes with its pieces
    putOnPlate(added, plateOf(node));
    for (const piece of added) parent.add(piece);
    parent.remove(node);
    return added;
}
