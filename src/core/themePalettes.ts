// The colours each theme suggests for cables and tracks, and for the sections of a song, each with its name for menus and screen readers. They are taken into
// use only by a button in Settings, as the colours in a song are the user's (docs/themes-plan.md, decision 3).
import { CABLE_COLORS, SECTION_COLORS } from './cableColors';

/** Colours by their names, in the order they are taken. */
type Named = Readonly<Record<string, string>>;

/** The colours a theme suggests. */
export interface ThemePalettes {
  /** Those new cables, and new tracks, take in turn. */
  cables: readonly string[];
  /** Those of sections: Intro, Verse, Pre-chorus, Chorus, Bridge, Break, Solo and Outro, and then two more for other names. */
  sections: readonly string[];
}

const named = { cables: {
  synthwave: { 'Hot pink': '#ff5cc8', 'Neon cyan': '#3fe0ff', 'Sunset orange': '#ff9a3d', Ultraviolet: '#a866ff', 'Neon mint': '#4dffb8', 'Sun yellow': '#ffe14a', 'Electric blue': '#4d8dff' },
  summer: { Tomato: '#d9442b', Honey: '#c98500', Leaf: '#3f8f4a', 'Lake blue': '#2f80b4', Berry: '#b13a78', Aubergine: '#7a4a9c', Olive: '#7c7f1f' },
  autumn: { Rowan: '#a8402c', Bracken: '#8a5a1c', 'Moss green': '#4f6b34', 'Wet slate': '#3f6078', Heath: '#7a4a78', Bark: '#6a5244', 'Mist blue': '#35706f' },
  winter: { 'Clear ice': '#2b88c8', Rowanberry: '#c23a4e', 'Fir needle': '#2f7d6b', Midnight: '#3f4fa8', 'Low sun': '#b0741a', Lilac: '#8b62c4', 'Winter grey': '#5f7890' },
  christmas: { 'Bauble red': '#f0454b', 'Star gold': '#ffcf4a', 'Bright green': '#2fc25e', 'Sugar pink': '#ff8099', Silver: '#9fb0c0', 'Frosty blue': '#5cb8f0', Cinnamon: '#d08045' },
  halloween: { Pumpkin: '#ff7a18', 'Slime green': '#a6ff4d', 'Witch purple': '#b06cff', Candlelight: '#ffd24a', 'Blood red': '#ea3d4e', 'Ghost white': '#d9d3e8', 'Swamp water': '#2fb5a0' },
  seventies: { Tangerine: '#f08a2c', Mustard: '#e0b030', Avocado: '#8fa83a', 'Terracotta red': '#e0603f', 'Cream white': '#ecd9b0', 'Turquoise blue': '#3fb0a6', 'Dusty mauve': '#c084a0' },
  phosphor: { 'Tube green': '#5dff7f', Amber: '#ffb52e', 'Tube cyan': '#4fe3ff', 'Paper white': '#e6f2e0', 'Signal red': '#ff6a55', Magenta: '#ff7ae0', 'Tube blue': '#6f9dff' },
  contrast: { Yellow: '#ffd400', 'Bright cyan': '#3fe0ff', 'Bright orange': '#ff9030', 'Bright green': '#4dff6a', 'Bright pink': '#ff80d0', White: '#ffffff', 'Bright blue': '#80a8ff' },
}, sections: {
  synthwave: { 'Dusk violet': '#6a3fb0', 'Deep cyan': '#167d96', 'Burnt sunset': '#b5562a', Magenta: '#c02a8f', 'Night blue': '#3558c8', Twilight: '#5f5478', Crimson: '#c03050', Grape: '#7d2a80', Lagoon: '#1c7f69', Bronze: '#876418' },
  summer: { 'Afternoon sky': '#3f7f9e', Meadow: '#5f7f2a', Straw: '#96701a', Clay: '#b8502f', Mauve: '#8a5a86', Driftwood: '#7d6a55', Apricot: '#b0601c', Lavender: '#6a68a8', Sage: '#4a7d66', Rose: '#b04a68' },
  autumn: { 'Fog blue': '#506a7a', Lichen: '#56694a', 'Dry grass': '#786532', 'Fallen leaf': '#94492e', 'Heather grey': '#6f5a78', 'Fog grey': '#626664', 'Rusty brown': '#85562f', 'Rain cloud': '#50587a', 'Pond green': '#3d6b66', 'Rose hip': '#85475a' },
  winter: { Frost: '#457ba3', Pine: '#2f735f', 'Pale gold': '#8a7430', 'Holly red': '#a84450', 'Dusk lilac': '#7664ac', Stone: '#66737f', Copper: '#a05f36', 'Deep ice': '#3f62a0', 'Sea ice': '#357f86', Heather: '#93568a' },
  christmas: { 'Silent night': '#35608f', 'Fir green': '#2c8048', 'Old gold': '#8f7018', 'Santa red': '#b8343a', 'Plum pudding': '#7f4a86', Pewter: '#5f6b66', Gingerbread: '#a8622e', 'Winter night': '#3f4f9a', Spruce: '#1f7770', Cranberry: '#98305c' },
  halloween: { Moonlight: '#54609a', Moss: '#527324', Harvest: '#8f6b1a', 'Pumpkin rind': '#b8541a', Potion: '#7a3fa8', Fog: '#68607a', Ember: '#b03a2a', Bat: '#4a3f80', Swamp: '#27766a', 'Poison pink': '#9a3580' },
  seventies: { 'Denim blue': '#4a6f8f', 'Olive green': '#66752a', 'Ochre yellow': '#91701c', 'Brick orange': '#b5502a', Aubergine: '#80507c', Walnut: '#7a5c44', Rust: '#a35a24', 'Smoky blue': '#5a6496', 'Petrol green': '#2f766e', Raspberry: '#9e3f60' },
  phosphor: { 'Deep blue': '#2f6496', 'Deep green': '#23783c', 'Dark amber': '#8a6a14', 'Dark red': '#b03f34', 'Dark magenta': '#8a4796', 'Dim grey': '#56705c', 'Dark orange': '#a3602a', Ultramarine: '#4a58b0', 'Dark cyan': '#1d757c', 'Dark pink': '#9e3a74' },
  contrast: { 'Strong blue': '#0a5fc0', 'Strong green': '#0a7a30', 'Strong ochre': '#8a6500', 'Strong red': '#c01f1f', 'Strong violet': '#7a35c8', 'Strong grey': '#5c5c5c', 'Strong orange': '#b04a00', 'Strong indigo': '#4040c8', 'Strong teal': '#00757a', 'Strong pink': '#b01a80' },
} } as const satisfies Record<keyof ThemePalettes, Record<string, Named>>;

/** The colours the app starts with, which suit the themes that are only light or dark. */
export const PLAIN_PALETTES: ThemePalettes = { cables: CABLE_COLORS, sections: SECTION_COLORS };

/** The colours of the themes that have their own. */
export const palettesOf = (id: keyof typeof named.cables): ThemePalettes => ({ cables: Object.values(named.cables[id]), sections: Object.values(named.sections[id]) });

/** Each of these colours with its name. */
export const THEME_COLOR_NAMES: readonly (readonly [color: string, name: string])[] =
  Object.values(named).flatMap(kind => Object.values(kind)).flatMap(p => Object.entries<string>(p).map(([name, color]) => [color, name] as const));
