// A dictation end to end: a real Pi with the plugin, its page in Chromium, and a Spanish recording as the microphone
// (test/audio/es.wav). `npm run test:browser` runs it; a plain `npm test` skips it.
// roam-test: heavy (a test server and the speech model)

import assert from "node:assert/strict";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	BROWSER_SKIP,
	DESKTOP,
	ids,
	openPage,
	owner,
	TEST_MODEL_PROVIDER,
	targetPath,
	testModelProvider,
} from "@earendil-works/pi-roam/v1/testing";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const PROMPT = "[data-composer-field] [contenteditable]";
const BUTTON = "[data-voice-input]";
/** A folder for screenshots, to look at. */
const SHOTS = process.env.VOICE_INPUT_SHOTS;

/** A Pi with two sessions, the first open in its page, and what the cases ask of it. */
async function opened() {
	const page = await openPage({ plugins: [ROOT, TEST_MODEL_PROVIDER], as: owner, viewport: DESKTOP }, context);
	const { browser, server } = page;
	const pi = await server.host.root(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx), context);
	const provider = await testModelProvider(server, { workspace: pi, by: page.as }, context);
	const session = (name: string) =>
		server.host.root(async (ctx) => {
			const made = await makeWorkspace(
				await ctx.get(Things, {}),
				SessionWorkspace,
				{
					workspace: pi,
					name,
					input: { shared: false, model: { provider, model: ids.model("faux-1"), thinking: "off" } },
					by: { kind: "person", person: page.as.person },
				},
				ctx,
			);
			return made.workspace;
		}, context);
	const pathOf = (workspace: Awaited<ReturnType<typeof session>>) =>
		targetPath([pi, workspace], { kind: "workspace", workspace }, { kind: "app", app: CodingApp });
	await session("Elsewhere");
	const path = pathOf(await session("Dictation"));
	await page.open(path);
	const phase = (name: string) =>
		browser.wait(`document.querySelector('${BUTTON}')?.dataset.voiceInput === "${name}"`);
	const shot = async (name: string) => {
		if (SHOTS !== undefined) await browser.screenshot(`${SHOTS}/${name}.png`);
	};
	const says = (words: string) =>
		browser.wait(`document.querySelector('${PROMPT}')?.textContent.includes("${words}")`);
	await phase("off");
	// The page's microphone tracks, to see them end.
	const watchTracks = () =>
		browser.evaluate(`void (() => {
			globalThis.tracks = [];
			const open = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
			navigator.mediaDevices.getUserMedia = async (wanted) => {
				const stream = await open(wanted);
				tracks.push(...stream.getTracks());
				return stream;
			};
		})()`);
	const released = () => browser.wait("tracks.length === 1 && tracks[0].readyState === 'ended'");
	return { page, browser, path, phase, shot, says, watchTracks, released };
}

it("writes what is said after what was there, in the language heard", { skip: BROWSER_SKIP }, async (t) => {
	const { page, browser, phase, shot, says } = await opened();
	t.after(() => page.close(context));
	// The browser is English: the first guess is wrong, and the speech has to set it right.
	assert.match(await browser.evaluate<string>("navigator.language"), /^en/);
	await browser.type(PROMPT, "Nota:");
	await browser.click(BUTTON);
	await phase("listening");
	await says("hombre");
	await shot("listening");
	await says("torno al sol");
	await browser.click(BUTTON);
	await phase("off");
	assert.match(
		await browser.text(PROMPT),
		/^Nota: Mil\S+ atrás,? un hombre llamado Aristarco comentó que el sistema solar giraba en torno al sol\.$/i,
	);
	assert.equal(await browser.evaluate("localStorage.getItem('deck.voice-input.last')"), "es");
	await shot("stopped");
	// The caret is in the text again: Enter would send it.
	assert.ok(await browser.evaluate<boolean>(`document.querySelector('${PROMPT}').contains(document.activeElement)`));
	assert.deepEqual(browser.errors, []);
});

