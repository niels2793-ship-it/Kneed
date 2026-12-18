// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { I18n, Localize } from "@chili3d/core";
import { button, div, span } from "@chili3d/element";
import style from "./printPanel.module.css";
import { Slicer } from "./slicer";

/** How long to wait for the local network candidates before sending the offer anyway. */
const ICE_WAIT_MS = 2000;

/**
 * The offer as a Creality printer's own camera page sends it: the JSON `{type, sdp}`, base64.
 * (Why base64 nobody knows; go2rtc's Creality client does the same.)
 */
export function encodeCameraOffer(sdp: string): string {
    return btoa(JSON.stringify({ type: "offer", sdp }));
}

/** The printer's answer back out of its base64 JSON; undefined when it is not one. */
export function decodeCameraAnswer(text: string): string | undefined {
    try {
        const value = JSON.parse(atob(text.trim())) as { type?: string; sdp?: string };
        return typeof value.sdp === "string" && value.sdp.startsWith("v=") ? value.sdp : undefined;
    } catch {
        return undefined;
    }
}

function iceGathered(pc: RTCPeerConnection): Promise<void> {
    if (pc.iceGatheringState === "complete") return Promise.resolve();
    return new Promise((resolve) => {
        const done = () => {
            pc.removeEventListener("icegatheringstatechange", check);
            clearTimeout(timer);
            resolve();
        };
        const check = () => {
            if (pc.iceGatheringState === "complete") done();
        };
        const timer = setTimeout(done, ICE_WAIT_MS);
        pc.addEventListener("icegatheringstatechange", check);
    });
}

/**
 * The camera of a Creality K1/K2 on the network, live in the print panel: the same WebRTC stream
 * the printer's own page and Creality Print show. It only watches; it controls nothing.
 */
export class PrinterCamera extends HTMLElement {
    private pc?: RTCPeerConnection;
    private readonly toggle = button({ className: style.secondary });
    private readonly label = span({ textContent: new Localize("print.camera") });
    private readonly video = document.createElement("video");
    private readonly note = div({ className: style.hint });

    constructor(private readonly host: () => string) {
        super();
        this.toggle.append(this.label);
        this.toggle.onclick = () => void (this.pc ? this.stop() : this.start());
        this.video.autoplay = true;
        this.video.muted = true;
        this.video.playsInline = true;
        this.video.className = style.camera;
        this.video.hidden = true;
        this.append(div({ className: style.buttons }, this.toggle), this.note, this.video);
    }

    private async start() {
        const host = this.host();
        if (!host) {
            this.note.textContent = I18n.translate("print.cameraNoHost");
            return;
        }
        const pc = new RTCPeerConnection();
        this.pc = pc;
        this.label.textContent = I18n.translate("print.cameraOff");
        this.note.textContent = I18n.translate("print.cameraConnecting");
        pc.addTransceiver("video", { direction: "recvonly" });
        pc.ontrack = (event) => {
            this.video.srcObject = event.streams[0] ?? new MediaStream([event.track]);
            this.video.hidden = false;
            this.note.textContent = "";
        };
        try {
            await pc.setLocalDescription(await pc.createOffer());
            await iceGathered(pc);
            const reply = await Slicer.printerCameraOffer(host, encodeCameraOffer(pc.localDescription!.sdp));
            const sdp = decodeCameraAnswer(reply);
            if (sdp === undefined) throw new Error("no answer");
            if (this.pc !== pc) return;
            await pc.setRemoteDescription({ type: "answer", sdp });
        } catch {
            if (this.pc !== pc) return;
            this.stop();
            this.note.textContent = I18n.translate("print.cameraFailed");
        }
    }

    stop() {
        this.pc?.close();
        this.pc = undefined;
        this.video.srcObject = null;
        this.video.hidden = true;
        this.note.textContent = "";
        this.label.textContent = I18n.translate("print.camera");
    }

    disconnectedCallback() {
        this.stop();
    }
}

customElements.define("kneed-printer-camera", PrinterCamera);
