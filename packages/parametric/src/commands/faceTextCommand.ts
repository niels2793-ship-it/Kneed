// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    command,
    type FaceTextMode,
    type FaceTextOptions,
    type FontOutline,
    faceTextTool,
    fittingSize,
    GetOrSelectShapeStep,
    I18n,
    type IFace,
    type IStep,
    loadBundledFont,
    MultistepCommand,
    PubSub,
    planarFaceCenter,
    readingDirection,
    ShapeNode,
    ShapeTypes,
    Transaction,
    type XYZ,
} from "@chili3d/core";
import { div, input, label, option, select } from "@chili3d/element";
import { applyTools } from "./toolBoolean";

const MODES: FaceTextMode[] = ["engrave", "emboss"];

/** Where the text goes: the middle of the face, its outward normal, and how much room it has. */
export interface FaceSpot {
    centre: XYZ;
    out: XYZ;
    /** Room along the reading direction and up from it, in mm. */
    room: number;
    height: number;
}

/** The spot on a flat face (in world space), or undefined for a curved face. */
export function faceSpot(face: IFace): FaceSpot | undefined {
    const centre = planarFaceCenter(face);
    const out = face.normal(0, 0)[1].normalize();
    if (!centre || !out) return undefined;
    const right = readingDirection(out);
    const up = out.cross(right).normalize() ?? right;
    const box = face.boundingBox();
    const span = (axis: XYZ) =>
        Math.abs(axis.x) * (box.max.x - box.min.x) +
        Math.abs(axis.y) * (box.max.y - box.min.y) +
        Math.abs(axis.z) * (box.max.z - box.min.z);
    return { centre, out, room: span(right), height: span(up) };
}

/** "0,6" or "2" → mm; undefined unless between `min` and `max`. */
function mm(text: string, min: number, max: number): number | undefined {
    const value = Number(text.trim().replace(",", "."));
    return Number.isFinite(value) && value >= min && value <= max ? value : undefined;
}

/**
 * Text on a face: pick a flat face, type the text, and it is cut into the face or stands out of it,
 * centred and level, at a size that fits the face. On a parametric body it lands as a feature.
 */
@command({ key: "feature.faceText", icon: "icon-text" })
export class FaceTextCommand extends MultistepCommand {
    protected override getSteps(): IStep[] {
        return [new GetOrSelectShapeStep(ShapeTypes.face, "prompt.select.faces")];
    }

    protected override async executeMainTask() {
        const node = this.stepDatas[0].shapes[0]?.owner.node;
        const spot = faceSpot(this.transformdFirstShape(this.stepDatas[0]) as IFace);
        if (!spot || !(node instanceof ShapeNode)) {
            PubSub.default.pub("showToast", "faceText.notFlat");
            return;
        }
        const font = await loadBundledFont();
        if (!font.isOk) {
            PubSub.default.pub("showToast", "error.default:{0}", font.error);
            return;
        }
        this.ask(node, spot, font.value);
    }

    private ask(node: ShapeNode, spot: FaceSpot, font: FontOutline) {
        const stop = (e: KeyboardEvent) => e.stopPropagation();
        const text = input({ value: "Kneed", onkeydown: stop });
        const size = input({ style: { width: "60px" }, onkeydown: stop });
        const fit = () => {
            size.value = fittingSize(font, text.value, spot.room, spot.height).toFixed(1).replace(".", ",");
        };
        text.addEventListener("input", fit);
        fit();
        const depth = input({ value: "0,6", style: { width: "60px" }, onkeydown: stop });
        const mode = select(
            { onkeydown: stop },
            ...MODES.map((m) => option({ value: m, textContent: I18n.translate(`faceText.${m}`) })),
        );
        mode.value = "engrave";
        const row = (
            key: "faceText.text" | "faceText.size" | "faceText.depth" | "faceText.mode",
            field: HTMLElement,
        ) => div({ style: { display: "contents" } }, label({ textContent: I18n.translate(key) }), field);
        const content = div(
            {
                style: {
                    display: "grid",
                    gridTemplateColumns: "auto auto",
                    alignItems: "center",
                    gap: "10px 16px",
                },
            },
            row("faceText.text", text),
            row("faceText.mode", mode),
            row("faceText.size", size),
            row("faceText.depth", depth),
        );
        PubSub.default.pub("showDialog", "command.feature.faceText", content, () => {
            const options = {
                text: text.value,
                size: mm(size.value, 1, 200),
                depth: mm(depth.value, 0.1, 20),
                mode: mode.value as FaceTextMode,
            };
            if (!options.text.trim() || options.size === undefined || options.depth === undefined) {
                PubSub.default.pub("showToast", "faceText.invalid");
                return;
            }
            PubSub.default.pub("showToast", "bolt.busy");
            setTimeout(() => this.write(node, spot, font, options as FaceTextOptions), 50);
        });
    }

    private write(node: ShapeNode, spot: FaceSpot, font: FontOutline, options: FaceTextOptions) {
        const tool = faceTextTool(font, spot.centre, spot.out, options);
        if (!tool.isOk) {
            PubSub.default.pub("showToast", "error.default:{0}", tool.error);
            return;
        }
        const operation = options.mode === "engrave" ? "cut" : "fuse";
        try {
            Transaction.execute(node.document, "excute feature.faceText", () => {
                applyTools(node, [{ tool: tool.value, name: `"${options.text.trim()}"`, operation }]);
                node.document.visual.update();
            });
        } catch (e) {
            PubSub.default.pub("showToast", "error.default:{0}", String(e));
        }
    }
}
