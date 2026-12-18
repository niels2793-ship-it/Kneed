// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { readFileSync } from "node:fs";
import path from "node:path";
import { initWasm, ShapeFactory } from "@chili3d/wasm";
import { beforeAll, describe, expect, test } from "@rstest/core";
import { UserData } from "../src";
import {
    formatTemperatureSteps,
    OVERHANG_ANGLES,
    overhangTest,
    parseTemperatureSteps,
    TEMPERATURE_STEPS_KEY,
    TOLERANCE_CLEARANCES,
    TOWER_BLOCK,
    temperatureTower,
    toleranceTest,
    towerStepsOf,
    towerTemperatures,
} from "../src/print/calibration";

let factory: ShapeFactory;
beforeAll(async () => {
    await initWasm({
        wasmBinary: readFileSync(path.resolve(import.meta.dirname, "../../wasm/lib/chili-wasm.wasm")),
    });
    factory = new ShapeFactory();
});

describe("calibration prints", () => {
    test("a temperature tower has a block per temperature and a step at each block", () => {
        const temps = towerTemperatures(230, 210);
        expect(temps).toEqual([230, 225, 220, 215, 210]);
        const tower = temperatureTower(factory, temps);
        expect(tower.isOk).toBe(true);
        const shape = tower.value.parts[0].shape;
        const box = shape.boundingBox()!;
        expect(box.max.z - box.min.z).toBeCloseTo(TOWER_BLOCK.height * temps.length, 3);
        expect(shape.checkShape()).toBe(true);
        expect(tower.value.temperatureSteps).toEqual(
            temps.map((temperature, i) => ({ height: i * TOWER_BLOCK.height, temperature })),
        );
    }, 60_000);

    test("the tolerance test has a hole per clearance and a loose pin", () => {
        const result = toleranceTest(factory);
        expect(result.isOk).toBe(true);
        const [plate, pin] = result.value.parts;
        const holes = TOLERANCE_CLEARANCES.reduce((v, c) => v + Math.PI * (5 + c) ** 2 * 5, 0);
        const box = plate.shape.boundingBox()!;
        const solid = (box.max.x - box.min.x) * (box.max.y - box.min.y) * 5;
        expect(plate.shape.volume()).toBeCloseTo(solid - holes, 0);
        expect(pin.shape.volume()).toBeCloseTo(Math.PI * 25 * 12, 0);
    }, 60_000);

    test("the overhang test stands a fin per angle on its strip", () => {
        const result = overhangTest(factory);
        expect(result.isOk).toBe(true);
        const shape = result.value.parts[0].shape;
        expect(shape.checkShape()).toBe(true);
        expect(shape.volume()).toBeGreaterThan((OVERHANG_ANGLES.length * 18 + 4) * 24 * 2);
    }, 60_000);

    test("the document keeps the steps as text", () => {
        const steps = [
            { height: 0, temperature: 230 },
            { height: 10, temperature: 225 },
        ];
        expect(parseTemperatureSteps(formatTemperatureSteps(steps))).toEqual(steps);
        expect(parseTemperatureSteps("0:999;x:1;5:200")).toEqual([{ height: 5, temperature: 200 }]);
        expect(parseTemperatureSteps(undefined)).toEqual([]);
    });

    test("the slicer takes the steps of the tower among the parts", () => {
        const plain = { userData: new UserData() };
        const tower = { userData: new UserData().with(TEMPERATURE_STEPS_KEY, "0:220;10:215") };
        expect(towerStepsOf([plain])).toEqual([]);
        expect(towerStepsOf([plain, tower])).toEqual([
            { height: 0, temperature: 220 },
            { height: 10, temperature: 215 },
        ]);
    });
});
