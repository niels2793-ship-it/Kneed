// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    command,
    Dimensions,
    formatMeasurement,
    type IStep,
    MultistepCommand,
    type PointSnapData,
    PointStep,
    Precision,
    VisualConfig,
    type XYZ,
} from "@chili3d/core";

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
        this.application.activeView?.htmlText(
            measuredText(firstPoint, secondPoint),
            firstPoint.add(secondPoint).multiply(0.5),
            {
                onDispose: () => {
                    this.document.visual.context.removeMesh(visualId);
                },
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
