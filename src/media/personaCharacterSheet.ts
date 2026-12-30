/**
 * One-pass persona character sheets: which models make them, the canvas each
 * renders at, which saved photos go in, and the prompt. The Sogni app studio,
 * Sogni Chat, sogni-api and the skill all build persona sheets from these.
 */
import { CHARACTER_SHEET_DEFAULT_CANVAS } from './characterSheet.js';

export interface PersonaSheetModel {
  id: string;
  label: string;
  /** Plain one-line purpose for pickers. */
  purpose: string;
  /** Most persona photos the model reads; 0 means it works from the description only. */
  maxPhotos: number;
  /** The model edits a photo and cannot start from a description alone. */
  needsPhoto: boolean;
  width: number;
  height: number;
  /** Vendor model paid with Premium Spark. */
  premium?: boolean;
  /** GPT Image quality the sheet renders at. */
  gptImageQuality?: 'high';
  /** Keeps a nude character nude; the other models dress them. */
  keepsNudity?: true;
  /** Made for adult content: offered only while the Sensitive Content Filter is off. */
  mature?: true;
}

const KREA_SHEET_CANVAS = { width: 1024, height: 1024 } as const;
const WIDE_SHEET_CANVAS = {
  width: CHARACTER_SHEET_DEFAULT_CANVAS.width,
  height: CHARACTER_SHEET_DEFAULT_CANVAS.height,
} as const;

/** Picker order: the default first. */
export const PERSONA_SHEET_MODELS: readonly PersonaSheetModel[] = [
  {
    id: 'flux3_image_klein_sd_int8_convrot',
    label: 'FLUX 3 Image Klein',
    purpose: 'Quick and low-cost, from photos or a description',
    maxPhotos: 10,
    needsPhoto: false,
    ...WIDE_SHEET_CANVAS,
  },
  {
    id: 'gpt-image-2.6-sunburst',
    label: 'GPT Image 2.6 Sunburst',
    purpose: 'Most detailed layout, from photos or a description',
    maxPhotos: 16,
    needsPhoto: false,
    premium: true,
    gptImageQuality: 'high',
    ...WIDE_SHEET_CANVAS,
  },
  {
    id: 'krea2_identity_edit_v2',
    label: 'Krea 2 Identity Edit V2',
    purpose: 'Likeness from one or two photos',
    maxPhotos: 2,
    needsPhoto: true,
    ...KREA_SHEET_CANVAS,
  },
  {
    id: 'dark_beast_krea2_identity_edit_v2',
    label: 'Dark Beast Krea 2 Identity Edit V2',
    purpose: 'Keeps a nude character nude, from a photo',
    maxPhotos: 2,
    needsPhoto: true,
    keepsNudity: true,
    mature: true,
    ...KREA_SHEET_CANVAS,
  },
  {
    id: 'moss_image_sft_int8_convrot',
    label: 'MOSS-Image',
    purpose: 'From the description only; keeps a nude character nude',
    maxPhotos: 0,
    needsPhoto: false,
    keepsNudity: true,
    ...WIDE_SHEET_CANVAS,
  },
];

/** Legacy sheet models kept addressable by explicit id for existing callers, omitted from the picker. */
const LEGACY_PERSONA_SHEET_MODELS: readonly PersonaSheetModel[] = [
  {
    id: 'gpt-image-2.5-sunburst',
    label: 'GPT Image 2.5 Sunburst',
    purpose: 'Detailed layout, from photos or a description',
    maxPhotos: 16,
    needsPhoto: false,
    premium: true,
    gptImageQuality: 'high',
    ...WIDE_SHEET_CANVAS,
  },
  {
    id: 'qwen_image_edit_2511_fp8_lightning',
    label: 'Qwen Image Edit 2511 Lightning',
    purpose: 'Legacy fast edit of a photo',
    maxPhotos: 3,
    needsPhoto: true,
    ...WIDE_SHEET_CANVAS,
  },
  {
    id: 'krea2_identity_edit_v1_2',
    label: 'Krea 2 Identity Edit v1.2',
    purpose: 'Likeness from one or two photos',
    maxPhotos: 2,
    needsPhoto: true,
    ...KREA_SHEET_CANVAS,
  },
  {
    id: 'dark_beast_krea2_identity_edit_v1_2',
    label: 'Dark Beast Krea 2 Identity Edit v1.2',
    purpose: 'Keeps a nude character nude, from a photo',
    maxPhotos: 2,
    needsPhoto: true,
    keepsNudity: true,
    mature: true,
    ...KREA_SHEET_CANVAS,
  },
];

