// The microphone as the recognizer takes it: 16 kHz mono floats, resampled from the device's own rate.

/** The recognizer's rate. */
const RATE = 16_000;
/** Samples per piece at the device's rate: 43 ms at 48 kHz. */
const PIECE = 2048;
/** Listened on after a stop, in milliseconds: the tap comes with the last word. */
const AFTER_MS = 250;

export type Microphone = {
	/** Ends it a moment later; resolves once its last piece was given. */
	stop(): Promise<void>;
	/** Ends it now. */
	close(): void;
};

/** Opens it, each piece to `onPcm`; `onEnd` when the device goes away. Call in a tap; refused as `getUserMedia` is. */
export async function openMicrophone(
	onPcm: (pcm: Float32Array<ArrayBuffer>) => void,
	onEnd: () => void,
): Promise<Microphone> {
	// Made in the tap, so that the browser lets it run.
	const context = new AudioContext();
	let stream: MediaStream;
	try {
		if (navigator.mediaDevices === undefined) throw new DOMException("No microphone access", "NotSupportedError");
		stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false } });
		await context.resume();
	} catch (error) {
		void context.close();
		throw error;
	}
	// A script processor and no audio worklet: the page's policy runs scripts of its own build only.
	const tap = context.createScriptProcessor(PIECE, 1, 1);
	const resample = resampler(context.sampleRate);
	tap.onaudioprocess = ({ inputBuffer }) => onPcm(resample(inputBuffer.getChannelData(0)));
	context.createMediaStreamSource(stream).connect(tap);
	// Without a way out it isn't called; it lets no sound through.
	tap.connect(context.destination);
	const tracks = stream.getTracks();
	for (const track of tracks) track.addEventListener("ended", onEnd);
	const close = () => {
		tap.onaudioprocess = null;
		for (const track of tracks) track.stop();
		void context.close().catch(() => {});
	};
	return {
		close,
		stop: async () => {
			await new Promise((resolve) => setTimeout(resolve, AFTER_MS));
			close();
		},
	};
}

/** Brings pieces at `rate` to 16 kHz, one after the other: each sample between its neighbours, smoothed when slower. */
export function resampler(rate: number): (input: Float32Array) => Float32Array<ArrayBuffer> {
	const step = rate / RATE;
	const smooth = step >= 2;
	// The last two samples before the piece, and where the next output sample lies, from the piece's start.
	let before = 0;
	let earlier = 0;
	let next = 0;
	return (input) => {
		const at = (index: number) => (index >= 0 ? (input[index] ?? 0) : index === -1 ? before : earlier);
		// A smoothed sample needs the one after it: the piece's last waits for the next piece.
		const value = (index: number) => (smooth ? (at(index - 1) + at(index) + at(index + 1)) / 3 : at(index));
		const last = input.length - 1 - (smooth ? 1 : 0);
		const output: number[] = [];
		let position = next;
		for (; position < last; position += step) {
			const index = Math.floor(position);
			const part = position - index;
			output.push(value(index) * (1 - part) + value(index + 1) * part);
		}
		next = position - input.length;
		earlier = at(input.length - 2);
		before = at(input.length - 1);
		return Float32Array.from(output);
	};
}
