# Experience and visual design

## Principles

1. **The map is the product.** Navigation and evidence surround it without competing with it.
2. **Progressive disclosure.** Start with architecture; reveal packages, modules, symbols, and source as users zoom or ask.
3. **Evidence over decoration.** Color encodes stable categories or confidence, not arbitrary novelty.
4. **Stay oriented.** Breadcrumbs, minimap, selection, hierarchy, and back/forward state preserve context.
5. **Truthful uncertainty.** Verified, inferred, unresolved, filtered, and unavailable data must look distinct.

## Information architecture

- Top bar: repository/branch context, analysis state, local-privacy state, global actions.
- Left rail: search, primary views, filters, language/framework summary, diagnostics.
- Center: pannable architecture canvas with layout and view controls.
- Right inspector: selected node/edge metadata, source evidence, incoming/outgoing relationships, actions.

## Visual language

Use a neutral near-black canvas, quiet borders, and limited semantic accents: purple for applications, cyan for packages, green for modules/success, amber for inference/warnings, and red only for errors/cycles. Typography uses a legible sans face for UI and monospace for paths, identifiers, and evidence.

## Interaction requirements

- Search filters or focuses without destroying the current graph state.
- Selecting a node updates the inspector and URL-addressable view state.
- Edge selection explains relationship type, confidence, and all evidence locations.
- Keyboard users can reach search, view controls, nodes, inspector, and source actions with visible focus.
- Reduced-motion preference disables animated edges and nonessential transitions.
- Empty, loading, partial, error, canceled, and limit-reached states include a concrete next action.

## Responsive behavior

At desktop widths, use three panes. Below 980px, the inspector becomes a drawer. Below 680px, navigation and inspector become modal sheets while the map retains the full viewport. Touch targets should be at least 40px even when dense desktop controls are smaller.

## Implemented experience

The landing page uses the InsideRepo indigo accent (`#818CF8`), the “See beyond the code.” tagline, honest installation/privacy copy, and a preview explicitly labeled as a bundled demo. It accepts absolute local paths and public GitHub repository URLs.

The live workspace uses React Flow and ELK layered layout around a central graph. The left explorer provides file, module, language, and indexed symbol search with keyboard navigation. The right inspector exposes source, symbols, evidence, confidence, dependencies, dependents, impact paths, related tests, and static call paths. Graph modes are capability-gated from real analysis results and include impact highlighting, call paths, an onboarding guide, and Git revision comparison. Potentially affected nodes, related tests, path nodes, and added, removed, or changed comparison nodes carry both color and a text label. Large projections are capped by detail level, with the limit shown in the canvas. Export actions write the current filtered view.

Dark and light themes meet automated WCAG AA checks. Desktop panes are keyboard-resizable; narrow layouts start with the explorer and inspector closed and open them as overlays on demand so the map retains the viewport.