export function personaSheetModel(id: string | undefined): PersonaSheetModel | undefined {
  return PERSONA_SHEET_MODELS.find((model) => model.id === id)
    ?? LEGACY_PERSONA_SHEET_MODELS.find((model) => model.id === id);
}

/**
 * The sheet models to offer: those made for adult content stay out while the
 * Sensitive Content Filter is on (always, where the app locks it on).
 */
export function personaSheetModels(safeContentFilter: boolean): readonly PersonaSheetModel[] {
  return safeContentFilter ? PERSONA_SHEET_MODELS.filter((model) => !model.mature) : PERSONA_SHEET_MODELS;
}

/**
 * The sheet model a persona starts on: FLUX 3 Image Klein (Mark, 2026-10-22).
 * FLUX 3 Image Klein dresses a nude character, so with the filter off a nude
 * one starts on Dark Beast Krea 2 Identity Edit from a photo, or MOSS-Image
 * from a description. `nude` comes from {@link personaSheetContentRequest}.
 */
export function defaultPersonaSheetModel(
  photoCount: number,
  { nude = false, safeContentFilter = true }: { nude?: boolean; safeContentFilter?: boolean } = {},
): PersonaSheetModel {
  if (nude && !safeContentFilter) {
    return personaSheetModel(photoCount > 0 ? 'dark_beast_krea2_identity_edit_v2' : 'moss_image_sft_int8_convrot')!;
  }
  return personaSheetModel('flux3_image_klein_sd_int8_convrot')!;
}

/** Why a model can't make this persona's sheet, or null when it can. */
export function personaSheetModelUnavailableReason(model: PersonaSheetModel, photoCount: number): string | null {
  return model.needsPhoto && photoCount === 0 ? 'Add a photo first' : null;
}

/** A saved persona image with the role it was saved under. */
export interface PersonaSheetPhoto {
  id: string;
  role: string;
}

/**
 * The photos a sheet starts from, in prompt order: a full-body photo first and
 * the face second (Krea Identity Edit's trained two-input order), or the main
 * identity photo alone. Character sheets and thumbnails never feed a new sheet.
 */
export function personaSheetPhotos<T extends PersonaSheetPhoto>(
  images: readonly T[],
  identityId: string | undefined,
  model: Pick<PersonaSheetModel, 'maxPhotos'>,
): T[] {
  if (model.maxPhotos === 0) return [];
  const usable = images.filter((image) => image.role !== 'sheet' && image.role !== 'thumbnail');
  const identity = usable.find((image) => image.id === identityId)
    ?? usable.find((image) => image.role === 'portrait')
    ?? usable[0];
  if (!identity) return [];
  const body = [...usable].reverse().find((image) => image.role === 'front' && image.id !== identity.id);
  return body && model.maxPhotos >= 2 ? [body, identity] : [identity];
}

export interface PersonaSheetBrief {
  description?: string;
  appearance?: string;
  attire?: string;
}

const clip = (text: string | undefined, limit: number) => {
  const value = (text ?? '').replace(/\s+/g, ' ').trim();
  return value.length > limit ? `${value.slice(0, limit - 1).trimEnd()}…` : value;
};

/**
 * The prompt for one character reference sheet rendered in a single pass.
 *
 * The sheet is a reference for video and image models (Seedance, Wan 3 and
 * MiniMax H3 read it beside the identity photo), so it holds four panels on a
 * flat medium grey: one large face close-up, then the full body from the front,
 * the side and the back. In the 2026-11-19 A/B the earlier seven-view prompt
 * often drew the wrong number of views or heads (every seed on Krea 2 and Dark
 * Beast, about a third on FLUX 3 Image Klein) and its small faces drifted from
 * the photo; this layout held on every model and seed tried. Video results
 * differed little and by model. Headless bodies were tested and left out.
 * Evidence: sogni-agent-knowledge `conventions/character-sheets-for-video.md`.
 */
