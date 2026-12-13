# Blender 3D assets

- `runner.glb` is the rigged school runner, with a 24-frame looping run cycle.
- `school_hall.glb` is the repeating locker-lined corridor section.
- `school_props.glb` contains the 6/B coin, locker, cone, bench, overhead hurdle, and classroom door meshes.
- `runner_source.blend` is the editable Blender source scene for the runner.

The GLB files contain their meshes, materials, skeleton, and animation. The browser loads them as assets; it does not build the character from primitive Three.js shapes.

To regenerate the assets with Blender 5.1 or newer:

```powershell
blender --background --python tools/build_3d_assets.py -- assets/models --skip-preview
```
