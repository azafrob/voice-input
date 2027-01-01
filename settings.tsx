// The Voice input section of the person's own settings: the language they dictate in, and when this device loads the
// speech model and for how long.

import { Stack, Text } from "@earendil-works/elanor-react";
import { ErrorLine, PickRow, RowList, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { useSyncExternalStore } from "react";
import { type Language, LanguagePreference } from "./contract.ts";
import { device, KEEPS, type Keep, PRELOADS, type Preload } from "./device.ts";
import { messages } from "./messages.ts";

const LANGUAGES: readonly Language[] = ["auto", "es", "en", "it", "pt"];

export function VoiceInputSection() {
	const { t } = useMessages(messages);
	const [language, setLanguage] = usePreference(LanguagePreference);
	const action = useAction();
	const { preload, keep } = useSyncExternalStore(device.subscribe, device.read);
	return (
		<Stack data-voice-input-section="" gap="medium">
			<RowList>
				<PickRow
					data={{ "data-voice-input-language": language }}
					label={t("language")}
					onPick={(next) => void action.overlap((ctx) => setLanguage(next as Language, ctx))}
					options={LANGUAGES.map((value) => ({ value, label: t(value) }))}
					value={language}
				/>
			</RowList>
			<Text>{t(language === "auto" ? "autoNote" : "fixedNote")}</Text>
			<RowList>
				<PickRow
					data={{ "data-voice-input-preload": preload }}
					label={t("preload")}
					onPick={(next) => device.write({ preload: next as Preload })}
					options={PRELOADS.map((value) => ({ value, label: t(`preload_${value}`) }))}
					value={preload}
				/>
				<PickRow
					data={{ "data-voice-input-keep": keep }}
					label={t("keep")}
					onPick={(next) => device.write({ keep: next as Keep })}
					options={KEEPS.map((value) => ({ value, label: t(`keep_${value}`) }))}
					value={keep}
				/>
			</RowList>
			<Text>{t("deviceNote")}</Text>
			<Text>{t("privacy")}</Text>
			<ErrorLine text={action.error} />
		</Stack>
	);
}
