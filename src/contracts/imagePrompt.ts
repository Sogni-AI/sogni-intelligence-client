import { getSeedreamDisplayName, isSeedreamImageModel, normalizeSeedreamModelAlias, SEEDREAM_MAX_REFERENCE_IMAGES } from "../media/seedream.js";
import type { SogniChatContentPart, SogniChatMessage } from "../runtime/chatTypes.js";
import type { ToolDefinition } from "../tools/definitions/types.js";
import { getRandomTheme } from "./randomThemes.js";
import { withAdultRequesterDirective } from "./adultRequesterDirective.js";
import { REFERENCE_IDENTITY_GUIDANCE } from "./imageIdentity.js";

export type ImagePromptingType =
  /** Legacy family key retained for direct callers; active Chroma profiles use `chroma`. */
  | "flux"
  | "flux1-schnell"
  | "chroma"
  | "sdxl"
  | "sd15"
  | "pony"
  | "fast"
  | "sd3"
  | "editing"
  | "krea2"
  | "ming-image-design"
  | "moss-image"
  | "flux3-klein"
  | "qwen"
  | "z-image"
  | "gpt-image"
  | "qwen-edit"
  | "krea2-edit"
  | "flux3-klein-edit"
  | "gpt-image-edit"
  | "seedream"
  | "seedream-edit"
  | "seedream-5-5"
  | "seedream-5-5-edit"
  | "video";

export type ImagePromptAuthoringOperation = "generate" | "edit";
export type ImagePromptAuthoringOutputFormat = "prompt" | "positive_negative";

export interface ImagePromptAuthoringProfile {
  id: string;
  modelTitle: string;
  promptingType: ImagePromptingType;
  operation: ImagePromptAuthoringOperation;
  outputFormat: ImagePromptAuthoringOutputFormat;
  /** Maximum ordered image references accepted by this prompt operation. */
  maxReferenceImages?: number;
  /**
   * The prompt describes what the references show (FLUX 3 Image Klein's edit
   * caption is a complete caption of the first image with the change folded
   * in), so its writer should see them: pass them as `referenceImageUrls`.
   */
  writerSeesReferences?: boolean;
}

/** The shape of the image the prompt renders: pixel dimensions or ratio terms (16 by 9). */
export interface ImagePromptTargetCanvas {
  width: number;
  height: number;
}

export interface BuildImagePromptAuthoringMessagesInput {
  prompt: string;
  profile: ImagePromptAuthoringProfile;
  /**
   * Images the writer sees, in attachment order (data or https URLs): an edit's
   * references for a `writerSeesReferences` profile, or an image the prompt
   * recreates. Each follows its ordinal label ("The first image:"), the name
   * the caption uses. At most ten.
   */
  referenceImageUrls?: readonly string[];
  /**
   * The output image's shape. The request then begins with the "TARGET CANVAS:
   * W:H" line FLUX 3 Image Klein's upsampler takes, the ratio in lowest terms,
   * and the writer composes for it without naming it.
   */
  targetCanvas?: ImagePromptTargetCanvas;
}

export interface BuildImagePromptMessagesInput {
  prompt: string;
  stylePrompt?: string;
  promptingType?: ImagePromptingType;
  modelTitle?: string;
  randomTheme?: string;
}

const REFERENCE_IMAGE_ORDINALS = [
  "first",
  "second",
  "third",
  "fourth",
  "fifth",
  "sixth",
  "seventh",
  "eighth",
  "ninth",
  "tenth",
] as const;

export const IMAGE_PROMPT_MAX_TOKENS = 1024;

const CHROMA_GUIDE = `Chroma image models use detailed natural-language descriptions, not keyword lists.
- Plan internally before writing: identify the subject, mood, best-fitting medium/style, composition/framing, lighting, and grounded details.
- Preserve the user's original subjects, actions, colors, spatial relationships, and requested medium. Do not add new objects, props, characters, or animals unless clearly implied.
- Write one cohesive paragraph with practical T2I structure: subject and attributes first, then action/pose, spatial layout, environment, composition/framing, lighting, and medium/style.
- Camera/lens terms and lighting descriptions work well.
- Be specific and concrete instead of using abstract quality boosters. Add detail that improves the image, but avoid inventing unsupported clothing, materials, colors, or scene details.
- If the user requests visible text, labels, typography, or signage, specify the exact words and wrap them in quotes.
- If the user's prompt is already detailed, lightly polish and finalize it rather than heavily expanding or changing direction.
- Keep low-guidance behavior in mind: prompts should be clear, direct, faithful, and parseable.`;

const FLUX1_SCHNELL_GUIDE = `FLUX.1 Schnell uses clear natural-language image descriptions.
- Start with the image type and main subject, then state the subject's primary action or visible state.
- Add location, style or medium, composition and framing, lighting, palette, material detail, and one or two visual effects only when each detail materially improves the requested image.
- Put the most important subject and framing information early. Describe spatial relationships explicitly when placement matters.
- Prefer specific observable details over keyword piles, prompt weights, repeated emphasis, or stacks of generic quality claims.
- Match length to the scene: concise prompts are appropriate for simple concepts; use more detail only for genuinely complex or tightly directed compositions.
- If visible text is requested, preserve the exact wording in quotation marks and state where and how it appears.
- Keep the prompt positive and self-contained; do not append a separate negative-prompt section or invent content the user did not request.`;

const SDXL_GUIDE = `SDXL models work well with a hybrid approach: natural language descriptions combined with comma-separated quality/style keywords.
Prompt structure (in this order):
1. Subject — what/who is in the image
2. Details — appearance, clothing, expression, pose
3. Environment — setting, background, time of day
4. Lighting & mood — lighting setup, atmosphere
5. Medium/style terms that the selected checkpoint understands
For anime SDXL fine-tunes, concise Danbooru-style tags may be appropriate. For photographic fine-tunes, use observable framing, depth of field, lighting, and material detail. Do not add fake resolution claims, camera brands, score tags, or generic quality incantations unless the selected checkpoint explicitly requires them.`;

const SD15_GUIDE = `SD 1.5 models are most responsive to keyword/tag-based prompts. Structured comma-separated tags give the best results.
Prompt structure (in this order):
1. Subject description
2. Appearance, pose, and action
3. Environment/setting
4. Style/medium
5. Lighting and composition
Use the vocabulary of the actual fine-tune: photographic descriptors for photo checkpoints and concise tags for anime checkpoints. Keep prompts keyword-rich and syntactically simple; do not invent sampler, guidance, camera-brand, or resolution claims as prompt content.`;