it("ends with the message: sent while listening, nothing more is written", { skip: BROWSER_SKIP }, async (t) => {
	const { page, browser, phase, says, watchTracks, released } = await opened();
	t.after(() => page.close(context));
	await watchTracks();
	await browser.click(BUTTON);
	await says("hombre");
	await browser.click(PROMPT);
	await browser.enter();
	await phase("off");
	await released();
	// The rest of the sentence would have come by now.
	await new Promise((resolve) => setTimeout(resolve, 4000));
	assert.equal(await browser.evaluate(`document.querySelector('${PROMPT}').textContent.trim()`), "");
	await browser.wait(`document.body.textContent.includes("hombre")`);
	await browser.click(BUTTON);
	await says("hombre");
	await browser.click(BUTTON);
	await phase("off");
	assert.deepEqual(browser.errors, []);
});

it("lets the microphone go when the conversation is left", { skip: BROWSER_SKIP }, async (t) => {
	const { page, browser, phase, watchTracks, released } = await opened();
	t.after(() => page.close(context));
	await watchTracks();
	await browser.click(BUTTON);
	await phase("listening");
	await browser.evaluate(
		`[...document.querySelectorAll("a, button")].find((e) => e.textContent.includes("Elsewhere")).click()`,
	);
	await released();
	await phase("off");
	assert.equal(await browser.evaluate(`document.querySelector('${PROMPT}').textContent.trim()`), "");
	assert.deepEqual(browser.errors, []);
});

it("says why when the browser refuses the microphone", { skip: BROWSER_SKIP }, async (t) => {
	const { page, browser, phase, shot } = await opened();
	t.after(() => page.close(context));
	await browser.evaluate(
		"void (navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('no', 'NotAllowedError')))",
	);
	await browser.click(BUTTON);
	await browser.wait("document.querySelector('[data-voice-input-trouble=denied]') !== null");
	await phase("off");
	await shot("denied");
	assert.deepEqual(browser.errors, []);
});

it("keeps the language chosen in the person's settings", { skip: BROWSER_SKIP }, async (t) => {
	const { page, browser, path, shot } = await opened();
	t.after(() => page.close(context));
	const settings = `${path}${path.includes("?") ? "&" : "?"}modal=pi.chrome.me/voice-input`;
	await page.open(settings);
	await browser.wait("document.querySelector('[data-voice-input-language=auto]') !== null");
	await shot("settings");
	await browser.click("[data-voice-input-language] button, button[data-voice-input-language]");
	await browser.wait(
		`[...document.querySelectorAll("[role=option], [role=menuitemradio]")].some((e) => e.textContent.includes("Spanish"))`,
	);
	await shot("settings-open");
	await browser.evaluate(
		`[...document.querySelectorAll("[role=option], [role=menuitemradio]")].find((e) => e.textContent.includes("Spanish")).click()`,
	);
	await browser.wait("document.querySelector('[data-voice-input-language=es]') !== null");
	await page.open(settings);
	await browser.wait("document.querySelector('[data-voice-input-language=es]') !== null");
	assert.deepEqual(browser.errors, []);
});

it("loads the model ahead, as this device is set to", { skip: BROWSER_SKIP }, async (t) => {
	const { page, browser, path, phase } = await opened();
	t.after(() => page.close(context));
	const settings = `${path}${path.includes("?") ? "&" : "?"}modal=pi.chrome.me/voice-input`;
	await page.open(settings);
	await browser.wait("document.querySelector('[data-voice-input-preload=tap]') !== null");
	await browser.wait("document.querySelector('[data-voice-input-keep=\"5\"]') !== null");
	await browser.evaluate(
		`localStorage.setItem('deck.voice-input.device', JSON.stringify({ preload: "open", keep: "always" }))`,
	);
	await page.open(path);
	await phase("off");
	// The model is asked for without a tap.
	await browser.wait(`performance.getEntriesByType("resource").some((e) => e.name.includes("worker.js"))`);
	await browser.click(BUTTON);
	await phase("listening");
	await browser.click(BUTTON);
	await phase("off");
	assert.deepEqual(browser.errors, []);
});
