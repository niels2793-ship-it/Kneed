// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    currentWorkspace,
    GeometryNode,
    type I18nKeys,
    type IDocument,
    type IHistoryRecord,
    Localize,
    onWorkspaceChanged,
} from "@chili3d/core";
import { button, div, span } from "@chili3d/element";
import style from "./viewport.module.css";

/** Set once the tour is finished or skipped: it is shown on a first start only. */
export const TOUR_DONE_KEY = "kneed.tourDone";

/** What a step watches: the document, and the undo entry that stood when the step began. */
interface TourContext {
    document: IDocument;
    mark: IHistoryRecord | undefined;
}

export interface TourStep {
    text: I18nKeys;
    /** True once the user has done what the step asks; the tour then moves on by itself. */
    done?: (context: TourContext) => boolean;
}

const idle = ({ document }: TourContext) => document.application?.executingCommand === undefined;
/** Something new on the undo list since the step began, and no tool still open. */
const changed = (context: TourContext) =>
    idle(context) && context.document.history.undoTop() !== context.mark;
const lastDid = (context: TourContext, pattern: RegExp) =>
    changed(context) && pattern.test(context.document.history.undoTop()?.name ?? "");

/** Make a part, push it, sketch on it and extrude, then off to print: Kneed in four moves. */
export const TOUR_STEPS: readonly TourStep[] = [
    {
        text: "tour.step1",
        done: (c) =>
            idle(c) && c.document.modelManager.findNodes((node) => node instanceof GeometryNode).length > 0,
    },
    { text: "tour.step2", done: changed },
    { text: "tour.step3", done: (c) => lastDid(c, /extrude|pressPull/i) },
    { text: "tour.step4", done: () => currentWorkspace() === "print" },
    { text: "tour.done" },
];

/**
 * A short first-start tour, a card in the corner of the viewport: one thing to do at a time,
 * moving on by itself when it is done (or with Volgende), and gone for good once finished or
 * skipped.
 */
export class Tour {
    readonly element: HTMLElement;
    private index = 0;
    private mark: IHistoryRecord | undefined;
    private readonly text = span({ className: style.tourText });
    private readonly counter = span({ className: style.tourCounter });
    private readonly next = button({ className: style.tourNext });
    private readonly skip = button({ className: style.tourSkip, textContent: new Localize("tour.skip") });
    private stopWorkspace?: () => void;

    constructor(
        private readonly document: IDocument,
        private readonly steps: readonly TourStep[] = TOUR_STEPS,
        private readonly storage: Pick<Storage, "getItem" | "setItem"> = localStorage,
    ) {
        this.next.onclick = () => this.advance();
        this.skip.onclick = () => this.finish();
        this.element = div(
            { className: style.tour },
            div(
                { className: style.tourHead },
                span({ textContent: new Localize("tour.title") }),
                this.counter,
            ),
            this.text,
            div({ className: style.tourButtons }, this.skip, this.next),
        );
        this.element.hidden = true;
    }

    /** Starts the tour unless it was done before. */
    attach() {
        if (this.storage.getItem(TOUR_DONE_KEY) === "1") return;
        this.document.modelManager.addNodeObserver(this.check);
        this.document.application?.onPropertyChanged?.(this.check);
        this.stopWorkspace = onWorkspaceChanged(this.check);
        this.show(0);
    }

    detach() {
        this.document.modelManager.removeNodeObserver(this.check);
        this.document.application?.removePropertyChanged?.(this.check);
        this.stopWorkspace?.();
        this.stopWorkspace = undefined;
    }

    get step(): number {
        return this.index;
    }

    private show(index: number) {
        this.index = index;
        this.mark = this.document.history.undoTop();
        const step = this.steps[index];
        this.text.replaceChildren(span({ textContent: new Localize(step.text) }));
        this.counter.textContent = `${Math.min(index + 1, this.steps.length - 1)}/${this.steps.length - 1}`;
        const last = index === this.steps.length - 1;
        this.next.replaceChildren(span({ textContent: new Localize(last ? "tour.close" : "tour.next") }));
        this.skip.hidden = last;
        this.counter.hidden = last;
        this.element.hidden = false;
    }

    /**
     * Re-checks the current step: on a change to the parts, when a tool starts or ends (the end
     * of a push or an extrude is the moment its undo entry stands), and on a workspace switch.
     */
    readonly check = () => {
        const step = this.steps[this.index];
        if (this.element.hidden || step?.done === undefined) return;
        // a step whose condition already held when it began would otherwise skip itself
        if (step.done({ document: this.document, mark: this.mark })) this.advance();
    };

    advance() {
        if (this.index >= this.steps.length - 1) this.finish();
        else this.show(this.index + 1);
    }

    finish() {
        this.storage.setItem(TOUR_DONE_KEY, "1");
        this.element.hidden = true;
        this.detach();
    }
}