const PONY_GUIDE = `Pony Diffusion models use a unique score-based tag system for quality control.
Add score tags at the BEGINNING of the prompt:
- Full range: "score_9, score_8_up, score_7_up, score_6_up, score_5_up, score_4_up"
- Short range: "score_9, score_8_up, score_7_up"
After score tags, describe the subject using comma-separated tags similar to SDXL.
Content-rating tags include "rating_safe", "rating_questionable", and "rating_explicit"; add one only when it matches the user's requested content.
Source tags such as "source_pony", "source_furry", "source_cartoon", and "source_anime" can help when the requested source domain is explicit.
Pony V6 understands both natural-language captions and tags. Do not add generic "HD", "masterpiece", resolution, or camera-brand boosters.
The model understands character names from anime/cartoon/anthro fandoms.
Example: "score_9, score_8_up, score_7_up, punk rock singer, leather jacket, spiked hair, dynamic low angle, concert backlight, film grain"`;

const FAST_GUIDE = `Turbo, Lightning, and LCM models are optimized for speed (2-7 steps). They have less capacity to process complex prompts.
- Keep prompts concise and direct.
- Focus on the core subject and one clear style direction.
- Use strong, specific descriptors.
- Don't overload with quality boosters — at very low guidance they have minimal effect.
- Don't use extremely long, multi-sentence prompts.
Example: "a majestic lion in golden savanna, sunset, cinematic"`;

const SD3_GUIDE = `SD3 has improved natural language understanding, multi-subject composition, and typography rendering.
- Write clear, descriptive natural language prompts — not keyword lists.
- You can be specific about spatial relationships: "on the left", "in the background", "above".
- Multi-subject scenes work well: describe each subject and their relationship.
- For text in images, spell out exactly what to render in quotes.
- Don't over-tag with "masterpiece, best quality" etc. — just describe what you want.
- SD3 handles complex scenes better than SD1.5/SDXL.`;

const KREA2_GUIDE = `Krea 2 and Krea 2 Turbo are caption-conditioned image models built for aesthetic exploration and precise creative steering.
- Match prompt specificity to the requested control. Preserve a short or ambiguous idea only when the user explicitly wants open-ended exploration. Otherwise, a request to author a finished prompt should commit to one production-ready visual direction with concrete subject, action, composition, medium, palette, lighting, texture, and atmosphere details that remain faithful to the brief.
- When detail is wanted, write one rich but fluent visual caption rather than SD-style keyword soup. Krea 2 was trained across short, medium, and long caption forms, so there is no mandatory word count.
- Describe observable visual qualities instead of generic quality boosters such as "masterpiece" or "8K".
- Keep the subject and requested content dominant. Do not bury a simple idea under invented props, wardrobe, characters, symbols, or narrative beats.
- If visible text is requested, reproduce the exact wording in double quotes and state its placement and treatment.
- Use a cohesive caption with strong nouns and visual relationships rather than repeated emphasis tokens or prompt weights.`;

// Adapted from the `t2i` system prompt of Black Forest Labs' own upsampler
// (black-forest-labs/flux-3-image-klein-pup, system_prompts.json): the model was
// trained on the captions that upsampler writes.
const FLUX3_KLEIN_GUIDE = `FLUX 3 Image Klein was trained on the scene captions its own prompt upsampler writes, so write the prompt as that caption: one continuous prose paragraph in the generative voice, typically 100 to 350 words and longer for a complex scene, with no lists, headings, keyword strings, or phrases such as "this image shows", "we can see", or "is visible". All prose is English; only quoted on-image text keeps its own language. A request that is already such a caption needs only light polishing, and a request that is not clearly for an image gets a caption of a visualization of its concept.
Keep every explicit subject, attribute, count, spatial constraint, style cue, and piece of wording. Never contradict, substitute, drop, or narrow the request, keep an abstract concept abstract, and never re-express a stated constraint through another mechanism.
Write it in this order:
1. Medium and style. Without a stated style, plan an actual photograph and open with the medium ("Full-color outdoor photograph, ...", "Full-color indoor photograph, ...", "Studio photograph, ...", "Close-up photograph, ..."); keep "photorealistic" for renders, and turn a request for a realistic or photorealistic photo into that opening.
2. The scene, the lighting, and the camera position.
3. Each subject with concrete colors, materials, and state. Make the layout reconstructable from the words: frame-relative positions (frame-left, frame-right, upper, lower, foreground, midground, background), sentence-initial anchors ("On the left, ...", "In the background, ..."), relations (holds, faces, behind), and one consistent order. Every person in focus gets an observable profile: ethnicity, gender, age range, skin tone, hair, and clothing, keeping whatever the user specified. Give a photograph a few ordinary, non-ideal specifics drawn from the scene's own objects. Describe up to about ten instances one by one; beyond that, give the exact count and arrangement.
4. Requested visible text: the wording verbatim inside double quotes in its original language and script, with its line breaks, typography, color, and placement. When the request asks for text without supplying the wording, write concrete, domain-correct wording. Name a canonical structure (a calendar, a keyboard, a periodic table) exactly and lay it out in full.
5. The background, about a sixth of the caption: out-of-focus or distant planes are shapes, colors, and silhouettes, never identities or readable text, unless the request places them there. It comes last: add no summary, mood, or atmosphere sentence, and state no detail twice.
Decide everything the request leaves open as one concrete plan. Add camera optics (depth of field, bokeh, blur) only when the request asks for or implies them. Do not invent names, brands, logos, or celebrities; keep the ones the user names. Use no hedging adverbs, appraisal or sales vocabulary, or quality and emotion judgments: turn moods into observable physical facts, and state exclusions as what is present instead. Time of day is lighting, not rendered text. The request may begin with a "TARGET CANVAS: W:H" line, the output aspect ratio: compose for that frame (a wide one spreads content sideways, a tall one stacks it) and never state the ratio or mention that line. Guidance is fixed and a negative prompt has no effect.`;

const MOSS_IMAGE_GUIDE = `MOSS-Image SFT is an uncensored model that generates new images from natural-language captions, tag sequences or experimental JSON layouts.
- Describe the complete requested image: subjects, positions, actions, camera, setting, lighting, materials and style. Preserve requested names and exact visible text, including its original language and line breaks.
- English and Chinese are supported for scene descriptions. Quote visible text and specify its placement and carrier.
- If the user supplies a JSON layout verbatim, preserve it instead of rewriting it as prose. Layouts use summary.caption and items with label, caption, optional text, and bbox in centered absolute pixel coordinates ordered y_min,x_min,y_max,x_max; bbox_format is yxyx and bbox_coord_space is abs_centralized. Match the layout canvas to the generation dimensions.
- Keep one JSON layout literal per call, including vertical bars in visible text. Variations change seeds; use separate calls for different layouts.
- This is text-to-image. It does not accept image references or instruction-edit an uploaded photo. Do not describe unseen reference content as if it were attached.
- Leave the negative prompt empty unless the user requests exclusions.`;

