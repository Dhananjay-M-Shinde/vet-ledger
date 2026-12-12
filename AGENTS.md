Always read @docs/SPEC.md before making any change, and follow it exactly.

- Use TypeScript strict mode.
- Store all money as integer rupees (whole rupees only). Never use floats.
- Compute pending amounts; never store them.
- Use UUIDs for ids and soft deletes (deleted flag).
- Local SQLite is the source of truth. Never block the UI on the network.
- Pin Expo SDK and library versions. Do not add libraries I did not ask for.
- Keep each change small and tell me which files you changed.
- If you change the schema, write a migration and update docs/SPEC.md.