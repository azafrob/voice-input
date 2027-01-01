// What this device does with the recognizer. Kept in the browser, not in the person's preferences: the memory and CPU
// it costs are this device's, and a phone and a computer may well want different things.

/** When the models are loaded: at the tap, once the pointer or focus is on the microphone, or once it is shown. */
export const PRELOADS = ["tap", "hover", "open"] as const;
export type Preload = (typeof PRELOADS)[number];

/** How long an unused recognizer stays loaded, in minutes. */
export const KEEPS = ["5", "15", "30", "60", "always"] as const;
export type Keep = (typeof KEEPS)[number];

export type Device = { readonly preload: Preload; readonly keep: Keep };

const STORED = "deck.voice-input.device";
const DEFAULT: Device = { preload: "tap", keep: "5" };

const listeners = new Set<() => void>();
let value: Device | undefined;

function stored(): Device {
	try {
		const found = JSON.parse(localStorage.getItem(STORED) ?? "{}") as Partial<Device>;
		return {
			preload: PRELOADS.find((one) => one === found.preload) ?? DEFAULT.preload,
			keep: KEEPS.find((one) => one === found.keep) ?? DEFAULT.keep,
		};
	} catch {
		// No storage: as shipped.
		return DEFAULT;
	}
}

function changed(next: Device): void {
	value = next;
	for (const listener of listeners) listener();
}

export const device = {
	read(): Device {
		value ??= stored();
		return value;
	},
	write(change: Partial<Device>): void {
		const next = { ...device.read(), ...change };
		try {
			localStorage.setItem(STORED, JSON.stringify(next));
		} catch {
			// No storage: kept while the page lives.
		}
		changed(next);
	},
	subscribe(listener: () => void): () => void {
		listeners.add(listener);
		// Changed in another tab.
		const other = (event: StorageEvent) => {
			if (event.key === STORED) changed(stored());
		};
		addEventListener("storage", other);
		return () => {
			listeners.delete(listener);
			removeEventListener("storage", other);
		};
	},
};