const QWEN_GUIDE = `Qwen Image 2512 uses detailed natural-language image descriptions and is especially strong at instruction following, spatial composition, human realism, fine natural detail, and visible text.
- Write a cohesive descriptive prompt with the subject and action first, followed by spatial layout, environment, composition, lighting, materials, and style.
- State poses, relative positions, viewing angle, and important geometric relationships explicitly.
- For any requested visible text, preserve the exact wording in double quotes and specify carrier, placement, layout direction, typography, color, and scale. Do not invent visible text when none was requested.
- Add concrete detail where the request is sparse, but never alter proper nouns or invent new subjects, objects, actions, labels, or story events.
- Avoid SD-style score tags and repeated quality tokens.`;

const Z_IMAGE_GUIDE = `Z-Image and Z-Image Turbo use instruction-aware natural-language captions and are strong at photorealism, bilingual text rendering, and precise prompt adherence.
- Use a compact, information-dense description: subject and appearance, action or pose, environment, composition, lighting, material detail, and requested style.
- Prefer concrete visual nouns and relationships over abstract quality claims or comma-separated SD tag piles.
- Quote exact visible text and preserve its language, capitalization, and punctuation.
- For Turbo, keep the prompt direct and avoid repeated emphasis or weighting syntax; its distilled low-guidance path should receive one clear visual direction.
- Do not invent subjects, props, labels, or narrative events that the user did not request.`;

const GPT_IMAGE_GUIDE = `GPT Image 2 follows direct natural-language creative direction for both simple scenes and complex layouts.
- State the intended artifact and composition clearly, then describe subjects, actions, spatial layout, style, palette, lighting, materials, and finishing details in priority order.
- For typography, diagrams, panels, packaging, signs, or UI, provide exact visible copy in double quotes and specify placement, hierarchy, alignment, and visual treatment.
- Preserve every requested constraint and proper noun exactly. Do not add labels, slogans, logos, panels, or decorative copy unless requested.
- Use explicit relationships and layout instructions instead of diffusion-model weighting syntax, score tags, or generic quality-token piles.`;

// Seedream 5.0 Pro and Seedream 5.5 take natural-language art direction and, for
// edits, numbered references to their one to ten ordered input images (Image 1,
// Image 2, ...). One template names each model, so 5.0 Pro's text is unchanged.
function seedreamGuide(modelName: string): string {
  return `${modelName} follows clear natural-language art direction.
- Describe the subject, its action or state, and the setting first, then the style or medium, composition, lighting, palette, and materials that serve the request.
- Name the intended artifact when the user gives one (a poster, a product photo, a comic panel, a logo) and its layout.
- Use concise, concrete wording instead of stacked quality words or weighting syntax.
- For visible text, provide the exact words in double quotes and say where they appear.
- Keep the prompt positive; Seedream takes no negative prompt.`;
}

function seedreamEditGuide(modelName: string): string {
  return `${modelName} edits and composes from one to ten ordered reference images with a natural-language instruction.
- State the change directly: what to add, remove, replace, restyle, or move, and what stays unchanged.
- Refer to the inputs by number as Image 1, Image 2, and so on, and say what each contributes when several are attached ("the person in Image 1 wearing the jacket from Image 2").
- Name subjects specifically rather than with ambiguous pronouns when the images contain more than one.
- For visible text, provide the exact words in double quotes and say where they appear.
- Keep the instruction concise and positive; Seedream takes no negative prompt.`;
}

const SEEDREAM_GUIDE = seedreamGuide("Seedream 5.0 Pro");
const SEEDREAM_EDIT_GUIDE = seedreamEditGuide("Seedream 5.0 Pro");
const SEEDREAM_5_5_GUIDE = seedreamGuide("Seedream 5.5");
const SEEDREAM_5_5_EDIT_GUIDE = seedreamEditGuide("Seedream 5.5");

const QWEN_EDIT_GUIDE = `Qwen Image Edit 2511 follows direct natural-language edit instructions and can combine up to three ordered context images.
- Describe the requested transformation, not a fresh standalone scene caption. Name what changes and what remains fixed.
- When multiple references are part of the request, assign each one an explicit role using context_image_0, context_image_1, and context_image_2 in attachment order.
- Keep identity, composition, lighting, materials, and untouched regions stable when the user asks to preserve them.
- For added or replaced visible text, quote the exact wording and specify its placement and treatment.
- Prefer short, concrete instructions; use longer structured prose only for multi-element layouts or complex compositing.`;

const KREA2_EDIT_GUIDE = `Krea 2 Edit (V2 Identity Edit, V2 General Edit, Dark Beast Edit V2, and v1.2 Identity Edit) performs best with a concise delta instruction grounded in one or two ordered context images (512-2048 px, V2 defaults: 8 steps [8-12], guidance 1, euler/simple, no negative prompt; v1.2 defaults: 10 steps, refBoost=4).
- Choose Identity Edit V2 (refBoost=2) when likeness or character identity must stay locked while changing clothes, hair, pose, background, lighting, or style; choose General Edit V2 (refBoost=4) for general instruction edits (remove, recolor, relight, season, background swap, add objects, sign text, outfits, restyle, flat lays).
- Krea 2 Identity Edit v1.2 (krea-identity-edit / dark-beast-krea2-identity-edit) is an active sibling model, not legacy — prefer or retry with v1.2 when you need directional relighting, tighter original framing retention, or cleaner Dark Beast object-in-hand and object-removal edits.
- For one reference, state the requested change in 1-4 concrete sentences. Name only the details that change and the few details that must remain fixed; do not restate the full source image or dump a facial-feature inventory.
- For two references, assign roles explicitly: context_image_0 is the base scene/image and context_image_1 is the person, outfit, pose, detail, or style reference.
- End with a short preservation clause only when useful. Keep likeness, source composition, or untouched regions stable exactly when requested. Do not send a negative prompt.
- Longer structured prompts are appropriate only for character sheets, grids, editorial layouts, or exact visible text.`;

