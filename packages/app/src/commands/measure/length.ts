// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    command,
    DIMENSION_TEXT_HEIGHT,
    DimensionAnnotation,
    Dimensions,
    formatMeasurement,
    I18n,
    type IDocument,
    type IStep,
    MultistepCommand,
    type PointSnapData,
    PointStep,
    Precision,
    Transaction,
    VisualConfig,
    type XYZ,
} from "@chili3d/core";
import { ensureAnnotationFolder } from "../annotate/annotationCommandBase";

@command({
    key: "measure.length",
    icon: "icon-measureLength",
})
export class LengthMeasure extends MultistepCommand {
    protected override getSteps(): IStep[] {
        const firstStep = new PointStep("prompt.pickFistPoint");
        const secondStep = new PointStep("prompt.pickNextPoint", this.getSecondPointData);
        return [firstStep, secondStep];
    }

    private readonly getSecondPointData = (): PointSnapData => {
        return {
            refPoint: () => this.stepDatas[0].point!,
            dimension: Dimensions.D1D2D3,
            validator: (point: XYZ) => {
                return this.stepDatas[0].point!.distanceTo(point) > Precision.Distance;
            },
            preview: this.linePreview,
        };
    };

    private readonly linePreview = (point: XYZ | undefined) => {
        if (!point) {
            return [this.meshPoint(this.stepDatas[0].point!)];
        }
        return [this.meshPoint(this.stepDatas[0].point!), this.meshLine(this.stepDatas[0].point!, point)];
    };

    protected override executeMainTask(): void {
        const firstPoint = this.stepDatas[0].point!;
        const secondPoint = this.stepDatas[1].point!;
        const visualId = this.document.visual.context.displayMesh([
            this.meshPoint(firstPoint),
            this.meshLine(firstPoint, secondPoint, VisualConfig.highlightEdgeColor, 3),
            this.meshPoint(secondPoint),
        ]);
        const label = this.application.activeView?.htmlText(
            measuredText(firstPoint, secondPoint),
            firstPoint.add(secondPoint).multiply(0.5),
            {
                onDispose: () => {
                    this.document.visual.context.removeMesh(visualId);
                },
                onCreated: (element) =>
                    element.prepend(
                        pinButton(() => {
                            pinMeasurement(this.document, firstPoint, secondPoint);
                            label?.dispose();
                        }),
                    ),
            },
        );
    }
}

/**
 * The distance and, when the two points are not on one axis, how far apart they are along
 * each axis that differs: "50 mm · X 30 · Y 40", which is what a print is checked by.
 */
export function measuredText(first: XYZ, second: XYZ): string {
    const total = formatMeasurement("length", first.distanceTo(second));
    const deltas = (["x", "y", "z"] as const)
        .map((axis) => ({ axis, delta: Math.abs(second[axis] - first[axis]) }))
        .filter(({ delta }) => delta > Precision.Distance);
    if (deltas.length < 2) return `${total} mm`;
    const parts = deltas.map(
        ({ axis, delta }) => `${axis.toUpperCase()} ${formatMeasurement("length", delta)}`,
    );
    return `${total} mm · ${parts.join(" · ")}`;
}

/**
 * The pin on a measurement: the measurement goes into the document as a dimension, so it stays
 * with the design (saved, and shown again next time) instead of vanishing with the session.
 */
function pinButton(onPin: () => void): HTMLElement {
    // a button, not a span: the label's own spans let the pointer through to the viewport
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "📌";
    button.title = I18n.translate("measure.pin");
    Object.assign(button.style, {
        cursor: "pointer",
        border: "none",
        background: "none",
        padding: "0 0 0 5px",
        font: "inherit",
    });
    button.addEventListener("pointerdown", (e) => e.stopPropagation());
    button.addEventListener("click", (e) => {
        e.stopPropagation();
        onPin();
    });
    return button;
}

/** The app's own blue, readable on the light bed and on a part alike. */
const PINNED_COLOR = 0x1d5fd6;

/**
 * Text that stays readable beside the line it labels: a twelfth of the length, never under the
 * drafting standard's 3.5 mm.
 */
export function pinnedTextHeight(length: number): number {
    return Math.max(DIMENSION_TEXT_HEIGHT, Math.round((length / 12) * 2) / 2);
}

/** A measurement kept as a linear dimension in the document's Annotations folder. */
export function pinMeasurement(document: IDocument, first: XYZ, second: XYZ): DimensionAnnotation {
    const annotation = new DimensionAnnotation({
        document,
        name: "DimensionAnnotation",
        annotationType: "dimension",
        dimensionType: "linear",
        startPoint: first,
        endPoint: second,
        textPoint: first.add(second).multiply(0.5),
        textHeight: pinnedTextHeight(first.distanceTo(second)),
    });
    // the annotation default is a CAD yellow, which all but vanishes on the light print bed
    annotation.color = PINNED_COLOR;
    annotation.name = `${I18n.translate("measure.pinnedName")} ${formatMeasurement("length", first.distanceTo(second))} mm`;
    Transaction.execute(document, "excute measure.length", () => {
        ensureAnnotationFolder(document).add(annotation);
        document.visual.update();
    });
    return annotation;
}
