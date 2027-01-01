// Voice input on the page: the microphone beside Send in every composer, its trouble line, the person's settings.

import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { preferenceSection } from "@earendil-works/pi-roam/v1/web/preferences";
import { composerPart } from "@earendil-works/pi-roam/v1/web/transcript";
import { VoiceInputButton, VoiceInputTrouble } from "./button.tsx";
import { MicIcon } from "./icons.tsx";
import { messages } from "./messages.ts";
import { voiceInputPlugin } from "./plugin.ts";
import { VoiceInputSection } from "./settings.tsx";

export default defineFacet((_host, self) => {
	composerPart(self, { slot: "controls", part: voiceInputPlugin.id("microphone"), component: VoiceInputButton });
	composerPart(self, { slot: "below", part: voiceInputPlugin.id("trouble"), component: VoiceInputTrouble });
	preferenceSection(self, {
		name: "voice-input",
		title: messages.message("section"),
		icon: MicIcon,
		component: VoiceInputSection,
	});
	self.contribute(Translations, messages.translations);
});