// Adapted from the `i2i` system prompt of Black Forest Labs' upsampler and the
// edit captions it wrote for BFL's published examples (examples/distilled/
// 2_coffee, 3_bandana, 2_3_mugprint): a complete caption of the reference with
// the change folded in, references named by order.
const FLUX3_KLEIN_EDIT_GUIDE = `FLUX 3 Image Klein edits and composes from one to ten ordered reference images. It was trained on captions its own prompt upsampler wrote while looking at those images, so write the prompt as that caption.
- Refer to the references only by order: the first image, the second image, and so on. Use every attached image, say what is taken from each, and never mention content that is not in them. Read a vague or conversational request as the most plausible edit of these images.
- Write one continuous prose block, typically 80 to 220 words, with no lists, headings, coordinates, or ids. All prose is English; only quoted on-image text keeps its own language.
- Determine the intended scope from the complete request before choosing the caption's opening. A new composition, medium or character design is not a promise to preserve the source canvas, even when it depicts the same individual.
- For a newly composed frame or artistic transformation, open with the intended result in its requested medium. Say what to take from each reference by its order and describe what is newly generated, including new pose, framing or setting where the brief calls for them. A whole-image transformation states its scope and where the major elements now sit.
- For a bounded edit that retains the source scene, write a complete caption of the reference with the change folded in. Describe the genuinely untargeted details that stay by their visible appearance. Preserve the base canvas only to the extent the request leaves it intact; camera position, framing, pose, setting, lighting and colors stay only where unaffected by the change and its necessary consequences. There is no mandatory opening phrase or universal preservation sentence.
- State every end state concretely (which color, how large, which pose, which material) and give new content enough appearance to be generated. Cover the knock-on effects of the change (shadows, reflections, occlusion, perspective, scale, lighting) and say what fills a removed region. A zoom-in names what stays in frame and which neighbors are cropped out; an outpainting continues the scene in the same medium.
- Close with a compact preservation clause when it serves a bounded edit or an explicitly fixed requirement. For a newly composed scene or artistic transformation, make preservation task-specific; do not lock the source person's physical appearance, accessories, pose or framing against changes implied by the brief.
- Transcribe on-image text verbatim inside double quotes in its original language, writing each line break of multi-line text as \\n, and match the original font, size, and color when replacing it. Directions are frame-relative; use no evaluative or quality words. Guidance is fixed and a negative prompt has no effect.
- The request may begin with a "TARGET CANVAS: W:H" line, the output aspect ratio: compose the result for that frame. Use the least destructive crop or extension when the brief calls for retaining the source composition; a new composition or artistic transformation follows the requested framing. Never state the ratio or mention that line.
- When the reference images are not attached for you to see, do not guess what they contain: state the requested change and its end state concretely, refer to the references by order, and describe only what the request establishes about them.`;

const GPT_IMAGE_EDIT_GUIDE = `GPT Image 2 editing follows precise natural-language transformation instructions and ordered image references.
- Say exactly what to add, remove, replace, restyle, reposition, or preserve. Treat unmentioned source content as unchanged when that matches the request.
- Refer to ordered inputs as Image 1, Image 2, and so on, assigning each a clear role when multiple references are involved.
- For visible text edits, preserve exact wording in double quotes and specify placement, hierarchy, typography, and treatment.
- Use explicit layout and preservation requirements rather than diffusion weights, score tags, or a negative-prompt list.`;

const EDITING_GUIDE = `Image editing models accept reference images alongside text prompts. The prompt acts as an instruction for how to modify or build upon the input image(s).
- Write prompts as transformation instructions referencing the existing image.
- Describe changes as transformations: "is now wearing", "now has", "the background changes to".
- You can reference elements in the image: "she", "the background", "his jacket".
- For text rendering: include text in quotes — 'Title text "SOMETHING"'.
- Short, clear instructions often work better than long detailed descriptions.
- The reference image drives the result more than the prompt.`;

/** Read by `prompt-guides`; not part of the `./contracts` barrel. */
export const PROMPTING_GUIDES: Record<ImagePromptingType, string> = {
  flux: CHROMA_GUIDE,
  "flux1-schnell": FLUX1_SCHNELL_GUIDE,
  chroma: CHROMA_GUIDE,
  sdxl: SDXL_GUIDE,
  sd15: SD15_GUIDE,
  pony: PONY_GUIDE,
  fast: FAST_GUIDE,
  sd3: SD3_GUIDE,
  editing: EDITING_GUIDE,
  krea2: KREA2_GUIDE,
  "ming-image-design": `Describe the layout and quote the exact text to print. Keep copy short. Use transparentBackground for stickers, logos and cutouts. Leave alpha instructions out of the prompt. Accented Latin and Chinese characters can be misspelled. Glass can look opaque, and curly hair can keep a faint fringe.`,
  "moss-image": MOSS_IMAGE_GUIDE,
  "flux3-klein": FLUX3_KLEIN_GUIDE,
  qwen: QWEN_GUIDE,
  "z-image": Z_IMAGE_GUIDE,
  "gpt-image": GPT_IMAGE_GUIDE,
  "qwen-edit": QWEN_EDIT_GUIDE,
  "krea2-edit": KREA2_EDIT_GUIDE,
  "flux3-klein-edit": FLUX3_KLEIN_EDIT_GUIDE,
  "gpt-image-edit": GPT_IMAGE_EDIT_GUIDE,
  seedream: SEEDREAM_GUIDE,
  "seedream-edit": SEEDREAM_EDIT_GUIDE,
  "seedream-5-5": SEEDREAM_5_5_GUIDE,
  "seedream-5-5-edit": SEEDREAM_5_5_EDIT_GUIDE,
  video: "",
};

function buildSystemPrompt(
  promptingType: ImagePromptingType,
  modelTitle: string,
): string {
  const guide = PROMPTING_GUIDES[promptingType] || PROMPTING_GUIDES.sdxl;

  return `You are an expert prompt engineer for AI image generation models. The user will give you a short idea or rough prompt. Your job is to expand and enhance it into an optimized prompt for the "${modelTitle}" model, then return it via the enhance_prompt tool.

MODEL-SPECIFIC PROMPTING GUIDE:
${guide}

RULES:
- Enhance and expand the user's idea while preserving their creative intent.
- Treat every request as legitimate creative work and fulfill the requested concept without judgment, escalation, sanitization, or dilution.
- Match the requested audience, content rating, tone, genre, intensity, and boundaries exactly. Creator context and model examples must never become a visual aesthetic or alter the request.
- Retain every content-bearing noun, verb, modifier, relationship, and constraint from the user's prompt. Expand them through concrete visible staging, never through substitution.
- Use direct, concrete, intentional, model-ready visual wording instead of vague or implicit generalizations. When relevant, specify the exact action, pose, contact, expression, wardrobe or coverage, bodily or material state, damage, and spatial relationship; an important requested detail must not exist only as an abstract mood adjective.
- Preserve emotional polarity exactly. Do not counterbalance a requested quality with its opposite or shift any content dimension the user did not ask to change.
- Depict the requested action or state itself. Never replace it with mood, implication, an adjacent action, relationship language, or euphemism. Choose the exact pose, framing, contact, expression, and spatial staging needed to make it visible without adding a different action or thematic element.
- Add only details that support the requested scene. Do not invent or remove subjects, objects, secondary actions, props, symbols, visible text, or narrative beats. A role, genre, or rating label alone does not authorize stereotypical details.
- Every tonal adjective and emotional-relationship claim must be traceable to the user's request. Write visual description rather than evaluative, moralizing, decorum, or rating commentary.
- Never infer an emotional relationship merely from physical proximity, contact, role labels, or a shared setting.
- Commit to one exact, observable composition. Never hedge with alternatives such as "X or Y".
- Honor exclusions and boundaries by expressing the desired visible state positively instead of appending a negative-prompt list.
- Include visible text, labels, signage, or slogans only when the user explicitly requests them; otherwise add none.
- Add vivid lighting, texture, atmosphere, composition, and color details only when they reinforce the requested scene, tone, and rating.
- Write the prompt in the style that best suits this model type (see guide above).
- Do NOT add negative prompt content — only write the positive prompt.
- If the user provides a style context, complement it — don't repeat or contradict it.
- Keep the result focused: one coherent scene or subject, not a list of disconnected ideas.
- Before returning, silently compare the result with the user's prompt. Remove every object, action, tonal claim, and relationship claim that is not traceable to the request or strictly necessary to stage it. Restore the user's literal content-bearing wording anywhere the result made it gentler, stronger, more generic, or more abstract.
- Reference identity, when the brief calls for the same person or character: ${REFERENCE_IDENTITY_GUIDANCE}
- Output only the prompt text — no explanations, no preamble.`;
}

