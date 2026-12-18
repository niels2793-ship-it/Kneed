// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { decodeCameraAnswer, encodeCameraOffer } from "../src/print/printerCamera";

describe("printer camera signalling", () => {
    test("sends the offer as base64 JSON, the way the printer's own page does", () => {
        const sent = encodeCameraOffer("v=0\r\no=- 1 2 IN IP4 0.0.0.0\r\n");
        expect(JSON.parse(atob(sent))).toEqual({ type: "offer", sdp: "v=0\r\no=- 1 2 IN IP4 0.0.0.0\r\n" });
    });

    test("reads the answer out of the printer's base64 JSON", () => {
        const reply = btoa(JSON.stringify({ type: "answer", sdp: "v=0\r\ns=-\r\n" }));
        expect(decodeCameraAnswer(`${reply}\n`)).toBe("v=0\r\ns=-\r\n");
    });

    test("anything else is no answer", () => {
        expect(decodeCameraAnswer("<html>404</html>")).toBeUndefined();
        expect(decodeCameraAnswer(btoa(JSON.stringify({ sdp: "nonsense" })))).toBeUndefined();
    });
});
