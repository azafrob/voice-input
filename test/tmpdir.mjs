// Preloaded by the test scripts (--import): where /tmp is not owned by the user or root (a distrobox's /tmp belongs to
// nobody), the test server would refuse a data directory under it, so a temporary folder under home is used instead.
// Harmless where /tmp is the user's or root's.
import { mkdirSync, statSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const owner = statSync(tmpdir()).uid;
const own = process.getuid?.();
if (own !== undefined && owner !== own && owner !== 0) {
	const folder = join(homedir(), ".cache", "voice-input-tests-tmp");
	mkdirSync(folder, { recursive: true });
	process.env.TMPDIR = folder;
}