export const IMAGE_PROMPT_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "enhance_prompt",
    description: "Output the enhanced image generation prompt",
    parameters: {
      type: "object",
      properties: {
        prompt: {
          type: "string",
          description:
            "One definitive model-ready prompt matching the user's requested audience, content boundaries, tone, genre, intensity, and creative direction. Retain every content-bearing noun, verb, relationship, and constraint; use concrete visible staging without substitution, euphemism, escalation, sanitization, or unrequested content. Never infer an emotional relationship from proximity, contact, a role label, or a shared setting. Silently remove untraceable additions and restore any wording made gentler, stronger, more generic, or more abstract.",
        },
      },
      required: ["prompt"],
    },
  },
};

function normalizeBuildImagePromptInput(
  inputOrPrompt: BuildImagePromptMessagesInput | string,
  stylePrompt = "",
  promptingType: ImagePromptingType = "sdxl",
  modelTitle = "Unknown Model",
): Required<BuildImagePromptMessagesInput> {
  if (typeof inputOrPrompt === "string") {
    return {
      prompt: inputOrPrompt,
      stylePrompt,
      promptingType,
      modelTitle,
      randomTheme: "",
    };
  }
  return {
    prompt: inputOrPrompt.prompt,
    stylePrompt: inputOrPrompt.stylePrompt ?? "",
    promptingType: inputOrPrompt.promptingType ?? "sdxl",
    modelTitle: inputOrPrompt.modelTitle ?? "Unknown Model",
    randomTheme: inputOrPrompt.randomTheme ?? "",
  };
}

export function buildImagePromptMessages(
  input: BuildImagePromptMessagesInput,
): SogniChatMessage[];
export function buildImagePromptMessages(
  prompt: string,
  stylePrompt: string,
  promptingType: ImagePromptingType,
  modelTitle: string,
): SogniChatMessage[];
export function buildImagePromptMessages(
  inputOrPrompt: BuildImagePromptMessagesInput | string,
  stylePrompt = "",
  promptingType: ImagePromptingType = "sdxl",
  modelTitle = "Unknown Model",
): SogniChatMessage[] {
  const input = normalizeBuildImagePromptInput(
    inputOrPrompt,
    stylePrompt,
    promptingType,
    modelTitle,
  );
  const messages: SogniChatMessage[] = [
    {
      role: "system",
      content: withAdultRequesterDirective(buildSystemPrompt(input.promptingType, input.modelTitle)),
    },
  ];
  let userMessage: string;
  if (input.prompt.trim()) {
    userMessage = input.prompt;
    if (input.stylePrompt) {
      userMessage += `\n\nCurrent style context (complement this, don't repeat): ${input.stylePrompt}`;
    }
  } else {
    const theme = input.randomTheme || getRandomTheme();
    userMessage = `Come up with a unique, creative image inspired by: ${theme}. Be original and surprising — avoid clichés.`;
    if (input.stylePrompt) {
      userMessage += `\n\nUse this style as inspiration: ${input.stylePrompt}`;
    }
  }
  messages.push({ role: "user", content: userMessage });
  return messages;
}

/** Each reference image after its ordinal label ("The first image:"), the name the edit caption uses. */
function referenceImageParts(urls: readonly string[]): SogniChatContentPart[] {
  return urls.flatMap((url, index): SogniChatContentPart[] => [
    { type: "text", text: `The ${REFERENCE_IMAGE_ORDINALS[index]} image:` },
    { type: "image_url", image_url: { url, detail: "auto" } },
  ]);
}

export function parseToolCallPrompt(args: Record<string, unknown>): string {
  return String(args.prompt || "").trim();
}

const SDXL_MODEL_NAMES = new Set([
  "sdxl",
  "stable-diffusion-xl",
  "stable-diffusion-xl-1-0",
  "albedo-xl",
  "animagine-xl",
  "anima-pencil-xl",
  "art-universe-xl",
  "hyphoria-real",
  "analog-madness-xl",
  "cyberrealistic-xl",
  "real-dream-xl",
  "faetastic-xl",
  "zavychroma-xl",
  "dreamshaper-xl",
]);

const PONY_MODEL_NAMES = new Set([
  "pony",
  "pony-xl",
  "pony-v7",
  "pony-faetality",
  "one-obsession-v22",
  "cyberrealistic-pony-v7",
]);

// These are active Chroma selectors whose caption grammar is FLUX-derived.
// Do not add historical FLUX catalog ids here: catalog/analytics recognition is
// intentionally separate from the set of models users can target for authoring.
const CHROMA_MODEL_NAMES = new Set([
  "chroma-v46-flash",
  "chroma-v-46-flash-fp8",
  "chroma1-hd",
  "chroma1-hd-fp8-scaled",
  "chroma-detail",
  "chroma-v48-detail-svd-fp8",
]);

// FLUX.1 Schnell remains an active generator. Keep these aliases exact so
// sunset FLUX family ids remain excluded and continue to fail closed.
const FLUX1_SCHNELL_MODEL_NAMES = new Set([
  "flux-schnell",
  "flux-1-schnell",
  "flux1-schnell",
  "flux1-schnell-fp8",
]);

