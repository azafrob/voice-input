// The composer's microphone: a tap listens, another stops. The words go into the text; sending stays the person's. Under
// the composer, why a dictation ended by itself.

import { Composer, IconButton, Tooltip } from "@earendil-works/elanor-react";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import type { ComposerButtonProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { useEffect, useSyncExternalStore } from "react";
import { LanguagePreference } from "./contract.ts";
import { device } from "./device.ts";
import { dictation } from "./dictation.ts";
import { MicIcon, StopIcon } from "./icons.tsx";
import { messages } from "./messages.ts";
import styles from "./voice-input.module.css";

type Where = ComposerButtonProps["where"];

/** The composer a dictation belongs to: its conversation's, or a new session's. */
const keyOf = (where: Where) => `${where.session ?? where.workspace}#${where.conversation ?? ""}`;

/** A mention's stand-in in the text: one character, as the composer counts it. */
const CHIP = "\uFFFC";

export function VoiceInputButton({ where }: ComposerButtonProps) {
	const { t } = useMessages(messages);
	const [language] = usePreference(LanguagePreference);
	const state = useSyncExternalStore(dictation.subscribe, dictation.read);
	const actions = Composer.useActions();
	const { empty, disabled, readOnly } = Composer.useStatus();
	const { preload } = useSyncExternalStore(device.subscribe, device.read);
	const key = keyOf(where);
	const phase = state.key === key ? state.phase : "off";

	useEffect(() => {
		if (preload === "open") dictation.preload();
	}, [preload]);
	const near = () => {
		if (preload === "hover") dictation.preload();
	};
	// Leaving the composer ends its dictation.
	useEffect(() => () => dictation.cancel(key), [key]);
	// Sent, or cleared: what was said belongs to that message.
	useEffect(() => {
		if (empty) dictation.emptied(key);
	}, [empty, key]);

	const press = () => {
		if (phase !== "off") {
			dictation.stop(key);
			// Enter sends right away.
			actions.focus({ at: "end" });
			return;
		}
		const field = {
			read: () =>
				actions
					.getValue()
					.map((part) => (typeof part === "string" ? part : CHIP))
					.join(""),
			write: (text: string, at: { readonly start: number; readonly end: number }) =>
				void actions.insert(text, { at }),
		};
		void dictation.start(key, field, language);
	};
	const on = phase === "listening" || phase === "loading";
	const act = on ? t("stop") : t("start");
	const words =
		phase === "off"
			? act
			: phase === "listening"
				? `${state.heard === undefined ? t("listening") : t("listeningIn", t(state.heard))}. ${act}`
				: t(phase);
	return (
		<Tooltip.Root>
			<Tooltip.Trigger
				render={
					<IconButton
						aria-label={phase === "finishing" ? t("finishing") : act}
						aria-pressed={on}
						className={styles.button}
						data-voice-input={phase}
						density="default"
						disabled={phase === "finishing" || (phase === "off" && (disabled || readOnly))}
						hierarchy="tertiary"
						onClick={press}
						onFocus={near}
						onPointerEnter={near}
					/>
				}
			>
				{on ? <StopIcon /> : <MicIcon />}
			</Tooltip.Trigger>
			<Tooltip.Portal>
				<Tooltip.Positioner side="top">
					<Tooltip.Popup>{words}</Tooltip.Popup>
				</Tooltip.Positioner>
			</Tooltip.Portal>
		</Tooltip.Root>
	);
}

/** Under the composer: why its last dictation ended by itself. */
export function VoiceInputTrouble({ where }: ComposerButtonProps) {
	const { t } = useMessages(messages);
	const { key, trouble } = useSyncExternalStore(dictation.subscribe, dictation.read);
	if (trouble === undefined || key !== keyOf(where)) return null;
	return (
		<span className={styles.trouble} data-voice-input-trouble={trouble.kind} role="alert">
			{trouble.kind === "failed" ? t("failed", trouble.why) : t(trouble.kind)}
		</span>
	);
}
