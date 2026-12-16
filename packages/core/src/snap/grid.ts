// Part of the Kneed project, under the AGPL-3.0 License.
//
// Snap to a grid on a sketch or the work plane, as Shapr3D and Fusion do: a click on empty sketch plane lands on
// round numbers, with a step that follows the zoom so it never feels sticky or coarse.

/** The grid's finest step on screen, in pixels: fine enough to land anywhere, coarse enough to feel. */
export const GRID_PIXELS = 5;

/** The steps the grid takes, in millimetres: round numbers only. */
export const GRID_STEPS = [0.1, 0.5, 1, 5, 10, 50, 100] as const;

/** The smallest grid step no smaller than `tolerance` (the world size of a few pixels). */
export function gridStep(tolerance: number): number | undefined {
    if (!(tolerance > 0)) return undefined;
    return GRID_STEPS.find((step) => step >= tolerance) ?? GRID_STEPS[GRID_STEPS.length - 1];
}

/** (u, v) moved to the nearest grid point; -0 comes back as 0 so a typed tip never reads "-0". */
export function roundToGrid(uv: [number, number], step: number): [number, number] {
    const round = (value: number) => {
        // stepping in tenths: work in whole tenths so 0.1 · 3 is not 0.30000000000000004
        const rounded = Math.round(value / step) * Math.round(step * 10);
        return rounded / 10 + 0;
    };
    return [round(uv[0]), round(uv[1])];
}
