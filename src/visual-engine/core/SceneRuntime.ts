import { validateScene } from "./SceneValidator";
import type { SceneValidation } from "./SceneValidator";
import type { VisualSceneSpec } from "./SceneSpec";

/** Parses untrusted model output into a validated, executable-free scene description. */
export function parseVisualScene(raw: string): SceneValidation {
  const cleaned = raw.trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  try {
    return validateScene(JSON.parse(cleaned) as unknown);
  } catch {
    return { ok: false, errors: ["The model did not return valid JSON for a visual scene."] };
  }
}

export function isVisualScene(value: unknown): value is VisualSceneSpec {
  return validateScene(value).ok;
}
