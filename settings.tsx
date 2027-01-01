// The Voice input section of the person's own settings: the language they dictate in.

import { Stack, Text } from "@earendil-works/elanor-react";
import { ErrorLine, PickRow, RowList, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { type Language, LanguagePreference } from "./contract.ts";
import { messages } from "./messages.ts";

const LANGUAGES: readonly Language[] = ["auto", "es", "en"];

export function VoiceInputSection() {
	const { t } = useMessages(messages);
	const [language, setLanguage] = usePreference(LanguagePreference);
	const action = useAction();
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
			<Text>{t("privacy")}</Text>
			<ErrorLine text={action.error} />
		</Stack>
	);
}
