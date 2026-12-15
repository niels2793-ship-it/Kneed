// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { parseTransform, pathCommands, svgToSketch } from "../../src/sketch/svgImport";

const svg = (body: string, attrs = 'width="100mm" height="50mm" viewBox="0 0 100 50"') =>
    `<svg xmlns="http://www.w3.org/2000/svg" ${attrs}>${body}</svg>`;

describe("svgToSketch", () => {
    test("turns a rectangle into four lines, flipped and in millimetres", () => {
        const sketch = svgToSketch(svg('<rect x="10" y="10" width="20" height="10"/>'));
        expect(sketch?.entities.map((e) => e.type)).toEqual(["line", "line", "line", "line"]);
        // the lower-left corner lands on the origin; SVG's top edge (y = 10) is the sketch's top
        expect(sketch?.entities[0].params).toEqual([0, 10, 20, 10]);
        expect(sketch?.entities[2].params).toEqual([20, 0, 0, 0]);
    });

    test("closes a path back to its start", () => {
        const sketch = svgToSketch(svg('<path d="M0 0 L10 0 L10 10 Z"/>'));
        const lines = sketch?.entities.map((e) => e.params) ?? [];
        expect(lines).toHaveLength(3);
        expect(lines[2].slice(2)).toEqual(lines[0].slice(0, 2));
    });

    test("keeps curves as beziers and circles as circles", () => {
        const sketch = svgToSketch(
            svg('<path d="M0 0 C 0 10 10 10 10 0 Q 5 -5 0 0"/><circle cx="50" cy="25" r="5"/>'),
        );
        expect(sketch?.entities.map((e) => e.type)).toEqual(["bezier", "bezier", "circle"]);
        expect(sketch?.entities[2].params[2]).toBe(5);
    });

    test("follows an arc with short lines that end where the arc ends", () => {
        const sketch = svgToSketch(svg('<path d="M0 10 A 10 10 0 0 1 20 10"/>'));
        const entities = sketch?.entities ?? [];
        expect(entities.length).toBeGreaterThan(4);
        expect(entities.every((e) => e.type === "line")).toBe(true);
        expect(entities.at(-1)?.params.slice(2)).toEqual([20, 0]);
    });

    test("reads pixels as 96 per inch when no size is given", () => {
        const sketch = svgToSketch(svg('<rect width="96" height="96"/>', ""));
        expect(sketch?.entities[0].params[2]).toBeCloseTo(25.4);
    });

    test("applies group transforms", () => {
        const sketch = svgToSketch(svg('<g transform="scale(2)"><circle cx="5" cy="5" r="5"/></g>'));
        expect(sketch?.entities[0].params).toEqual([10, 10, 10]);
    });

    test("gives nothing for a drawing without outlines, or for text that is no SVG", () => {
        expect(svgToSketch(svg("<defs><rect width='5' height='5'/></defs>"))).toBeUndefined();
        expect(svgToSketch("<html></html>")).toBeUndefined();
    });
});

describe("pathCommands", () => {
    test("repeats a command for extra arguments, moveto turning into lineto", () => {
        expect(pathCommands("m1 2 3 4 5 6").map((c) => c.op)).toEqual(["m", "l", "l"]);
        expect(pathCommands("M0,0L1-1.5e1").at(-1)?.args).toEqual([1, -15]);
    });
});

describe("parseTransform", () => {
    test("combines in order", () => {
        expect(parseTransform("translate(10 5) scale(2)")).toEqual([2, 0, 0, 2, 10, 5]);
    });
});
