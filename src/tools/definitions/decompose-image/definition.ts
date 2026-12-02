import type { ToolDefinition } from '../types.js';

export const definition: ToolDefinition = {
  "type": "function",
  "function": {
    "name": "decompose_image",
    "description": "Split one finished design, poster or character illustration into a reconstructed composite and ordered, editable transparent PNG layers.",
    "parameters": {
      "type": "object",
      "properties": {
        "sourceImageIndex": {
          "type": "integer",
          "description": "Original source: negative indices select uploads (-1 is the first), non-negative indices select generated images. Omit to use the latest image."
        },
        "source_image_url": {
          "type": "string",
          "description": "REST alternative: retrievable original image URL."
        },
        "model": {
          "type": "string",
          "enum": [
            "ming-image-design-layer"
          ]
        },
        "mode": {
          "type": "string",
          "enum": [
            "general",
            "rigging",
            "boxes"
          ],
          "description": "Rigging and boxes require an ordered part list."
        },
        "bucket": {
          "type": "integer",
          "enum": [
            512,
            1024
          ],
          "description": "Working resolution bucket. Availability depends on the quoted layer count."
        },
        "layerCount": {
          "type": "integer",
          "minimum": 1,
          "description": "Number of editable PNG layers. If a list is present its length must match."
        },
        "layers": {
          "type": "array",
          "minItems": 1,
          "description": "Front to back, with the background last. In boxes mode every foreground part has an increasing xyxy box on a 0–999 grid.",
          "items": {
            "type": "object",
            "properties": {
              "description": {
                "type": "string",
                "minLength": 1
              },
              "name": {
                "type": "string"
              },
              "box": {
                "type": "array",
                "minItems": 4,
                "maxItems": 4,
                "items": {
                  "type": "integer",
                  "minimum": 0,
                  "maximum": 999
                }
              }
            },
            "required": [
              "description"
            ],
            "additionalProperties": false
          }
        }
      },
      "additionalProperties": false,
      "required": [],
      "not": {
        "required": [
          "sourceImageIndex",
          "source_image_url"
        ]
      },
      "if": {
        "properties": {
          "mode": {
            "enum": [
              "rigging",
              "boxes"
            ]
          }
        },
        "required": [
          "mode"
        ]
      },
      "then": {
        "required": [
          "layers"
        ]
      }
    }
  }
};

/** The model emits the same fields. Cross-field constraints are checked by the hosted validator
 * and SDK before execution, since llama.cpp's grammar cannot encode JSON Schema negation. */
const parameters = definition.function.parameters!;
export const modelDefinition: ToolDefinition = {
  ...definition, function: { ...definition.function, parameters: {
    type: 'object', properties: parameters.properties, required: [], additionalProperties: false,
  } },
};
