// Where the dictated words go in the composer: after what is written there, the open words replaced as they change,
// the final ones left alone. What the person writes or corrects meanwhile stays as they wrote it.

/** A recognized word; `join`: it goes without a space before it. */
export type Word = { readonly text: string; readonly join: boolean };

/** The composer's text: a mention is one character in it, so its indices are the composer's offsets. */
export type Field = {
	read(): string;
	/** Puts `text` in place of what is from `start` to `end`. */
	write(text: string, range: { readonly start: number; readonly end: number }): void;
};

export class Placement {
	readonly #field: Field;
	/** The text as it was last seen here. */
	#seen: string;
	/** Where the open words start, what is shown of them, and how many they are. */
	#at: number;
	#shown = "";
	#count = 0;
	/** The sentence's first words the person has made their own by editing them: not written again. */
	#skip = 0;

	constructor(field: Field) {
		this.#field = field;
		this.#seen = field.read();
		this.#at = this.#seen.length;
	}

	/** Whether nothing stands in the field, as it was last seen or left here. */
	get empty(): boolean {
		return this.#seen === "";
	}

	/** Takes in what the person changed since; whether they did. */
	sync(): boolean {
		const text = this.#field.read();
		const old = this.#seen;
		if (text === old) return false;
		const most = Math.min(text.length, old.length);
		let start = 0;
		while (start < most && text[start] === old[start]) start++;
		let same = 0;
		while (same < most - start && text[text.length - 1 - same] === old[old.length - 1 - same]) same++;
		const end = old.length - same;
		const delta = text.length - old.length;
		const shownEnd = this.#at + this.#shown.length;
		if (end <= this.#at) this.#at += delta;
		else if (start < shownEnd) {
			// Among the open words: they are the person's now, and the rest follows them.
			this.#at = Math.max(shownEnd, end) + delta;
			this.#skip += this.#count;
			this.#shown = "";
			this.#count = 0;
		}
		this.#seen = text;
		return true;
	}

	/** Writes the sentence's words: `commit` are final, `open` may still change. */
	put(commit: readonly Word[], open: readonly Word[]): void {
		this.sync();
		const done = commit.slice(this.#skip);
		this.#skip = Math.max(0, this.#skip - commit.length);
		const rest = open.slice(this.#skip);
		const before = this.#seen[this.#at - 1];
		const spaced = before !== undefined && !/[\s([{¿¡]/.test(before);
		const final = phrase(done, spaced);
		const shown = phrase(rest, done.length > 0 || spaced);
		const text = final + shown;
		if (text !== this.#shown) this.#field.write(text, { start: this.#at, end: this.#at + this.#shown.length });
		this.#at += final.length;
		this.#shown = shown;
		this.#count = rest.length;
		this.#seen = this.#field.read();
	}
}

/** `words` as text; `spaced`: a word stands before them. */
function phrase(words: readonly Word[], spaced: boolean): string {
	return words.map(({ text, join }, index) => ((index > 0 || spaced) && !join ? ` ${text}` : text)).join("");
}
