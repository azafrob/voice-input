// The microphone and the stop, in the text's colour and the kit's icon size.

export function MicIcon() {
	return (
		<svg
			aria-hidden="true"
			fill="none"
			height="1.25em"
			stroke="currentColor"
			strokeLinecap="round"
			strokeWidth="2"
			viewBox="0 0 24 24"
			width="1.25em"
		>
			<rect height="11" rx="3" width="6" x="9" y="3" />
			<path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
		</svg>
	);
}

export function StopIcon() {
	return (
		<svg aria-hidden="true" fill="currentColor" height="1.25em" viewBox="0 0 24 24" width="1.25em">
			<rect height="12" rx="2" width="12" x="6" y="6" />
		</svg>
	);
}
