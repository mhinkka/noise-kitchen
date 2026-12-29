// Whether the page around this one lets it use a device of the computer. A page inside another, as an artifact on claude.ai is, may use
// only what that page passes on, whatever the user allows.

/** What a page can say it may not use, as browsers name it. */
type Feature = 'midi' | 'microphone';
interface Policy { features(): string[]; allowsFeature(name: string): boolean }

/** Whether the app runs inside another page. */
export const inFrame = () => typeof window !== 'undefined' && window.top !== window.self;

/** Whether this page may not use a feature, whatever the user says. Only some browsers tell: undefined where this one does not. */
function forbids(feature: Feature): boolean | undefined {
  if (typeof document === 'undefined') return undefined;
  const { permissionsPolicy, featurePolicy } = document as Document & { permissionsPolicy?: Policy; featurePolicy?: Policy };
  const policy = permissionsPolicy ?? featurePolicy;
  return policy?.features().includes(feature) ? !policy.allowsFeature(feature) : undefined;
}

/** Whether the page around this one keeps a feature from it. refused: whether using it was refused, which is taken for that where the browser does not tell. */
export const pageForbids = (feature: Feature, refused = false) => forbids(feature) ?? (refused && inFrame());

/** Whether the page around this one is claude.ai, which asks the person for what an artifact declares when it is first used. Until they allow it, the browser says that it is forbidden. */
export const pageAsks = () => inFrame() && typeof (window as { claude?: { use?: unknown } }).claude?.use === 'function';

/** Says so. what: such as “MIDI devices”. */
export const forbiddenText = (what: string) =>
  `Noise Kitchen runs inside another page here, which does not let it use ${what}, as on claude.ai. Open it on its own web page to use them.`;
