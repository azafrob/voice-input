// What the page and the server share: the person's language, and where the recognizer's files are served.

import { lit, type Static, union } from "@earendil-works/pi-roam/v1";
import { voiceInputPlugin } from "./plugin.ts";

/** The language spoken: one, or the one heard in the first seconds of each dictation. */
export const Language = union([lit("auto"), lit("es"), lit("en"), lit("it"), lit("pt")]);
export type Language = Static<typeof Language>;

/** The person's language, in every conversation and on every browser. */
export const LanguagePreference = voiceInputPlugin.preference<Language>("language", {
	version: 1,
	schema: Language,
	default: "auto",
});

/** `GET <ASSET_PATH>/<name>`: one of the files in `assets/`. */
export const ASSET_PATH = voiceInputPlugin.route("asset");
