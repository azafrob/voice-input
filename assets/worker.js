// The recognizer, off the page's thread: TinyASR (WebAssembly) with its English, Spanish, Italian and Portuguese model, Silero VAD for the
// pauses, and tinylid for the language. One dictation ("run") at a time.
//
//   in   { type: "load" }                          load the models ahead of a dictation
//        { type: "start", run, lang, auto }   lang: "en" | "es" | "it" | "pt"; auto: lang is a first guess, the speech decides
//        { type: "audio", run, pcm }          16 kHz mono floats
//        { type: "stop", run }                transcribe what is left
//        { type: "cancel", run }              forget it
//   out  { type: "ready" }                    the models are loaded
//        { type: "text", run, commit, open }  words that are final, and the ones that may still change ({ text, join })
//        { type: "language", run, lang }      the language that was heard
//        { type: "done", run }
//        { type: "error", run, text }

/** Changes with the files in this folder: browsers keep them by it. */
const FILES_VERSION = "388ffb2";
const RATE = 16000;
/** Speech heard before the language is decided (samples): 60 of 60 test clips were right with 1.5 s. */
const DECIDE_AT = 2 * RATE;
/** The least speech worth asking about when a dictation ends before that. */
const DECIDE_MIN = 0.5 * RATE;
/** How much new audio comes between two looks at how much speech there is. */
const LOOK_EVERY = 0.5 * RATE;
/** Without that much speech in this much audio, the first guess stays. */
const GIVE_UP_AT = 60 * RATE;
/** The most audio given to the recognizer at once. */
const MAX_PIECE = RATE;

let x; // the WebAssembly's exports
let models = 0;
let lid = 0;
let errors = 0;
let loading = false;
let ready = false;
let ticking = false;
const jobs = [];
/** The dictation: its session, and while its language is open, the audio and the words so far. */
let now;

self.onmessage = ({ data }) => {
	if (data.type === "cancel") {
		for (let i = jobs.length - 1; i >= 0; i--) if (jobs[i].run === data.run) jobs.splice(i, 1);
		if (now?.run === data.run) end();
		return;
	}
	if (data.type !== "load") jobs.push(data);
	if (data.type === "load" || data.type === "start") begin();
	tick();
};

/** Loads the models, once. */
function begin() {
	if (loading || ready) return;
	loading = true;
	load().then(
		() => {
			ready = true;
			self.postMessage({ type: "ready" });
			tick();
		},
		(error) => {
			loading = false;
			// A dictation waiting for them is told; without one, its start tries again.
			const waiting = jobs.find((job) => job.type === "start");
			jobs.length = 0;
			if (waiting) self.postMessage({ type: "error", run: waiting.run, text: String(error?.message ?? error) });
		},
	);
}

/** Does the next job, a task of its own, so that audio that came meanwhile is taken in one piece. */
function tick() {
	if (!ready || ticking || jobs.length === 0) return;
	ticking = true;
	setTimeout(() => {
		ticking = false;
		const job = jobs.shift();
		if (job === undefined) return;
		try {
			work(job);
		} catch (error) {
			if (now?.run === job.run) end();
			self.postMessage({ type: "error", run: job.run, text: String(error?.message ?? error) });
		}
		tick();
	});
}

function work(job) {
	if (job.type === "start") {
		end();
		now = { run: job.run, lang: job.lang, session: session(job.lang), open: [] };
		if (job.auto) now.undecided = { heard: [], length: 0, looked: 0, words: [] };
		return;
	}
	if (now?.run !== job.run) return;
	if (job.type === "audio") {
		const pieces = [job.pcm];
		let length = job.pcm.length;
		while (jobs[0]?.type === "audio" && jobs[0].run === job.run && length < MAX_PIECE) {
			pieces.push(jobs[0].pcm);
			length += jobs.shift().pcm.length;
		}
		const pcm = joined(pieces, length);
		if (now.undecided !== undefined) {
			now.undecided.heard.push(pcm);
			now.undecided.length += length;
		}
		tell(push(pcm));
		decide(false);
	} else if (job.type === "stop") {
		decide(true);
		tell(parse(x.tinyasr_session_finish(now.session)));
		now.open = [];
		self.postMessage({ type: "done", run: job.run });
		end();
	}
}

/** Once enough was said, settles the language: with another one than guessed, the audio so far is heard again. */
function decide(last) {
	const open = now.undecided;
	if (open === undefined) return;
	if (!last && open.length - open.looked < LOOK_EVERY) return;
	open.looked = open.length;
	const audio = joined(open.heard, open.length);
	const lang = heardLanguage(audio, last ? DECIDE_MIN : DECIDE_AT);
	if (lang === undefined && !last && open.length < GIVE_UP_AT) return;
	const words = open.words;
	now.undecided = undefined;
	if (lang === undefined || lang === now.lang) {
		if (lang !== undefined) self.postMessage({ type: "language", run: now.run, lang });
		return send(words);
	}
	x.tinyasr_session_free(now.session);
	now.session = 0;
	now.session = session(lang);
	now.lang = lang;
	now.open = [];
	self.postMessage({ type: "language", run: now.run, lang });
	const events = [];
	for (let at = 0; at < audio.length; at += MAX_PIECE) events.push(...push(audio.subarray(at, at + MAX_PIECE)));
	tell(events, true);
}

