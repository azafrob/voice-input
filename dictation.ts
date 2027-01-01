// A dictation: from the tap that opens the microphone to the last word in the composer. One at a time in the page; it
// belongs to the composer it was started in (`key`).

import { ASSET_PATH, type Language } from "./contract.ts";
import { device } from "./device.ts";
import { type Microphone, openMicrophone } from "./microphone.ts";
import { type Field, Placement, type Word } from "./placement.ts";

/** `loading`: listening already, the models on their way; `finishing`: the microphone is off, the last words come. */
export type Phase = "off" | "loading" | "listening" | "finishing";

/** Why a dictation ended by itself. */
export type Trouble = { readonly kind: "denied" | "missing" | "unsupported" | "lost" | "failed"; readonly why: string };

export type State = {
	readonly key: string | undefined;
	readonly phase: Phase;
	readonly trouble: Trouble | undefined;
	/** The language heard, once it is known. */
	readonly heard: Spoken | undefined;
};

type Spoken = Exclude<Language, "auto">;

type Answer =
	| { readonly type: "ready" }
	| { readonly type: "text"; readonly run: number; readonly commit: readonly Word[]; readonly open: readonly Word[] }
	| { readonly type: "language"; readonly run: number; readonly lang: Spoken }
	| { readonly type: "done"; readonly run: number }
	| { readonly type: "error"; readonly run: number; readonly text: string };

/** The languages the model knows. */
const SPOKEN: readonly Spoken[] = ["en", "es", "it", "pt"];
/** While the person types, the words wait this long: writing them would move the caret. */
const TYPING_MS = 1000;
/** The language heard last in this browser: the first guess of the next dictation. */
const LAST = "deck.voice-input.last";

const OFF: State = { key: undefined, phase: "off", trouble: undefined, heard: undefined };

let state = OFF;
const listeners = new Set<() => void>();
let worker: Worker | undefined;
let ready = false;
let idle: ReturnType<typeof setTimeout> | undefined;
let runs = 0;
let current: Run | undefined;

type Run = {
	readonly id: number;
	readonly placement: Placement;
	microphone: Microphone | undefined;
	stopping: boolean;
	/** Words not written yet, while the person types. */
	commit: Word[];
	open: readonly Word[];
	waiting: ReturnType<typeof setTimeout> | undefined;
	typedAt: number;
};

export const dictation = {
	read: (): State => state,
	subscribe(listener: () => void): () => void {
		listeners.add(listener);
		return () => void listeners.delete(listener);
	},

	/** Loads the recognizer ahead of a dictation. */
	preload(): void {
		if (worker !== undefined) return;
		recognizer().postMessage({ type: "load" });
		if (current === undefined) rest();
	},

	/** Starts in composer `key`, whose text is `field`. Call in the tap. */
	async start(key: string, field: Field, language: Language): Promise<void> {
		drop();
		const run: Run = {
			id: ++runs,
			placement: new Placement(field),
			microphone: undefined,
			stopping: false,
			commit: [],
			open: [],
			waiting: undefined,
			typedAt: Number.NEGATIVE_INFINITY,
		};
		current = run;
		clearTimeout(idle);
		set({ key, phase: ready ? "listening" : "loading", trouble: undefined, heard: undefined });
		const lang = language === "auto" ? lastLanguage() : language;
		recognizer().postMessage({ type: "start", run: run.id, lang, auto: language === "auto" });
		try {
			const microphone = await openMicrophone(
				(pcm) => {
					if (current === run) worker?.postMessage({ type: "audio", run: run.id, pcm }, [pcm.buffer]);
				},
				() => {
					if (current !== run) return;
					set({ ...state, trouble: { kind: "lost", why: "" } });
					dictation.stop(key);
				},
			);
			if (current !== run) return microphone.close();
			run.microphone = microphone;
			// Stopped while the browser was asking.
			if (run.stopping) await finish(run);
		} catch (error) {
			if (current === run) fail(troubleOf(error));
		}
	},

	/** Stops listening; the last words are still written. */
	stop(key: string): void {
		const run = current;
		if (run === undefined || state.key !== key || run.stopping) return;
		run.stopping = true;
		set({ ...state, phase: "finishing" });
		if (run.microphone !== undefined) void finish(run);
	},

	/** Composer `key` became empty: unless the words left by themselves (one taken back), the message was sent. */
	emptied(key: string): void {
		if (current?.placement.empty === false) dictation.cancel(key);
	},

	/** Ends composer `key`'s dictation at once, its unwritten words dropped: the message was sent, or the composer went. */
	cancel(key: string): void {
		if (state.key !== key || current === undefined) return;
		drop();
		set(OFF);
	},
};

