// Workaround for a Chord build bug in the @earendil-works/chord pinned with pi-roam 1.12.0: its plugin build refuses
// a published API contract (`@earendil-works/pi-roam/v1/harness`, `/v1/sessions`, …) when the API package itself
// lies in the plugin's own `node_modules` (as in every plugin repository's tests), because its `#place` checks the
// plugin's directory before the API's published files. The published files are put first here; a file under
// `node_modules` that is no published API file is still refused. Idempotent; a newer Chord without the old line is left
// alone. Preloaded by the test scripts (`pretest`, `pretest:page`).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const file = fileURLToPath(
	new URL("../node_modules/@earendil-works/chord/dist/node/plugins/build.js", import.meta.url),
);
if (!existsSync(file)) process.exit(0);
const before =
	"const within = inside(this.#own.dir, path) ? this.#own.dir : (this.#regionOf(path) ?? this.#publishedIn(path));";
const after =
	"const within = this.#publishedIn(path) ?? (inside(this.#own.dir, path) ? this.#own.dir : this.#regionOf(path));";
const source = readFileSync(file, "utf8");
if (source.includes(before)) {
	writeFileSync(file, source.replace(before, after));
}