export function personaSheetPrompt(brief: PersonaSheetBrief, photoCount: number): string {
  const subject = photoCount >= 2
    ? 'the person from the reference images: Image 1 shows their body and outfit, Image 2 shows their face. Combine them into one person'
    : photoCount === 1
      ? 'the person in the reference image'
      : 'the character described below';
  const likeness = photoCount > 0
    ? 'Keep their exact likeness. Unless the character notes below ask for another style, keep the style of the reference: a photo stays photographic.'
    : '';
  const appearance = clip(brief.appearance, 600);
  const attire = clip(brief.attire, 400);
  const description = clip(brief.description, 800);
  return [
    `Create one character reference sheet of ${subject}.`,
    'Four equal vertical panels side by side on one seamless, flat, medium-grey studio background.',
    'Panel 1 is a large close-up of their head and face, looking straight at the camera with a relaxed neutral expression, mouth closed.',
    'Panels 2, 3 and 4 show them full body from the front, from the side in profile and from the back, standing relaxed with arms at their sides, head to toe with nothing cropped.',
    'Keep the face, age, skin tone, hairstyle, body proportions, markings and outfit identical in every panel.',
    likeness,
    'Soft, even, shadowless studio lighting, sharp natural detail. No text, labels, captions, borders, grid lines or color swatches.',
    appearance ? `Appearance: ${appearance}.` : '',
    attire ? `Outfit: ${attire}.` : '',
    description ? `Character: ${description}.` : '',
  ].filter(Boolean).join(' ');
}

/** The Sogni vision model that looks at a persona before its sheet model is chosen. */
export const PERSONA_SHEET_CONTENT_MODEL = 'qwen3.6-35b-a3b-gguf-iq4xs';
/** Photos the check looks at: the same full-body and face photos a two-photo sheet starts from. */
export const PERSONA_SHEET_CONTENT_PHOTOS = { maxPhotos: 2 } as const;

const PERSONA_SHEET_CONTENT_SYSTEM = [
  'You check a saved character before Sogni draws a character sheet of them. Reply with JSON only.',
  'Set "nude" to true when their usual look, in the photos or in the notes, leaves breasts, nipples,',
  'genitals or buttocks bare, or the notes say they are nude. Revealing outfits, swimwear, lingerie',
  'and a bare male chest are not nude.',
].join(' ');

type PersonaSheetContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } };

/**
 * One vision-model chat request that decides whether a persona is nude, so a
 * nude one starts on a model that keeps them nude. `photos` are JPEG or PNG
 * data URLs no longer than 1024 px on a side, from {@link PERSONA_SHEET_CONTENT_PHOTOS}.
 * Send it with the Sensitive Content Filter off; read the reply with
 * {@link readPersonaSheetContent}.
 */
export function personaSheetContentRequest(
  brief: PersonaSheetBrief & { name?: string },
  photos: readonly string[],
) {
  const notes = [brief.name, brief.description, brief.appearance, brief.attire]
    .map((text) => clip(text, 800))
    .filter(Boolean)
    .join(' ');
  const content: PersonaSheetContentPart[] = [
    ...photos.map((url) => ({ type: 'image_url' as const, image_url: { url } })),
    { type: 'text', text: `Character notes: ${notes || 'none'}` },
  ];
  return {
    model: PERSONA_SHEET_CONTENT_MODEL,
    messages: [
      { role: 'system' as const, content: PERSONA_SHEET_CONTENT_SYSTEM },
      { role: 'user' as const, content },
    ],
    max_tokens: 64,
    temperature: 0,
    think: false,
    response_format: {
      type: 'json_schema' as const,
      json_schema: {
        name: 'persona_sheet_content',
        strict: true,
        schema: {
          type: 'object',
          properties: { nude: { type: 'boolean' } },
          required: ['nude'],
          additionalProperties: false,
        },
      },
    },
  };
}

/** The check's answer: true for a nude persona, false for a dressed one, null when the reply can't be read. */
export function readPersonaSheetContent(reply: string | null | undefined): boolean | null {
  try {
    const nude = (JSON.parse(reply ?? '') as { nude?: unknown }).nude;
    return typeof nude === 'boolean' ? nude : null;
  } catch {
    return null;
  }
}