async function finish(run: Run): Promise<void> {
	await run.microphone?.stop();
	if (current === run) worker?.postMessage({ type: "stop", run: run.id });
}

/** Lets go of the current dictation. */
function drop(): void {
	const run = current;
	if (run === undefined) return;
	current = undefined;
	clearTimeout(run.waiting);
	run.microphone?.close();
	worker?.postMessage({ type: "cancel", run: run.id });
	rest();
}

function fail(trouble: Trouble): void {
	drop();
	set({ ...state, phase: "off", trouble });
}

/** Lets the recognizer, about 200 MB, go once it has been idle as long as this device keeps it. */
function rest(): void {
	clearTimeout(idle);
	const { keep } = device.read();
	if (keep !== "always") idle = setTimeout(endWorker, Number(keep) * 60_000);
}

// Another time to keep it counts from now, unless a dictation is on.
device.subscribe(() => {
	if (current === undefined) rest();
});

function endWorker(): void {
	worker?.terminate();
	worker = undefined;
	ready = false;
}

function recognizer(): Worker {
	if (worker !== undefined) return worker;
	const made = new Worker(`${ASSET_PATH}/worker.js`);
	made.onmessage = ({ data }: MessageEvent<Answer>) => hear(data);
	made.onerror = (event) => {
		event.preventDefault();
		if (worker !== made) return;
		endWorker();
		if (current !== undefined) fail({ kind: "failed", why: event.message ?? "" });
	};
	worker = made;
	return made;
}

function hear(answer: Answer): void {
	if (answer.type === "ready") {
		ready = true;
		if (state.phase === "loading") set({ ...state, phase: "listening" });
		return;
	}
	const run = current;
	if (run === undefined || run.id !== answer.run) return;
	if (answer.type === "text") {
		run.commit.push(...answer.commit);
		run.open = answer.open;
		write(run, false);
	} else if (answer.type === "language") {
		keepLanguage(answer.lang);
		set({ ...state, heard: answer.lang });
	} else if (answer.type === "error") fail({ kind: "failed", why: answer.text });
	else {
		write(run, true);
		current = undefined;
		set({ ...OFF, key: state.key, trouble: state.trouble });
		rest();
	}
}

/** Writes what came; not while the person types, unless it is the `last`. */
function write(run: Run, last: boolean): void {
	clearTimeout(run.waiting);
	run.waiting = undefined;
	const time = performance.now();
	if (run.placement.sync()) {
		// Sent, or cleared.
		if (run.placement.empty && state.key !== undefined) {
			dictation.cancel(state.key);
			return;
		}
		run.typedAt = time;
	}
	const wait = run.typedAt + TYPING_MS - time;
	if (wait > 0 && !last) {
		run.waiting = setTimeout(() => write(run, false), wait);
		return;
	}
	run.placement.put(run.commit, run.open);
	run.commit = [];
}

function set(next: State): void {
	state = next;
	for (const listener of listeners) listener();
}

function troubleOf(error: unknown): Trouble {
	const name = error instanceof Error ? error.name : "";
	const why = error instanceof Error ? error.message : String(error);
	if (name === "NotAllowedError" || name === "SecurityError") return { kind: "denied", why };
	if (name === "NotFoundError") return { kind: "missing", why };
	if (name === "NotSupportedError") return { kind: "unsupported", why };
	return { kind: "failed", why };
}

function lastLanguage(): Spoken {
	let last: string | null = null;
	try {
		last = localStorage.getItem(LAST);
	} catch {
		// No storage: the browser's language.
	}
	const tag = last ?? navigator.language;
	return SPOKEN.find((lang) => tag.startsWith(lang)) ?? "en";
}

function keepLanguage(lang: Spoken): void {
	try {
		localStorage.setItem(LAST, lang);
	} catch {
		// Only a first guess.
	}
}
