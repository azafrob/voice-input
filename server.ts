// The person's language preference, and the recognizer for the page: its worker script, the WebAssembly and the models, as they ship in `assets/`.
// The files are public: they are published ones, and a worker's own requests carry no sign-in.

import { open, stat } from "node:fs/promises";
import { pluginFile } from "@earendil-works/chord/plugins";
import { contribute, defineFacet } from "@earendil-works/pi-roam/v1";
import { Http, type HttpResponse } from "@earendil-works/pi-roam/v1/server";
import { Preferences } from "@earendil-works/pi-roam/v1/server/preferences";
import { ASSET_PATH, LanguagePreference } from "./contract.ts";
import { voiceInputPlugin } from "./plugin.ts";

/** The files served, each with its type: nothing else in the folder can be asked for. */
const FILES: Readonly<Record<string, string>> = {
	"worker.js": "text/javascript; charset=utf-8",
	"tinyasr.wasm": "application/wasm",
	"tinyasr-relaxed.wasm": "application/wasm",
	"en-es-it-pt.tzf.gz": "application/octet-stream",
	"silero_vad.onnx.gz": "application/octet-stream",
	"tinylid.bin.gz": "application/octet-stream",
};

/** The worker runs under its own policy: it compiles WebAssembly and fetches from this Pi, nothing else. */
const WORKER_CSP = "default-src 'none'; script-src 'wasm-unsafe-eval'; connect-src 'self'";

export default defineFacet((host) => {
	contribute(host, voiceInputPlugin.id("server"), (self) => {
		self.contribute(Preferences, [LanguagePreference]);
		self.contribute(Http, {
			routes: {
				[`GET ${ASSET_PATH}/:name`]: { handler: (request) => asset(request.params.name ?? ""), public: true },
			},
		});
	});
});

async function asset(name: string): Promise<HttpResponse> {
	const mime = Object.hasOwn(FILES, name) ? FILES[name] : undefined;
	if (mime === undefined) return { kind: "error", status: 404 };
	const path = pluginFile(`assets/${name}`);
	return {
		kind: "bytes",
		mime,
		size: (await stat(path)).size,
		// Not `inline`: that adds `sandbox`, and a sandboxed worker may not fetch from this Pi.
		// The models are asked for with the version of their files (`?v=`), so a browser keeps them.
		headers:
			name === "worker.js"
				? { "Content-Security-Policy": WORKER_CSP, "Cache-Control": "no-cache" }
				: { "Cache-Control": "public, max-age=31536000, immutable" },
		read: async (offset, length) => {
			const file = await open(path);
			try {
				const bytes = new Uint8Array(length);
				const { bytesRead } = await file.read(bytes, 0, length, offset);
				return bytes.subarray(0, bytesRead);
			} finally {
				await file.close();
			}
		},
	};
}