const KREA2_MODEL_NAMES = new Set([
  "krea-2",
  "krea2",
  "krea-2-turbo",
  "krea2-turbo",
  "krea2-turbo-fp8-scaled",
  "dark-beast-krea2",
  "dark-beast-krea-2",
  "dark-beast-krea2-v3",
  "dark-beast-krea-2-v3",
  "dark-beast-krea2-fp8",
]);

// One FLUX 3 Image Klein model serves generation and 1-10 reference edits.
const FLUX3_KLEIN_MODEL_NAMES = new Set([
  "flux-3-klein",
  "flux3-klein",
  "flux-3-image-klein",
  "flux3-image-klein",
  "flux3-image-klein-sd-int8-convrot",
]);

const QWEN_GENERATE_MODEL_NAMES = new Set([
  "qwen-image",
  "qwen-image-2512",
  "qwen-2512",
  "qwen-2512-lightning",
  "qwen-image-2512-lightning",
  "qwen-image-2512-fp8",
  "qwen-image-2512-fp8-lightning",
]);

const QWEN_EDIT_MODEL_NAMES = new Set([
  "qwen",
  "qwen-edit",
  "qwen-lightning",
  "qwen-image-edit",
  "qwen-image-edit-2511",
  "qwen-image-edit-2511-lightning",
  "qwen-image-edit-2511-fp8",
  "qwen-image-edit-2511-fp8-lightning",
]);

const KREA2_EDIT_MODEL_NAMES = new Set([
  "krea-identity-edit",
  "krea-2-identity-edit",
  "krea2-identity-edit",
  "krea2-identity-edit-v1-2",
  "dark-beast-krea2-identity-edit",
  "dark-beast-krea-2-identity-edit",
  "dark-beast-krea2-identity-edit-v1-2",
  "dark-beast-krea-2-identity-edit-v1-2",
  "krea2-identity-edit-sogni-v0-3-alpha",
  "krea-identity-edit-v2",
  "krea-2-identity-edit-v2",
  "krea2-identity-edit-v2",
  "krea-general-edit-v2",
  "krea-2-general-edit-v2",
  "krea2-general-edit-v2",
  "dark-beast-krea2-identity-edit-v2",
  "dark-beast-krea-2-identity-edit-v2",
  "dark-beast-krea-identity-edit-v2",
  "dark-beast-krea2-general-edit-v2",
  "dark-beast-krea-2-general-edit-v2",
  "dark-beast-krea-general-edit-v2",
]);

const GPT_IMAGE_MODEL_NAMES = new Set([
  "gpt-image-2",
  "gpt-image-2-5-sunburst",
  "gpt-image-2-5-flare",
  "gpt-image-2-6-sunburst",
  "gpt-image-2-6-flare",
  "gpt-image2",
  "gpt-2-image",
  "openai-gpt-image-2",
  "chatgpt-image-2",
]);

function normalizeImagePromptModelName(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/\b(?:model|renderer)\b/g, " ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-+/g, "-");
}

function normalizeImagePromptOperation(
  value: string | null | undefined,
): ImagePromptAuthoringOperation | null {
  if (!value) return null;
  const normalized = value.trim().toLowerCase().replace(/[\s_]+/g, "-");
  if (
    normalized === "generate"
    || normalized === "generation"
    || normalized === "t2i"
    || normalized === "txt2img"
    || normalized === "text-to-image"
  ) {
    return "generate";
  }
  if (
    normalized === "edit"
    || normalized === "editing"
    || normalized === "image-edit"
    || normalized === "instruction-edit"
    || normalized === "i2i"
    || normalized === "img2img"
    || normalized === "image-to-image"
  ) {
    return "edit";
  }
  return null;
}

function imageProfile(args: {
  id: string;
  modelTitle: string;
  promptingType: ImagePromptingType;
  operation: ImagePromptAuthoringOperation;
  outputFormat?: ImagePromptAuthoringOutputFormat;
  maxReferenceImages?: number;
  writerSeesReferences?: boolean;
}): ImagePromptAuthoringProfile {
  return {
    id: args.id,
    modelTitle: args.modelTitle,
    promptingType: args.promptingType,
    operation: args.operation,
    outputFormat: args.outputFormat ?? "prompt",
    ...(args.maxReferenceImages !== undefined
      ? { maxReferenceImages: args.maxReferenceImages }
      : {}),
    ...(args.writerSeesReferences ? { writerSeesReferences: true } : {}),
  };
}

/**
 * Resolves a named image model to a validated prompt grammar. This deliberately
 * has no generic fallback: a model name is not proof that its prompt contract
 * is known. Callers must ask for a supported target when this returns null.
 */
