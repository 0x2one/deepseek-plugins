# Compaction threshold

Sets the auto-compaction trigger of DSH's four built-in agent modes without
copying any preset plugin list.

DSH mounts `@deepseek-ai/dsh-compaction-basic` once per agent preset, and a
patch that targets a preset row replaces that row's whole `config.plugins`
list. This bundle avoids that copy: its Host half walks the live Loader, finds
each `preset-*` row, and adds only `thresholdRatio` to the `compaction-basic`
row inside the preset's `compaction` group.

## Use

Open **Plugins**, open this bundle's page, and edit the four percentages in
**Auto-compaction threshold**. Saving writes this plugin's own row config
(through the configuration editor, so it survives restarts) and pushes the new
ratios into the live presets. Existing sessions keep the composition they
started with; new sessions use the saved ratios.

The default is 50% for every mode. The effective trigger is
`floor(min(window × ratio, window − output reserve − 65536))`, so a mode whose
model has a small window may still compact earlier than the ratio asks.

## Notes

- The ratios are this plugin's config; the preset rows are never rewritten on disk.
- Disabling the bundle removes the ratios; presets fall back to their shipped 80%.
- The Host half also rewrites the ratios after a profile configuration reload,
  because that reload restores the preset rows from their bundle patches.
- `<DSH_HOME>/cache/compaction-threshold.json` records the last apply result.
