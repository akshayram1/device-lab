# Device Lab

Device Lab develops and verifies electronics for a motion-sensing lamp. The reference design includes a sourced parts list, circuit, firmware, and local simulation.

See the [electronics design and verification guide](electronics/README.md) for the wiring, pricing, simulator, and Codex model discovery.

## Run on macOS

Requirements are Node.js, npm, and uv. From the repository directory:

```sh
npm ci
uv sync --python 3.13
npm test
npm start
```

Electron opens the chat-style editor and 3D workbench. A local Python worker builds the lamp with `sand3d` and exports GLB for Three.js. The viewer displays a provisional model while the geometry worker runs and reports worker failures in the UI.

## Try the lamp

- Apply “Make the shade 180 mm wide” or “Use a graphite finish” to change geometry or appearance.
- Apply “Set timeout to 30 seconds,” leave the scene dark, and trigger motion. Advance time twice to see the lamp turn off. Motion again in darkness restarts the timer.
- Run tests to check daylight, the exact timeout, and repeated motion against the behavior model.

## Work with Codex

Open **Open project folder** and open that folder in your existing Codex client. Ask Codex to edit `lamp.project.json`. The app validates and reloads the file when it changes. Editable fields are `shadeMm` (100–240), `heightMm` (140–340), `timeoutSeconds` (5–600), and `finish` (`sand`, `graphite`, or `forest`). The in-app editor handles local commands and the external Codex connection uses the shared file.

The existing workbench preview and the electronics verification tools run independently. The electronics guide documents the circuit and firmware, the remaining bench checks, and the current Codex connection.
