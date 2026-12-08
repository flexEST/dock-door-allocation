# Dock Door Allocation

Turn a list of fixed truck appointments into a dock assignment. A flexible shipment can move to a plain door so a refrigerated shipment can use the only cold-capable door. The output shows conflicts and missing equipment for each unscheduled truck.

Requires Node.js 20+; no installation or service. Run:

    node dock.mjs demo.json
    node --test test.mjs

The demo puts the dry shipment on B and the cold shipment on A, then uses B again exactly at its turnaround boundary. It flags a competing cold shipment and an equipment requirement no door meets.

**Inputs.** `doors` has 1–10 records with a unique `id`, array of case-sensitive `equipment` tags, and integer `turnaround` minutes. `visits` has up to 80 records with unique `id`, integer `start` and `end` minutes on a common relative timeline (0 to 10,080, start < end), `requires` tags, and optional integer `priority` (0–1,000). IDs/tags are 1–64 ASCII letters, digits, periods, underscores or hyphens, starting with a letter or digit. A visit holds its door until end plus turnaround; another truck may start at that exact release time. Convert timestamps to a common time base first; the tool does not choose appointment times, model personnel or shared equipment, or interpret time zones.

Search first maximizes assigned visits, then their summed priority; ties use stable traversal independent of input ordering. Branch-and-bound can be expensive: optional `searchLimit` caps expanded states (default 200,000, max 1,000,000). If reached, `optimal: false` explicitly means the output is a feasible best-so-far plan, not a guarantee. Conflicts list blockers in that plan, not proof that every possible plan blocks the visit. Successful scheduling analysis exits 0 even with unscheduled trucks; malformed input exits 1.
