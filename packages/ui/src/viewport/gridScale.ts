// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { type IView, ViewUtils } from "@chili3d/core";
import { div, span } from "@chili3d/element";
import style from "./viewport.module.css";

/** A cell reads as a cell from about this many pixels; finer lines are still fading in below that. */
const CLEAR_CELL_PX = 18;

/** The size of the smallest grid cell that reads clearly at this zoom: 0.5, 1, 5, 10, 50 … mm. */
export function gridCell(mmPerPixel: number): number | undefined {
    if (!(mmPerPixel > 0) || !Number.isFinite(mmPerPixel)) return undefined;
    const least = mmPerPixel * CLEAR_CELL_PX;
    const decade = 10 ** Math.floor(Math.log10(least) + 1e-9);
    if (least <= decade * (1 + 1e-9)) return decade;
    return least <= decade * 5 * (1 + 1e-9) ? decade * 5 : decade * 10;
}

/** "10 mm", "0.1 mm", "1 m": the cell's size the way a ruler names it. */
export function formatCell(cell: number): string {
    if (cell >= 1000) return `${Number((cell / 1000).toPrecision(3))} m`;
    return `${Number(cell.toPrecision(3))} mm`;
}

/**
 * Says how large one square of the grid is right now. The grid changes its squares as you zoom,
 * so without this a square is only a square; with it, it is a ruler.
 */
export class GridScale {
    private readonly text = span({ textContent: "" });
    readonly element = div(
        { className: style.gridScale },
        div({ className: style.gridScaleMark }),
        this.text,
    );
    private timer?: ReturnType<typeof setInterval>;

    constructor(private readonly view: IView) {}

    readonly refresh = () => {
        const cell = this.cell();
        const label = cell === undefined ? "" : formatCell(cell);
        if (this.text.textContent !== label) this.text.textContent = label;
        this.element.style.display = label === "" ? "none" : "";
    };

    /** Nothing while the view has no size yet: its rays are not numbers then. */
    private cell(): number | undefined {
        if (!(this.view.width > 0) || !(this.view.height > 0)) return undefined;
        const size = ViewUtils.viewPixelSize(this.view, this.view.cameraController.cameraTarget);
        return size === undefined ? undefined : gridCell(size);
    }

    attach() {
        this.refresh();
        this.timer = setInterval(this.refresh, 250);
    }

    detach() {
        if (this.timer !== undefined) clearInterval(this.timer);
        this.timer = undefined;
    }
}
