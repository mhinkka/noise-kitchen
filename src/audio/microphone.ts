// Opening the computer's microphone or line input, shared by the modules that use it (INPUT, and
// SAMPLER's Record), with the same wording for every way it can fail.

/** Why there is no microphone at all here. */
export const NO_MIC = 'This browser offers no audio input here. It needs a secure (https) page.';

/** Whether this browser can open an audio input on this page. */
export const hasMicrophone = () => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;

/**
 * Opens the default audio input; the first time, the browser asks for permission. raw: the sound as it
 * comes (instruments, line inputs); otherwise the browser's echo cancelling, noise suppression and
 * automatic level, made for speech.
 */
export function openMicrophone(raw: boolean): Promise<MediaStream> {
  return navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: !raw, noiseSuppression: !raw, autoGainControl: !raw, channelCount: { ideal: 2 } },
  });
}

/** What to tell the player when opening the input failed with error e. */
export function micErrorText(e: unknown): string {
  const name = (e as DOMException)?.name;
  return name === 'NotAllowedError' || name === 'SecurityError'
    ? 'Microphone access was refused, or this page may not use it. Allow it in the browser, or open the app outside a frame.'
    : name === 'NotFoundError' ? 'No microphone or line input was found.' : 'The audio input could not be opened.';
}
