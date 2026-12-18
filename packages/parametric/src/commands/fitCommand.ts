// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    command,
    FIT_TYPES,
    type FitType,
    formatFits,
    growPart,
    I18n,
    type INode,
    type IStep,
    isReferenceGeometryNode,
    MultistepCommand,
    PubSub,
    parseFits,
    SelectNodeStep,
    ShapeNode,
    Transaction,
} from "@chili3d/core";
import { div, input, label, option, select } from "@chili3d/element";
import { applyTools } from "./toolBoolean";

/** Where the user's own clearance per fit is kept, for every project. */
export const FITS_KEY = "kneed.fits";

export function readFits() {
    return parseFits(globalThis.localStorage?.getItem(FITS_KEY));
}

/** Remembers `mm` as the clearance of `type`; the tolerance test tells what a printer needs. */
export function rememberFit(type: FitType, mm: number) {
    globalThis.localStorage?.setItem(FITS_KEY, formatFits({ ...readFits(), [type]: mm }));
}

const shapeNode = (node: INode): node is ShapeNode =>
    node instanceof ShapeNode && !isReferenceGeometryNode(node) && node.shape.isOk;

/** "0,2" → 0.2; undefined unless between 0 and 2 mm. */
function clearanceOf(text: string): number | undefined {
    const mm = Number(text.trim().replace(",", "."));
    return Number.isFinite(mm) && mm >= 0 && mm <= 2 ? mm : undefined;
}

/**
 * Fit: pick the part that has to fit, then the part it goes into. The second gets the first's
 * shape cut out of it, grown by the clearance of the chosen fit, so the two print to fit. The
 * first part stays as it is. Each fit keeps the clearance the user last gave it.
 */
@command({ key: "modify.fit", icon: "icon-fit" })
export class FitCommand extends MultistepCommand {
    protected override getSteps(): IStep[] {
        return [
            new SelectNodeStep("prompt.select.fitPart", { filter: { allow: shapeNode } }),
            new SelectNodeStep("prompt.select.fitTarget", {
                filter: { allow: (node) => shapeNode(node) && node !== this.stepDatas[0].nodes?.[0] },
            }),
        ];
    }

    protected override executeMainTask() {
        const part = this.stepDatas[0].nodes?.[0];
        const target = this.stepDatas[1].nodes?.[0];
        if (!part || !target || !shapeNode(part) || !shapeNode(target)) return;
        const fits = readFits();
        const stop = (e: KeyboardEvent) => e.stopPropagation();
        const type = select(
            { onkeydown: stop },
            ...FIT_TYPES.map((t) => option({ value: t, textContent: I18n.translate(`fit.${t}`) })),
        );
        type.value = "slide";
        const mm = input({ style: { width: "60px" }, onkeydown: stop });
        const show = () => {
            mm.value = String(fits[type.value as FitType]).replace(".", ",");
        };
        type.addEventListener("change", show);
        show();
        const content = div(
            {
                style: {
                    display: "grid",
                    gridTemplateColumns: "auto auto",
                    alignItems: "center",
                    gap: "10px 16px",
                },
            },
            label({ textContent: I18n.translate("fit.type") }),
            type,
            label({ textContent: I18n.translate("fit.clearance") }),
            mm,
            label({
                textContent: I18n.translate("fit.hint"),
                style: { opacity: "0.7", fontSize: "12px", gridColumn: "1 / -1", contain: "inline-size" },
            }),
        );
        PubSub.default.pub("showDialog", "command.modify.fit", content, () => {
            const clearance = clearanceOf(mm.value);
            if (clearance === undefined) {
                PubSub.default.pub("showToast", "fit.invalid");
                return;
            }
            rememberFit(type.value as FitType, clearance);
            PubSub.default.pub("showToast", "bolt.busy");
            setTimeout(() => this.fit(part, target, clearance), 50);
        });
    }

    private fit(part: ShapeNode, target: ShapeNode, clearance: number) {
        const world = part.shape.value.transformedMul(part.worldTransform());
        const grown = growPart(shapeFactory, world, clearance);
        if (!grown.isOk) {
            PubSub.default.pub("showToast", "error.default:{0}", grown.error);
            return;
        }
        const name = `${I18n.translate("command.modify.fit")} ${part.name} ${String(clearance).replace(".", ",")} mm`;
        try {
            Transaction.execute(this.document, "excute modify.fit", () => {
                applyTools(target, [{ tool: grown.value.shape, name, operation: "cut" }]);
                this.document.visual.update();
            });
        } catch (e) {
            PubSub.default.pub("showToast", "error.default:{0}", String(e));
            return;
        }
        PubSub.default.pub("showToast", grown.value.exact ? "fit.done" : "fit.doneRough");
    }
}