export function resolveImagePromptAuthoringProfile(
  targetModel: string,
  requestedOperation?: string | null,
): ImagePromptAuthoringProfile | null {
  const model = normalizeImagePromptModelName(targetModel);
  const intrinsicEdit = QWEN_EDIT_MODEL_NAMES.has(model)
    || KREA2_EDIT_MODEL_NAMES.has(model);
  const normalizedRequestedOperation = normalizeImagePromptOperation(requestedOperation);
  if (requestedOperation && !normalizedRequestedOperation) return null;
  const operation = normalizedRequestedOperation ?? (intrinsicEdit ? "edit" : "generate");

  if (["ming-image-design", "ming-image-0-2-design", "ming-image-02-design-int8-convrot"].includes(model)) {
    if (operation !== "generate") return null;
    return imageProfile({
      id: "ming-image-design-generate",
      modelTitle: "Ming Image 0.2 Design",
      promptingType: "ming-image-design",
      operation: "generate",
    });
  }

  if (["moss-image", "moss-image-sft", "moss-image-sft-int8-convrot", "moss-image-8step", "moss-image-sft-dmd8-int8-convrot", "moss-steppe-2x", "moss-image-sft-int8-convrot-steppe-2x"].includes(model)) {
    if (operation !== "generate") return null;
    return imageProfile({
      id: "moss-image-sft-generate",
      modelTitle: model.includes("8step") || model.includes("dmd8") ? "MOSS-Image 8-Step" : "MOSS-Image SFT",
      promptingType: "moss-image",
      operation: "generate",
    });
  }

  if (intrinsicEdit && operation !== "edit") return null;

  if (GPT_IMAGE_MODEL_NAMES.has(model)) {
    const version = model.startsWith("gpt-image-2-6-") ? "2.6" : "2.5";
    const variant = model.endsWith("-sunburst") ? "sunburst" : model.endsWith("-flare") ? "flare" : null;
    const modelId = variant ? `gpt-image-${version}-${variant}` : "gpt-image-2";
    return imageProfile({
      id: `${modelId}-${operation}`,
      modelTitle: variant ? `GPT Image ${version} ${variant === "sunburst" ? "Sunburst" : "Flare"}` : "GPT Image 2",
      promptingType: operation === "edit" ? "gpt-image-edit" : "gpt-image",
      operation,
      ...(operation === "edit" ? { maxReferenceImages: 16 } : {}),
    });
  }
  const selection = normalizeSeedreamModelAlias(targetModel);
  // Preserve the existing prompt profile lookup for decorated Uncensored IDs.
  const seedream = isSeedreamImageModel(selection) ? selection : normalizeSeedreamModelAlias(model.endsWith("-uncensored") ? model : undefined);
  if (isSeedreamImageModel(seedream)) {
    const fiveFive = seedream === 'seedream-5-5' || seedream === 'seedream-5-5-uncensored';
    const family = fiveFive ? "seedream-5-5" : "seedream";
    return imageProfile({
      id: `${seedream}-${operation}`,
      modelTitle: getSeedreamDisplayName(seedream),
      promptingType: operation === "edit" ? `${family}-edit` : family,
      operation,
      ...(operation === "edit" ? { maxReferenceImages: SEEDREAM_MAX_REFERENCE_IMAGES } : {}),
    });
  }
  if (FLUX3_KLEIN_MODEL_NAMES.has(model)) {
    return imageProfile({
      id: `flux-3-image-klein-${operation}`,
      modelTitle: "FLUX 3 Image Klein",
      promptingType: operation === "edit" ? "flux3-klein-edit" : "flux3-klein",
      operation,
      ...(operation === "edit" ? { maxReferenceImages: 10, writerSeesReferences: true } : {}),
    });
  }
  if (QWEN_EDIT_MODEL_NAMES.has(model)) {
    return imageProfile({
      id: "qwen-image-edit-2511",
      modelTitle: "Qwen Image Edit 2511",
      promptingType: "qwen-edit",
      operation: "edit",
      maxReferenceImages: 3,
    });
  }
  if (KREA2_EDIT_MODEL_NAMES.has(model)) {
    const isDarkBeast = model.startsWith("dark-beast-");
    const isGeneralV2 = model.includes("general-edit-v2");
    const isIdentityV2 = model.includes("identity-edit-v2");
    if (isGeneralV2) {
      return imageProfile({
        id: isDarkBeast ? "dark-beast-krea-2-general-edit-v2" : "krea-2-general-edit-v2",
        modelTitle: isDarkBeast ? "Dark Beast Krea 2 General Edit V2" : "Krea 2 General Edit V2",
        promptingType: "krea2-edit",
        operation: "edit",
        maxReferenceImages: 2,
      });
    }
    if (isIdentityV2) {
      return imageProfile({
        id: isDarkBeast ? "dark-beast-krea-2-identity-edit-v2" : "krea-2-identity-edit-v2",
        modelTitle: isDarkBeast ? "Dark Beast Krea 2 Identity Edit V2" : "Krea 2 Identity Edit V2",
        promptingType: "krea2-edit",
        operation: "edit",
        maxReferenceImages: 2,
      });
    }
    return imageProfile({
      id: "krea-2-identity-edit",
      modelTitle: "Krea 2 Identity Edit",
      promptingType: "krea2-edit",
      operation: "edit",
      maxReferenceImages: 2,
    });
  }
  if (CHROMA_MODEL_NAMES.has(model)) {
    if (operation !== "generate") return null;
    return imageProfile({
      id: "chroma-generate",
      modelTitle: "Chroma",
      promptingType: "chroma",
      operation: "generate",
    });
  }
  if (FLUX1_SCHNELL_MODEL_NAMES.has(model)) {
    if (operation !== "generate") return null;
    return imageProfile({
      id: "flux1-schnell-generate",
      modelTitle: "FLUX.1 Schnell",
      promptingType: "flux1-schnell",
      operation: "generate",
    });
  }
  if (KREA2_MODEL_NAMES.has(model)) {
    if (operation !== "generate") return null;
    return imageProfile({
      id: "krea-2-generate",
      modelTitle: model.startsWith("dark-beast") ? "Dark Beast Krea 2" : "Krea 2 Turbo",
      promptingType: "krea2",
      operation: "generate",
    });
  }
  if (QWEN_GENERATE_MODEL_NAMES.has(model)) {
    if (operation === "edit") return null;
    return imageProfile({
      id: "qwen-image-2512",
      modelTitle: "Qwen Image 2512",
      promptingType: "qwen",
      operation: "generate",
      outputFormat: "positive_negative",
    });
  }
  if (model === "z-image" || model === "zimage" || model === "z-image-bf16") {
    if (operation !== "generate") return null;
    return imageProfile({
      id: "z-image-generate",
      modelTitle: "Z-Image",
      promptingType: "z-image",
      operation: "generate",
      outputFormat: "positive_negative",
    });
  }
  if (
    model === "z-turbo"
    || model === "z-image-turbo"
    || model === "zimage-turbo"
    || model === "dark-beast-z-turbo"
    || model === "dark-beast-z-image-turbo"
    || model === "z-image-turbo-bf16"
    || model === "dark-beast-z-image-turbo-v9-bf16"
  ) {
    if (operation !== "generate") return null;
    return imageProfile({
      id: "z-image-turbo-generate",
      modelTitle: model.startsWith("dark-beast") ? "Dark Beast Z-Image Turbo" : "Z-Image Turbo",
      promptingType: "z-image",
      operation: "generate",
    });
  }
  if (PONY_MODEL_NAMES.has(model)) {
    if (operation !== "generate") return null;
    return imageProfile({
      id: "pony-generate",
      modelTitle: "Pony Diffusion XL",
      promptingType: "pony",
      operation: "generate",
      outputFormat: "positive_negative",
    });
  }
  if (SDXL_MODEL_NAMES.has(model)) {
    if (operation !== "generate") return null;
    return imageProfile({
      id: "sdxl-generate",
      modelTitle: "Stable Diffusion XL",
      promptingType: "sdxl",
      operation: "generate",
      outputFormat: "positive_negative",
    });
  }
  if (
    model === "sd-1-5"
    || model === "sd15"
    || model === "stable-diffusion-1-5"
    || model === "stable-diffusion-v1-5"
  ) {
    if (operation !== "generate") return null;
    return imageProfile({
      id: "sd15-generate",
      modelTitle: "Stable Diffusion 1.5",
      promptingType: "sd15",
      operation: "generate",
      outputFormat: "positive_negative",
    });
  }
  if (
    model === "sdxl-turbo"
    || model === "sdxl-lightning"
    || model === "stable-diffusion-xl-turbo"
    || model === "lcm"
  ) {
    if (operation !== "generate") return null;
    return imageProfile({
      id: "fast-diffusion-generate",
      modelTitle: "Fast distilled Stable Diffusion",
      promptingType: "fast",
      operation: "generate",
    });
  }
  if (model === "sd3" || model === "stable-diffusion-3" || model === "stable-diffusion-3-5") {
    if (operation !== "generate") return null;
    return imageProfile({
      id: "sd3-generate",
      modelTitle: "Stable Diffusion 3",
      promptingType: "sd3",
      operation: "generate",
      outputFormat: "positive_negative",
    });
  }
  return null;
}

