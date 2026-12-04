export type CcFont = { path: string; style?: 'italic'; weight?: string };

/** Every font face cardconjurer declares, keyed by its font id. Paths are repository paths. */
export const ccFonts: Record<string, CcFont> = {
  gothammedium: { path: 'fonts/gotham-medium.ttf' },
  gothambold: { path: 'fonts/gothambold.otf', weight: 'bold' },
  belerenb: { path: 'fonts/beleren-b.ttf', weight: 'bold' },
  belerenbsc: { path: 'fonts/beleren-bsc.ttf' },
  matrix: { path: 'fonts/matrix.ttf' },
  matrixb: { path: 'fonts/matrix-b.ttf', weight: 'bold' },
  matrixbsc: { path: 'fonts/Matrix Bold Small Caps.ttf' },
  mplantin: { path: 'fonts/mplantin.ttf' },
  mplantini: { path: 'fonts/mplantin-i.ttf', style: 'italic' },
  plantinsemibold: { path: 'fonts/plantin-semibold.otf', weight: '600' },
  plantinsemibolditalic: { path: 'fonts/Plantin-SemiboldItalic.otf', style: 'italic', weight: '600' },
  goudymedieval: { path: 'fonts/goudy-medieval.ttf' },
  phyrexianold: { path: 'fonts/phyrexian.ttf' },
  phyrexian: { path: 'fonts/phy.woff2' },
  'Montserrat-SemiBold': { path: 'fonts/Montserrat-SemiBold.ttf' },
  'Montserrat-Medium': { path: 'fonts/Montserrat-Medium.ttf' },
  'Acme-Regular': { path: 'fonts/Acme-Regular.ttf' },
  'PixelFont-Regular': { path: 'fonts/PixelFont-Regular.ttf' },
  'fritz-quadrata': { path: 'fonts/fritz-quadrata.ttf' },
  'japanese-title': { path: 'fonts/NudMotoyaExAporo_W6.ttf' },
  japanese: { path: 'fonts/2012c863631ba71f874aba70590795a1.otf' },
  invocation: { path: 'fonts/Invocation.ttf' },
  'invocation-text': { path: 'fonts/shango-gothic-bold.ttf' },
  souvenir: { path: 'fonts/Souvenir-Itc-T-OT-Bold.otf', weight: 'bold' },
  souvenirmed: { path: 'fonts/souvenirstd-medium.otf' },
  palatino: { path: 'fonts/Palatino Font.ttf' },
  amanda: { path: 'fonts/Amanda Std Regular.otf' },
  gillsans: { path: 'fonts/Gill Sans Medium.otf' },
  gillsansbold: { path: 'fonts/Gill Sans Condensed Bold.otf', weight: 'bold' },
  gillsansitalic: { path: 'fonts/Gill Sans Medium Italic.otf', style: 'italic' },
  gillsansbolditalic: { path: 'fonts/Gill Sans Bold Italic.otf', style: 'italic', weight: 'bold' },
  specialelite: { path: 'fonts/SpecialElite-Regular.ttf' },
  neosans: { path: 'fonts/NeoSansProRegular.OTF' },
  neosansitalic: { path: 'fonts/NeoSansProItalic.OTF', style: 'italic' },
  ocra: { path: 'fonts/OCR A Std Regular.ttf' },
  decour: { path: 'fonts/decour-cnd-regular.ttf' },
  decouritalic: { path: 'fonts/decour-cnd-regular-italic.ttf', style: 'italic' },
  officina: { path: 'fonts/officina-ser-itc-black.otf' },
  davisonamericana: { path: 'fonts/Davison Americana CG Regular.otf' },
  saloongirl: { path: 'fonts/saloon-girl.ttf' },
  arialblack: { path: 'fonts/arial_black.ttf' },
  dinnextbold: { path: 'fonts/DIN-Next-Bold.otf', weight: 'bold' },
  dinnext: { path: 'fonts/DIN-Next-Regular.otf' },
  dinnextmedium: { path: 'fonts/DIN-Next-Medium.otf' },
  notosans: { path: 'fonts/NotoSans-Regular.ttf' },
  'Plantin-MT-Pro-Bold': { path: 'fonts/PlantinMTProBold.woff2', weight: 'bold' },
  'Plantin-MT-Pro-Rg': { path: 'fonts/PlantinMTProRg.woff2' },
  'Plantin-MT-Pro-Rg-It': { path: 'fonts/PlantinMTProRgIt.woff2', style: 'italic' },
  'Plantin-MT-Pro-SemiBd-It': { path: 'fonts/PlantinMTProSemiBdIt.woff2', style: 'italic', weight: '600' },
  'Magic-Fomalhaut': { path: 'fonts/Magic-Fomalhaut.woff2' },
  thunderman: { path: 'fonts/Thunderman.ttf' },
  'sewertmt-ccrumble': { path: 'fonts/SewerTMT-CCRumble.ttf' },
  MightyMouth: { path: 'fonts/MightyMouth.otf' },
};

const italics: Record<string, string> = {
  mplantin: 'mplantini',
  plantinsemibold: 'plantinsemibolditalic',
  gillsans: 'gillsansitalic',
  gillsansbold: 'gillsansbolditalic',
  neosans: 'neosansitalic',
  decour: 'decouritalic',
  'Plantin-MT-Pro-Rg': 'Plantin-MT-Pro-Rg-It',
  'Plantin-MT-Pro-Bold': 'Plantin-MT-Pro-SemiBd-It',
};

const bolds: Record<string, string> = {
  gillsans: 'gillsansbold',
  gillsansitalic: 'gillsansbolditalic',
  matrix: 'matrixb',
  dinnext: 'dinnextbold',
  souvenirmed: 'souvenir',
  'Plantin-MT-Pro-Rg': 'Plantin-MT-Pro-Bold',
};

/** Italic face for a font id, if cardconjurer declares one. */
export function italicVariant(id: string): string | undefined {
  if (!Object.hasOwn(italics, id)) return undefined;
  const variant = italics[id];
  return Object.hasOwn(ccFonts, variant) ? variant : undefined;
}

/** Bold face for a font id, if cardconjurer declares one. */
export function boldVariant(id: string): string | undefined {
  if (!Object.hasOwn(bolds, id)) return undefined;
  const variant = bolds[id];
  return Object.hasOwn(ccFonts, variant) ? variant : undefined;
}

/** Repository path of a font id, or undefined when unknown. */
export function fontPath(id: string): string | undefined {
  return Object.hasOwn(ccFonts, id) ? ccFonts[id].path : undefined;
}
