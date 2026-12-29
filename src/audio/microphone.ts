// Opening the computer's microphone or line input, shared by the modules that use it (INPUT, and
// SAMPLER's Record), with the same wording for every way it can fail.

import { isRefusal, micAccess } from './micAccess';

/**
 * Opens the default audio input; the first time, the browser asks for permission. raw: the sound as it
 * comes (instruments, line inputs); otherwise the browser's echo cancelling, noise suppression and
 * automatic level, made for speech.
 */
export async function openMicrophone(raw: boolean): Promise<MediaStream> {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: !raw, noiseSuppression: !raw, autoGainControl: !raw, channelCount: { ideal: 2 } },
    });
    micAccess.opened();
    return stream;
  } catch (e) {
    micAccess.opened(e);
    throw e;
  }
}

/** What to tell the player when opening the input failed with error e. */
export function micErrorText(e: unknown): string {
  return isRefusal(e)
    ? micAccess.status().trouble ?? 'Microphone access was refused. Allow it in the browser’s settings for this site.'
    : (e as DOMException)?.name === 'NotFoundError' ? 'No microphone or line input was found.' : 'The audio input could not be opened.';
}
