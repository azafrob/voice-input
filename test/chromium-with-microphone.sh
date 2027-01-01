#!/bin/sh
# Chromium whose microphone plays test/audio/es.wav once. VOICE_INPUT_CHROMIUM names a binary; else the one on the PATH
# or the newest Playwright downloaded.
chromium=${VOICE_INPUT_CHROMIUM:-$(command -v chromium || command -v google-chrome || ls -d "$HOME"/.cache/ms-playwright/chromium-*/chrome-linux*/chrome | tail -1)}
exec "$chromium" --use-fake-device-for-media-stream --use-fake-ui-for-media-stream \
	--use-file-for-fake-audio-capture="$(dirname "$(realpath "$0")")/audio/es.wav%noloop" "$@"
