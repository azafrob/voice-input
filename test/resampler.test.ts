// The microphone's samples at 16 kHz: the right number of them, and a tone that stays itself across pieces.

import assert from "node:assert/strict";
import { it } from "node:test";
import { resampler } from "../microphone.ts";

for (const rate of [16_000, 44_100, 48_000, 96_000])
	it(`brings ${rate} Hz to 16 kHz without a break between pieces`, () => {
		const tone = (seconds: number) => Math.sin(2 * Math.PI * 300 * seconds);
		const resample = resampler(rate);
		const output: number[] = [];
		const pieces = Math.ceil(rate / 2048);
		for (let piece = 0; piece < pieces; piece++)
			output.push(
				...resample(Float32Array.from({ length: 2048 }, (_, index) => tone((piece * 2048 + index) / rate))),
			);
		assert.ok(Math.abs(output.length - (pieces * 2048 * 16_000) / rate) <= 3, `${output.length} samples`);
		// The first samples have nothing before them.
		for (let index = 2; index < output.length; index++)
			assert.ok(Math.abs((output[index] as number) - tone(index / 16_000)) < 0.02, `sample ${index}`);
	});