/** Tells the page what the recognizer's `events` changed; no word is final while the language is open. */
function tell(events, always = false) {
	if (events.length === 0 && !always) return;
	const commit = [];
	for (const event of events) {
		if (event.type === "commit") {
			commit.push(...event.words.map(word));
			now.open = [];
		} else if (event.type === "partial") now.open = [...event.open, ...event.tail].map(word);
	}
	if (now.undecided === undefined) return send(commit);
	now.undecided.words.push(...commit);
	self.postMessage({ type: "text", run: now.run, commit: [], open: [...now.undecided.words, ...now.open] });
}

function send(commit) {
	self.postMessage({ type: "text", run: now.run, commit, open: now.open });
}

const word = ({ text, join }) => ({ text, join: join === true });

function end() {
	if (now?.session) x.tinyasr_session_free(now.session);
	now = undefined;
}

// The library (C API: tinyasr.h and tinylid.h of github.com/dkaraush/tinyasr).

async function file(name) {
	const answer = await fetch(new URL(`${name}?v=${FILES_VERSION}`, self.location.href));
	if (!answer.ok) throw new Error(`${name}: ${answer.status}`);
	return new Uint8Array(await answer.arrayBuffer());
}

async function unpacked(name) {
	const packed = new Blob([await file(`${name}.gz`)]);
	return new Uint8Array(
		await new Response(packed.stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer(),
	);
}

async function load() {
	const [wasm, model, vad, languages] = await Promise.all([
		// The faster build where the browser has relaxed SIMD; the results are the same.
		file("tinyasr-relaxed.wasm").then((bytes) => (WebAssembly.validate(bytes) ? bytes : file("tinyasr.wasm"))),
		unpacked("en-es-it-pt.tzf"),
		unpacked("silero_vad.onnx"),
		unpacked("tinylid.bin"),
	]);
	const { instance } = await WebAssembly.instantiate(wasm, { env: { now: () => performance.now() / 1000 } });
	x = instance.exports;
	errors = x.tinyasr_alloc(512);
	withBytes(vad, (v) => {
		models = withBytes(model, (m) => x.tinyasr_load(m, model.length, v, vad.length, errors, 512));
		if (models === 0) throw new Error(text(errors));
		lid = withBytes(languages, (l) => x.tinylid_load(l, languages.length));
		if (lid === 0 || x.tinylid_set_vad(lid, v, vad.length) !== 0) throw new Error("tinylid could not be loaded");
	});
}

function session(lang) {
	// Greedy, and on its low CPU setting: the words come sooner, the text is the same in our tests.
	const made = withBytes(new TextEncoder().encode(`${lang}\0`), (l) =>
		x.tinyasr_session_new(models, l, x.tinyasr_clock(), 1, 1, errors, 512),
	);
	if (made === 0) throw new Error(text(errors));
	return made;
}

const push = (pcm) => withFloats(pcm, (p) => parse(x.tinyasr_session_push(now.session, p, pcm.length)));

/** Which of the four languages `audio` is in, once it has `least` samples of speech. */
function heardLanguage(audio, least) {
	return withFloats(audio, (a) => {
		const speech = x.tinyasr_alloc(audio.length * 4);
		try {
			const length = Number(x.tinylid_speech(lid, a, audio.length, speech));
			if (length < least) return undefined;
			return withBytes(new TextEncoder().encode("en,es,it,pt\0"), (candidates) =>
				withBytes(new Uint8Array(32), (out) =>
					x.tinylid_detect(lid, speech, length, candidates, out, 32, 0) === 1 ? text(out) : undefined,
				),
			);
		} finally {
			x.tinyasr_dealloc(speech, audio.length * 4);
		}
	});
}

function withBytes(bytes, use) {
	const at = x.tinyasr_alloc(bytes.length);
	new Uint8Array(x.memory.buffer).set(bytes, at);
	try {
		return use(at);
	} finally {
		x.tinyasr_dealloc(at, bytes.length);
	}
}

const withFloats = (floats, use) => withBytes(new Uint8Array(floats.buffer, floats.byteOffset, floats.byteLength), use);

/** The NUL-terminated text at `at`. */
function text(at) {
	const memory = new Uint8Array(x.memory.buffer);
	return new TextDecoder().decode(memory.slice(at, memory.indexOf(0, at)));
}

const parse = (at) => (at === 0 ? [] : JSON.parse(text(at)));

function joined(pieces, length) {
	if (pieces.length === 1) return pieces[0];
	const all = new Float32Array(length);
	let at = 0;
	for (const piece of pieces) {
		all.set(piece, at);
		at += piece.length;
	}
	return all;
}