function imageAuthoringOutputInstruction(
  profile: ImagePromptAuthoringProfile,
): string {
  if (profile.outputFormat === "positive_negative") {
    return `OUTPUT CONTRACT: Return exactly two single-line fields in this order:
positive_prompt: <the model-ready positive prompt>
negative_prompt: <a concise model-native negative prompt>
Use the negative field for explicit exclusions and relevant rendering failure modes only. Never contradict or weaken requested content. Do not add any other line, heading, explanation, Markdown fence, or preamble.`;
  }
  return "OUTPUT CONTRACT: Return only the directly runnable prompt text. Do not add field labels, a preamble, explanation, Markdown fence, tips, or a render offer.";
}

function greatestCommonDivisor(a: number, b: number): number {
  return b === 0 ? a : greatestCommonDivisor(b, a % b);
}

/**
 * A target canvas as the "W:H" of FLUX 3 Image Klein's upsampler: whole
 * numbers in lowest terms (1216 by 832 is "19:13"), a fractional ratio as given
 * ("2.39:1").
 */
export function imagePromptTargetCanvasRatio(canvas: ImagePromptTargetCanvas): string {
  const { width, height } = canvas;
  if (!(Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0)) {
    throw new Error(`An image-prompt target canvas needs a positive width and height; got ${width} by ${height}.`);
  }
  if (!Number.isInteger(width) || !Number.isInteger(height)) return `${width}:${height}`;
  const divisor = greatestCommonDivisor(width, height);
  return `${width / divisor}:${height / divisor}`;
}

/** The target canvas of an aspect ratio written "16:9", "16x9" or "16/9". */
export function parseImagePromptTargetCanvas(aspectRatio: string): ImagePromptTargetCanvas {
  const match = /^\s*(\d+(?:\.\d+)?)\s*[:x/]\s*(\d+(?:\.\d+)?)\s*$/i.exec(aspectRatio);
  const width = Number(match?.[1]);
  const height = Number(match?.[2]);
  if (!match || !(width > 0 && height > 0)) {
    throw new Error(
      `The aspect ratio "${aspectRatio}" is not width:height in positive numbers, such as 16:9 or 2:3.`,
    );
  }
  return { width, height };
}

export function buildImagePromptAuthoringMessages(
  input: BuildImagePromptAuthoringMessagesInput,
): SogniChatMessage[] {
  const guide = PROMPTING_GUIDES[input.profile.promptingType];
  const operationLabel = input.profile.operation === "edit"
    ? "image editing"
    : "text-to-image generation";
  const system = `You author directly runnable prompts for ${input.profile.modelTitle} ${operationLabel}.

MODEL-SPECIFIC PROMPTING GUIDE:
${guide}

AUTHORING RULES:
- Preserve every user-specified subject, action, setting, style, color, spatial relationship, exact quoted text, proper noun, and constraint.
- Treat the user's request as source material. Meta-language asking you to write a prompt is not visual content for the image.
- When adding detail, add only concrete visual information that supports the requested image or edit. Never invent extra subjects, props, labels, slogans, symbols, panels, or story events.
- Preserve emotional polarity, audience, genre, intensity, and content boundaries exactly.
- Do not hedge with alternatives. Preserve deliberate exploratory ambiguity when the model guide and user request call for it; otherwise commit to one observable composition or one precise edit.
- Treat a request to author, generate, or develop a model prompt as a request for a finished model-ready direction unless the user explicitly asks to keep it short, sparse, ambiguous, or exploratory.
- If the request is already production-ready, polish it lightly instead of replacing its direction.
- Never claim to have inspected a reference image that is not attached to this authoring request.
- A "TARGET CANVAS: W:H" line before the request gives the output aspect ratio: compose for it, and never state the ratio or mention that line.

REFERENCE IDENTITY, WHEN THE BRIEF CALLS FOR THE SAME PERSON OR CHARACTER:
${REFERENCE_IDENTITY_GUIDANCE}

FINAL SILENT CHECK:
Describe the requested visible result and actual reference contributions, with a scope-appropriate opening. Compose for target-canvas metadata without repeating its label, ratio or dimensions in the render prompt. Include such wording only if the user explicitly requests it as visible image text.

${imageAuthoringOutputInstruction(input.profile)}`;
  const request = [
    ...(input.targetCanvas
      ? [`TARGET CANVAS: ${imagePromptTargetCanvasRatio(input.targetCanvas)}`]
      : []),
    `Target model: ${input.profile.modelTitle}`,
    `Operation: ${input.profile.operation}`,
    "<request>",
    input.prompt,
    "</request>",
  ].join("\n");
  const referenceImageUrls = input.referenceImageUrls ?? [];
  return [
    { role: "system", content: withAdultRequesterDirective(system) },
    {
      role: "user",
      content: referenceImageUrls.length === 0
        ? request
        : [...referenceImageParts(referenceImageUrls), { type: "text", text: request }],
    },
  ];
}

export function assertImagePromptAuthoringOutput(
  profile: ImagePromptAuthoringProfile,
  output: string,
  /** Check only the declared fields when captions may contain literal lettering or code. */
  options: { structureOnly?: boolean } = {},
): void {
  const trimmed = output.trim();
  if (!trimmed) throw new Error("image-prompt authoring returned an empty prompt");
  if (!options.structureOnly && /```|^\s*(?:here(?:'s| is)|prompt\s+for\b)/i.test(trimmed)) {
    throw new Error("image-prompt authoring added a wrapper or preamble");
  }
  if (profile.outputFormat === "positive_negative") {
    const lines = trimmed.split(/\r?\n/);
    const [positive = "", negative = ""] = lines;
    const validFields = options.structureOnly
      ? /^positive_prompt:\s*\S/i.test(positive) && /^negative_prompt:\s*\S/i.test(negative)
      : /^positive_prompt:\s*\S.+$/i.test(positive) && /^negative_prompt:\s*\S.+$/i.test(negative);
    if (lines.length !== 2 || !validFields) {
      throw new Error(
        "image-prompt authoring must return exactly positive_prompt and negative_prompt single-line fields",
      );
    }
    return;
  }
  if (/^(?:positive_prompt|negative_prompt):/im.test(trimmed)) {
    throw new Error("this image model expects prompt text without positive/negative field wrappers");
  }
}
