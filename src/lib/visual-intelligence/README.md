# TraceX Universal Visual Intelligence

This folder defines the safe, declarative contract between local AI planning and the browser visual runtime.

## Design principles

- Ollama plans scenes; it does not execute code.
- AI output is JSON conforming to `SceneSpec`, never arbitrary JavaScript, JSX, HTML, URLs, or imported modules.
- `validateSceneSpec` rejects unknown primitives, invalid references, non-finite numbers, oversized timelines and unsafe values before rendering.
- Dedicated deterministic renderers own the actual mathematics and simulation. A language model must not invent computed graph values.
- Unsupported scene families must produce an honest fallback or a request for clarification, never a misleading generic animation.
- Every scene is local-first and should work without a paid inference API.

## Initial contract

A scene contains:
- allow-listed visual objects (2D/3D/circuit primitives);
- time-based property tracks with keyframes;
- bounded student-adjustable parameters;
- named, allow-listed plot models or bounded explicit sample arrays;
- teaching beats that synchronize narration, focus and equations;
- explicit renderer capabilities.

## Planned renderer milestones

1. SceneSpec parser, validator and fixtures.
2. Timeline playback engine (play, pause, seek, speed, loop).
3. SVG/Canvas 2D renderer and dynamic plot renderer.
4. Three.js renderer with lazy-loaded React Three Fiber.
5. Validated domain solvers: circuits, mechanics, waves, electromagnetics, chemistry and mathematics.
6. Classroom integration: attach a validated scene to a lesson step and synchronize voice/board focus.
7. Offline capability detection, low-memory fallback and automated visual/regression tests.

## Security

Never use `eval`, `new Function`, dynamic imports from model output, arbitrary iframe URLs or model-provided scripts. Keep rendering code under application control. Validate every model-produced scene on the server/client boundary and enforce resource limits.
