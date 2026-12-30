/**
 * Tool definition for edit_image.
 * Based on workflow_image_edit.mjs and MODELS.imageEdit config.
 */

import type { ToolDefinition } from '../types.js';
import {
  KREA2_LORA_CATALOG_REFERENCE,
  LORA_STACKING_GUIDANCE,
  LORA_STRENGTHS_GUIDANCE,
} from '../../shared/loraGuidance.js';
import { LITERAL_PROMPT_OVERRIDE } from '../../../contracts/promptOverrideMarker.js';
import { REFERENCE_IDENTITY_GUIDANCE } from '../../../contracts/imageIdentity.js';
import { ASPECT_RATIO_DESCRIPTION } from '../../../media/index.js';
import {
  SEEDREAM_5_PRO_UNCENSORED_MODEL_DESCRIPTION,
  SEEDREAM_5_5_UNCENSORED_MODEL_DESCRIPTION,
} from '../../../contracts/toolPromptMarkers.js';

export const definition: ToolDefinition = {
  type: 'function',
  function: {
    name: 'edit_image',
    description:
      'Generate or edit images using reference photos. Supports GPT Image 2 up to 16 images, FLUX 3 Image Klein up to 10, Qwen up to 3, and Krea 2 Edit (V2 Identity/General, Dark Beast Krea 2 Edit V2, and v1.2 Identity Edit) with 1-2. This is the required tool for identity-sensitive edits of a referenced person or character: wardrobe, makeover, pose/repositioning, face/head/body changes, background or lighting changes, character-consistent style transfer, persona scene creation, and non-Pro single-character sheets. Use model="krea-identity-edit-v2" for those by default unless the user explicitly names another model. Use model="krea-general-edit-v2" for general instruction edits (remove, recolor, relight, season, background swap, add objects, sign text, outfits, restyle, flat lays). Krea 2 Identity Edit v1.2 ("krea-identity-edit" / "dark-beast-krea2-identity-edit", 10 steps, refBoost=4) remains an active sibling option — honor explicit v1.2 requests and consider picking or retrying with v1.2 for directional relighting, tighter original framing retention, or Dark Beast object-in-hand and object-removal edits. Keep the primary base/scene image first and an optional person/detail reference second. Use this instead of generate_image whenever uploaded/persona assets must guide the result. Use restore_photo/refine_result/apply_style only for identity-neutral restoration or edits; a portrait follow-up that must preserve likeness stays on edit_image. Exception: explicit Z-image/Z-image Turbo/base Krea 2 Turbo img2img uses generate_image with sourceImageIndex and starting_image_strength. For a reference-guided animated GIF, select gpt-image-2.6-flare unless another compatible 2.6 variant is requested, set outputFormat to gif, and describe the motion. GIF output cannot combine with masks or markup.',
    parameters: {
      type: 'object',
      properties: {
        prompt: {
          type: 'string',
          description: `Model-native instruction describing the requested result using the reference images as guidance. Match the selected model's prompt grammar and the detail the task needs.

${LITERAL_PROMPT_OVERRIDE}

REFERENCE-GUIDED AUTHORING:
- Assign clear roles to the attached images: identity, base scene, pose, outfit, style, environment, or color. State which individual each identity reference depicts; a style or costume donor does not silently become a different person in the result.
- For a bounded edit, describe the requested change and its necessary consequences while keeping genuinely untargeted content stable. For a new composition or creative transformation, describe the intended result and the changes the complete brief implies.
- Follow the selected model's grammar below. Specify the relevant medium, subject treatment, composition, setting and lighting; use a preservation clause only for content that should actually remain fixed.

${REFERENCE_IDENTITY_GUIDANCE}

KREA EDIT (V2 & v1.2): Use model="krea-identity-edit-v2" whenever an edit of a referenced person or character must keep likeness or character identity while changing clothes, hair or makeup, pose or position, face/head/body, background, lighting, or visual style. Infer that semantic intent in any language; never route from keyword or regex matching. Also use "krea-identity-edit-v2" for a single-character sheet in non-Pro mode. This semantic default applies even when the user did not name Krea; an explicitly user-requested model always wins. Use model="krea-general-edit-v2" for general instruction edits (remove, recolor, relight, season, background swap, add objects, sign text, outfits, restyle, flat lays). Use model="dark-beast-krea2-identity-edit-v2" or model="dark-beast-krea2-general-edit-v2" when the user explicitly requests Dark Beast Krea 2 Edit V2 (identity or general), its community/uncensored variant, or dark_beast_krea2_identity_edit_v2 / dark_beast_krea2_general_edit_v2. Krea 2 Identity Edit v1.2 (model="krea-identity-edit" / krea2_identity_edit_v1_2 and model="dark-beast-krea2-identity-edit" / dark_beast_krea2_identity_edit_v1_2; 10 steps, refBoost 4) remains an active sibling model alongside V2 — honor explicit v1.2 requests and consider choosing or retrying with v1.2 when directional relighting, tighter original framing retention, or cleaner Dark Beast object-in-hand and object-removal edits are needed. All Krea 2 edit models require one reference image, accept up to two context images, work best at 512-2048 px, let the model tier and worker choose their current execution defaults (V2 defaults: 8 steps, guidance 1, euler/simple, refBoost 2 for identity / 4 for general; v1.2 defaults: 10 steps, refBoost 4), and do not use negative prompts. Put the primary scene/base image first and the person/detail reference second for scene-plus-person edits; reference them with context_image_0 and context_image_1 when model_ref tokens are needed.

KREA 2 EDIT PROMPTING: Krea performs best with a concise, direct delta instruction rather than a generic 50-200 word expansion. For one reference, state the requested change in 1-4 concrete sentences and name only the details that must remain fixed; avoid restating the entire image or dumping a long facial-feature inventory. For two references, explicitly assign roles in a compact instruction: base scene/image first, person/detail/outfit/pose/style reference second. Use sourceImageIndex to make the base scene the first context image when uploads arrive in another order (-1 = first upload, -2 = second). End with a short preservation clause only when useful. Longer structured prompts remain appropriate for character sheets, grids, editorial layouts, or exact visible text.

CREATIVE TRANSFORMATIONS: Make the requested visual language convincing. Name the artist, franchise, or era when requested and describe its relevant shape language, proportions, materials, color and rendering. Translate the referenced individual's likeness into that design rather than placing an unchanged photographic face on a stylized body. For a photographic makeover, describe the intended styling, lighting and retouching as treatment of that particular individual. Choose composition and visible identity cues together; the brief may imply a new pose, expression, framing or accessory treatment.

FAILURE MODES TO AVOID:
- Face drift: identity source not specified, or style/pose reference overrides the face
- Over-editing: for simple edits, prompt rewrites the entire image instead of describing the delta (creative transformations may intentionally change more)
- Reference confusion: multiple images provided without explicit role mapping

CHARACTER / MASCOT SHEETS: When the user asks for a character sheet, mascot sheet, model sheet, turnaround, expression sheet, or reusable character reference board using uploaded references, create ONE comprehensive professional reference-board image, not separate variations. Map reference roles clearly first (for example: picture 1 = character identity/style reference, picture 2 = logo/brand asset) and keep the character identity consistent across every panel. Include a large hero pose, front / 3/4 / side / back turnaround views, an expression row, action/personality poses, accessories or props, color palette swatches, and compact notes such as personality, fun facts, or brand usage when appropriate. Preserve exact user-provided brand names, slogans, logo text, and requested copy verbatim; incidental tiny notes may be generated by the image model if the user did not provide exact wording. Use clean readable typography.

BATCH VARIATIONS: When numberOfVariations > 1, the prompt describes one output image. Do not mention counts, "versions", "different", or "multiple" in the prompt text unless the user explicitly wants those words visible in the image. Do not describe multiple copies or duplicates of the subject in a single image unless the user asked for a grid, collage, or side-by-side composition. Use Dynamic Prompt syntax to vary one dimension across separate images. For personas: vary scene, activity, expression, or environment; preserve identity. Example: user asks "4 versions at the beach" → numberOfVariations=4, prompt="[persona] at the beach {building a sandcastle|surfing a wave|reading under a palm tree|flying a kite}" — each output is one person doing one activity. For direct edits: vary the approach, e.g., numberOfVariations=3, prompt="make the sky {a vibrant sunset|stormy and dramatic|clear blue}". Preserve any requested orientation, aspect ratio, or exact pixel dimensions across every variation.

SELECTION-GATED IMAGE STAGES: If the user asks for multiple reference-guided image options/takes/versions and says they will pick one before a later dance, animation, or video, this edit_image call is still the first step. Generate the complete image batch now with sourceImageIndex set to the relevant reference, the exact requested count, Dynamic Prompt options for each output, and the final video/image aspect ratio. Do not ask the user to choose before the images exist, and do not call video tools until after the user selects an image.

LINKED VARIANTS: If multiple details must stay paired per output — visual style, identity cues, outfit, label text, symbols, setting, character, prop, location, or before/after keyframe details — use ONE top-level Dynamic Prompt branch with one complete prompt per output. Do NOT use separate Dynamic Prompt groups for details that must stay together; unpaired groups can mix attributes. If the user asks for per-variant facial, identity, or appearance changes, repeat that guidance inside EVERY option while also preserving recognizability. When the user names a subject or character, write that name or stable role inside every Dynamic Prompt option; a shared prefix outside the branch is not enough because each option must stand alone as a complete identity contract.

Each option must be a fully concrete description — name the actual garment or styling, the actual setting, the actual accessories, and the literal text or symbol shown on screen when requested. Never use meta-placeholder phrasing such as "style-specific outfit", "variant-specific background", "include the requested symbol", "include a humorous alternate name", or "bake the name and symbol into the image" — those describe the task instead of the image.

ORIGINAL + VARIANT BATCHES: When one option is a remade/preserved original and the other options are themed variants, the original option still needs a concrete visual contract. Say to preserve the original clothing/wardrobe/outfit and original background/setting, then name any requested added text, label, flag, logo, symbol, or prop for that original option. Do not leave the original option as only "unmodified original person"; it must be as fully specified as every themed option.

NEW SETTING PER OPTION: When the variant theme implies a new place, culture, era, or context, every option must name its own setting (location, props, lighting). Do NOT carry the source background forward, do NOT write "in the same pose and placement as the original photo" without also naming the new background, and do NOT rely on "preserve all unmentioned details" to handle the setting — the new setting IS a mentioned detail.

RECOGNIZABILITY ACROSS VARIANTS: Give each option a clear identity source and a coherent interpretation of that individual within the requested transformation. Choose identifying cues from the actual references that remain meaningful in that option's visual language. Do not repeat a fixed feature inventory across options or treat source observations as requirements to keep every physical trait unchanged.

Correct shape (each option self-contained, concrete, with a fresh setting and a recognizability anchor instead of a strict feature lock):
"{The individual from picture 1 reimagined in [specific requested visual language], wearing [specific garment, color, cut, and material], in [specific NEW setting with props and lighting], bold text at the bottom reads [literal requested text], [specific requested visual symbol] appears as a sign or prop, [concrete translation of the individual's likeness appropriate to this design]|The individual from picture 1 reimagined in [second requested visual language], wearing [second specific garment, color, cut, and material], in [second specific NEW setting with props and lighting], bold text at the bottom reads [second literal requested text], [second requested visual symbol] appears as a sign or prop, [concrete translation of the individual's likeness appropriate to this second design]|...}"

Wrong shape (placeholder labels masquerading as prompts):
"{First variant with variant-specific facial features, placeholder wardrobe, alternate name, and requested symbol baked in|Second variant with different variant-specific facial features, placeholder wardrobe, alternate name, and requested symbol baked in|...}"

Also wrong: attaching an unchanged-feature inventory or a blanket source-pose/background preservation clause to every option when the requested transformation calls for those elements to change.

SCREENPLAY / STORYBOARD BATCHES: For multi-scene story, commercial, or longer-form video keyframes, use one Dynamic Prompt branch with one full scene prompt per option. Recurring characters must keep stable names, clear identity sources when available, and repeated visual anchors appropriate to the story and each scene's design. Carry explicitly fixed character details consistently; changes in costume, pose or artistic treatment do not make a recurring character a different individual. Include screenplay-style speaker tags when dialogue matters, e.g. CHARACTER: "We made it."

COMPOSITE GPT IMAGE 2 STORYBOARD SHEETS: When numberOfVariations=1 and the user asks for one composite video storyboard/keyframe sheet using uploaded or generated references, the prompt must be a compiled storyboard prompt, not a concept summary. Include a SCENES: section with exactly the requested number of concrete entries named SCENE_01, SCENE_02, etc. Every scene entry must include Visual/Action, Camera/Motion, Dialogue/VO (or [no dialogue]), Audio/SFX, and any visible text or reference usage for that scene. Do not provide only the source brief or generic layout instructions; malformed compiled storyboard prompts are blocked by quality audit.`,
        },
        model: {
          type: 'string',
          enum: [
            'gpt-image-2',
            'gpt-image-2.5-sunburst',
            'gpt-image-2.5-flare',
            'gpt-image-2.6-sunburst',
            'gpt-image-2.6-flare',
            'seedream-5-0-pro-uncensored',
            'seedream-5-5-uncensored',
            'seedream-5-5',
            'seedream-5-0-pro',
            'qwen-lightning',
            'qwen',
            'krea-identity-edit',
            'dark-beast-krea2-identity-edit',
            'flux-3-klein',
            'krea-identity-edit-v2',
            'krea-general-edit-v2',
            'dark-beast-krea2-identity-edit-v2',
            'dark-beast-krea2-general-edit-v2',
          ],
          description:
            'Route every edit by what it asks for, judged in any language; an explicitly user-requested model always wins. REQUIRED IDENTITY DEFAULT: set "krea-identity-edit-v2" (Krea 2 Identity Edit V2) whenever an edit of a referenced person or character must keep likeness or character identity while changing clothes, hair or makeup, pose or position, face/head/body, background, lighting, or visual style. Infer that semantic intent in any language; never route from keyword or regex matching. Also use "krea-identity-edit-v2" for a single-character sheet in non-Pro mode. This semantic default applies even when the user did not name Krea; an explicitly user-requested model always wins. GENERAL INSTRUCTION EDITS: use "krea-general-edit-v2" for general instruction edits (remove, recolor, relight, season, background swap, add objects, sign text, outfits, restyle, flat lays). Set "dark-beast-krea2-identity-edit-v2" or "dark-beast-krea2-general-edit-v2" when the user explicitly asks for Dark Beast Krea 2 Edit V2 (identity or general), its uncensored/community variant, or dark_beast_krea2_identity_edit_v2 / dark_beast_krea2_general_edit_v2. Krea 2 Identity Edit v1.2 ("krea-identity-edit" / krea2_identity_edit_v1_2 and "dark-beast-krea2-identity-edit" / dark_beast_krea2_identity_edit_v1_2; 10 steps, refBoost 4) remains an active sibling model — honor explicit v1.2 requests and consider picking or retrying with v1.2 when directional relighting, tighter framing retention, or Dark Beast object-in-hand/object-removal edits work better than V2. Qwen Image Edit ("qwen", "qwen-lightning") is an older model: set it only when the user explicitly names Qwen. Set "gpt-image-2" only when the user explicitly names legacy GPT Image 2 (GPT Image 2, GPT-2, or gpt-image-2), and "gpt-image-2.5-*" only when the user explicitly names GPT Image 2.5; older GPT Image versions are never defaults. A ChatGPT, OpenAI, GPT, or GPT Image edit request that names no version uses "gpt-image-2.6-flare". Set "gpt-image-2.6-sunburst" when precise typography, dense labels, or a professional multi-panel layout is the primary requirement; Pro character sheets use "gpt-image-2.6-sunburst" unless the user names another model. If GPT Image 2.6 Sunburst is unavailable for detail-critical layout work, fall back to "flux-3-klein". All Krea 2 edit models (V2 and v1.2) require at least one reference image, accept up to two context images, and work best at 512-2048px. Set "flux-3-klein" when the user asks for FLUX 3 or FLUX 3 Image Klein; it accepts 1-10 reference images and works at 256-4096px, including 4K. For it, describe the whole result as a full scene caption that folds the requested change into a description of the reference, and refer to references in order (the first image, the second image); guidance is fixed and a negative prompt has no effect, so do not send one. Let the model tier and worker choose their current steps, guidance, sampler, scheduler, grounding, and reference-boost defaults; do not send a negative prompt. Put the base scene/image first and a person/detail reference second. Z-image, Z-image Turbo, and base Krea 2 Turbo are generate_image img2img models, not edit_image selectors. If the user names another edit/image model, honor it. GPT Image always processes input images at high fidelity; do not set input_fidelity. GPT Image 2.6 (latest) and 2.5 each have Sunburst (quality) and Flare (speed) variants: use "gpt-image-2.6-sunburst" / "gpt-image-2.6-flare" by default (and for bare Sunburst/Flare), "gpt-image-2.5-sunburst" / "gpt-image-2.5-flare" only when 2.5 is explicitly named, and "gpt-image-2" only when 2.0 is explicitly named. Both generate and edit. Model choice is independent of rendering quality. ' +
            SEEDREAM_5_PRO_UNCENSORED_MODEL_DESCRIPTION + ' ' + SEEDREAM_5_5_UNCENSORED_MODEL_DESCRIPTION + ' For a reference-guided animated GIF, select gpt-image-2.6-flare unless another compatible 2.6 variant is requested; set outputFormat to gif and describe the motion. Masks and markup cannot combine with GIF.',
        },
        sourceImageIndex: {
          type: 'number',
          description:
            'Index of the primary image to use as the main reference. For follow-up edits when generated image results already exist, use the 0-based generated image result index; for example, editing the latest generated storyboard/image should use that generated result index so the model modifies the existing image instead of redrawing from uploads. When no generated image results exist, use sourceImageIndex=-1 to use the uploaded image references. The primary image and any additional uploaded images are passed as context images to guide generation.',
        },
        sourceImageIndices: {
          type: 'array',
          items: { type: 'number' },
          description:
            'Further images this one edit uses as references, in order after the sourceImageIndex image, when the edit needs particular images rather than the uploads, such as two people from two earlier generated results. Same indices as sourceImageIndex: 0-based for generated results, negative for uploads (-1 = first upload). Every listed image goes into the same edit; it is not one edit per image. When set, the edit uses only the sourceImageIndex image and these, without adding other uploads, and all of them count toward the model\'s reference limit. To edit one image by itself, list only that image.',
        },
        loras: {
          type: 'array',
          minItems: 1,
          maxItems: 8,
          items: { type: 'string', minLength: 1 },
          description: `Ordered LoRA IDs for the edit. Public Krea sliders work with model="krea-identity-edit-v2", model="krea-general-edit-v2", model="dark-beast-krea2-identity-edit-v2", model="dark-beast-krea2-general-edit-v2", model="krea-identity-edit", or model="dark-beast-krea2-identity-edit". Ready personal imports also work on their listed compatible edit models, including Qwen; discover them through authenticated GET /v1/loras/personal/catalog and preserve their exact personal- IDs. GPT Image models do not support LoRAs. Use when the user asks to shift a trait such as age, build, skin, lighting or grain. ${LORA_STACKING_GUIDANCE}

${KREA2_LORA_CATALOG_REFERENCE}`,
        },
        loraStrengths: {
          type: 'array',
          minItems: 1,
          maxItems: 8,
          items: { type: 'number' },
          description: LORA_STRENGTHS_GUIDANCE,
        },
        numberOfVariations: {
          type: 'number',
          description:
            'Number of variations (1-16). Pass the user\'s exact requested count in one call when the outputs can share project settings. "4 variations" → numberOfVariations=4 in a single call. Use the exact requested count for reference-guided images that will feed a later video after the user picks one. Use separate calls only when the user explicitly wants independent projects, isolated approvals, or per-output settings that cannot share one project. For screenplay/storyboard batches, the prompt should contain one Dynamic Prompt branch with one full scene prompt per scene; do not set numberOfVariations=N with only scene 1\'s prompt. Use 1 unless the user explicitly asks for multiple. Default: 1.',
          minimum: 1,
          maximum: 16,
        },
        width: {
          type: 'number',
          description:
            'Output image width in pixels. Defaults to the context image width. Supported bounds depend on the selected edit model: Qwen edit models support 256-2560 on either edge; FLUX 3 Image Klein supports 256-4096 on either edge, including 4K; Krea 2 Edit (V2 Identity/General and v1.2 Identity) and Dark Beast Krea 2 Edit models work best from 512-2048 on either edge; GPT Image 2 supports flexible dimensions up to 3840px on either edge with max 3:1 aspect ratio and a total pixel budget from 655,360 to 8,294,400. Set when the user specifies a width, exact pixel dimensions, or a named resolution (e.g., "1280 wide", "1280x720", "720p", "3840x2160"). If the user gives only one dimension, set only that dimension and preserve/infer the sensible aspect ratio. User-requested dimensions override the default media quality, including Pro. Non-multiple-of-16 values are accepted when in bounds; the renderer snaps to the nearest supported size internally, so do not ask the user to adjust by a few pixels.',
        },
        height: {
          type: 'number',
          description:
            'Output image height in pixels. Defaults to the context image height. Supported bounds depend on the selected edit model: Qwen edit models support 256-2560 on either edge; FLUX 3 Image Klein supports 256-4096 on either edge, including 4K; Krea 2 Edit (V2 Identity/General and v1.2 Identity) and Dark Beast Krea 2 Edit models work best from 512-2048 on either edge; GPT Image 2 supports flexible dimensions up to 3840px on either edge with max 3:1 aspect ratio and a total pixel budget from 655,360 to 8,294,400. Set when the user specifies a height, exact pixel dimensions, or a named resolution (e.g., "720 high", "1280x720", "720p", "2160x3840"). If the user gives only one dimension, set only that dimension and preserve/infer the sensible aspect ratio. User-requested dimensions override the default media quality, including Pro. Non-multiple-of-16 values are accepted when in bounds; the renderer snaps to the nearest supported size internally, so do not ask the user to adjust by a few pixels.',
        },
        aspectRatio: {
          type: 'string',
          description:
            `${ASPECT_RATIO_DESCRIPTION}\n\nSet this whenever the user specifies an image or downstream video orientation/aspect ratio such as 9:16, 16:9, portrait, vertical, landscape, widescreen, TikTok/Reels/Shorts, or exact pixels. This includes selection-gated reference-guided image batches that will feed a later video or dance after the user picks one. For GPT Image 2 exact size requests, preserve exact pixel intent when possible and prefer popular GPT sizes such as 1536x1024, 1024x1536, 2048x1152, 3840x2160, and 2160x3840. Sogni does not expose transparent output for GPT Image 2.0. For transparent assets, select GPT Image 2.5 Sunburst or Flare with gptImageBackground=transparent and PNG or WebP output.`,
        },
        gptImageComplexity: { type: 'string', enum: ['low', 'medium', 'high'], description: 'GPT Image 2.6 planning complexity. Default high. Lower settings can reduce latency for focused work; quality is separate.' },
        gptImageFrameCount: { type: 'integer', minimum: 2, maximum: 16, description: 'GPT Image 2.6 GIF only: number of frames, default 9. Frame dimensions times count must fit the request pixel budget.' },
        gptImageFrameDurationMs: { type: 'integer', minimum: 20, maximum: 2000, description: 'GPT Image 2.6 GIF only: milliseconds per frame, rounded to 10 ms. Default 200.' },
        markup_image_url: { type: 'string', description: 'GPT Image 2.6 edits: annotation layer URL for the FIRST reference, guiding where the prompted change applies. Cannot combine with an edit mask.' },
        gptImageQuality: {
          type: 'string',
          enum: ['low', 'medium', 'high', 'xhigh', 'max'],
          description:
            'Optional GPT Image rendering quality. Only set it when the user explicitly asks for low/fast, medium/balanced, high/final, xhigh/extra high, or max/maximum quality; xhigh and max require GPT Image 2.5 Sunburst or Flare. Provider-chosen (auto) quality is never used. Otherwise omit it and let the host app media quality setting map Fast to low, HQ to medium, and Pro to high. The same quality label does not promise equivalent results across models.',
        },
        mask_image_url: {
          type: 'string',
          description:
            'Optional GPT Image edit mask URL or inline data:image/png;base64 URI. Requires a PNG alpha mask matching the first source reference dimensions; the source itself may be JPEG, PNG or WebP. Transparent mask regions identify edits; opaque regions are preserved as guidance. With multiple references the mask applies only to the first image.',
        },
        gptImageBackground: {
          type: 'string',
          enum: ['auto', 'opaque', 'transparent'],
          description: 'GPT Image background: auto or opaque; transparent is supported by GPT Image 2.5 Sunburst and Flare with PNG or WebP output. JPEG cannot preserve transparency.',
        },
        gptImageOutputCompression: {
          type: 'integer',
          minimum: 0,
          maximum: 100,
          description: 'Optional GPT Image JPEG/WebP output compression, from 0 to 100. Omit for PNG.',
        },
        outputFormat: {
          type: 'string',
          enum: ['png', 'jpg', 'jpeg', 'webp', 'gif'],
          description:
            'Set only when the user explicitly requests a file format. Otherwise leave outputFormat unset. GIF requires GPT Image 2.6 Sunburst or Flare and supports ordered reference images; masks and markup cannot combine with GIF. Hosts should normalize "jpeg" to the Sogni project format "jpg".',
        },
        personaName: {
          type: 'string',
          description:
            'RARE — only set this when the user EXPLICITLY asks for solo images of one specific person ("a portrait of just [name]", "4 solos of [name] alone"). When set, the handler filters context to ONLY that persona\'s reference photo, so any other personas in your prompt will be missing their reference. DEFAULT for multi-persona requests is to OMIT this and put both faces in one combined call. Never set this for "make us as X", "the two of us", "my wife and I", or any phrasing that puts both personas in the same scene — that\'s a single combined call with no personaName.',
        },
      },
      required: ['prompt'],
    },
  },
};
