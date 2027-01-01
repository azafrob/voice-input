// Where dictated words go in the text, and what the person writes meanwhile.

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Placement, type Word } from "../placement.ts";

/** A field holding `text`; `edit` is the person's. */
function field(text = "") {
	const of = {
		text,
		read: () => of.text,
		write: (words: string, { start, end }: { readonly start: number; readonly end: number }) => {
			of.text = of.text.slice(0, start) + words + of.text.slice(end);
		},
	};
	return of;
}

const words = (text: string): Word[] =>
	text === "" ? [] : text.split(" ").map((word) => ({ text: word, join: false }));

describe("placement", () => {
	it("replaces the open words and keeps the final ones", () => {
		const f = field();
		const p = new Placement(f);
		p.put([], words("Ola"));
		p.put([], words("Hola qué"));
		assert.equal(f.text, "Hola qué");
		p.put(words("Hola, ¿qué tal?"), []);
		p.put([], words("Muy"));
		p.put(words("Muy bien."), words("Y"));
		p.put(words("Y tú."), []);
		assert.equal(f.text, "Hola, ¿qué tal? Muy bien. Y tú.");
	});

	it("goes after what is there, with one space", () => {
		for (const [before, after] of [
			["Nota:", "Nota: Hola"],
			["Nota: ", "Nota: Hola"],
			["Nota:\n", "Nota:\nHola"],
			["(", "(Hola"],
		] as const) {
			const f = field(before);
			new Placement(f).put(words("Hola"), []);
			assert.equal(f.text, after);
		}
	});

	it("takes back open words that were none", () => {
		const f = field("Ya.");
		const p = new Placement(f);
		p.put([], words("Mm"));
		p.put([], []);
		assert.equal(f.text, "Ya.");
	});

	it("keeps what the person changes before the open words", () => {
		const f = field();
		const p = new Placement(f);
		p.put(words("Hola Ana."), words("Te"));
		f.text = f.text.replace("Ana", "Anabel");
		p.put(words("Te escribo."), []);
		assert.equal(f.text, "Hola Anabel. Te escribo.");
	});

	it("goes before what the person writes after the open words", () => {
		const f = field();
		const p = new Placement(f);
		p.put([], words("uno"));
		f.text += " fin";
		p.put(words("uno dos"), []);
		assert.equal(f.text, "uno dos fin");
	});

	it("leaves open words the person corrected, and goes on after them", () => {
		const f = field();
		const p = new Placement(f);
		p.put([], words("llama a Gon"));
		f.text = "llama a John";
		p.put([], words("llama a Gon mañana"));
		assert.equal(f.text, "llama a John mañana");
		p.put(words("llama a Gon mañana."), words("Y"));
		assert.equal(f.text, "llama a John mañana. Y");
	});

	it("says whether the person emptied the field", () => {
		const f = field();
		const p = new Placement(f);
		p.put([], words("uno"));
		assert.equal(p.empty, false);
		f.text = "";
		assert.equal(p.sync(), true);
		assert.equal(p.empty, true);
	});
});
