# Brand Style Guide

## 1. Brand idea

Focus Flow is a calm, practical organiser that helps people make room for school and work without making the interface feel crowded. The product should feel capable and human, with clear actions and low-friction organization.

## 2. Logo and naming

- Product name: **Focus Flow** (two words, title case).
- Compact mark: **FF** inside a small rounded square.
- Use the green mark with light text on the light theme. Keep enough contrast in both themes.
- Do not stretch, recolor arbitrarily, or use the mark without the product name where the identity is not already clear.

## 3. Visual system

### Color tokens

| Token / use | Light theme | Dark theme |
| --- | --- | --- |
| Main page background | `#f8f7f2` | `#171d18` |
| Main text | `#20221f` | `#e8ebe2` |
| Muted text | `#74766d` | `#b2b9ad` |
| Brand green | `#41644e` token; primary action `#45634e` | `#a4bd9b` token |
| Dividers | `#e8e7df` | `#343d34` |
| Main surface | warm white `#fffefa` | deep green-gray `#222b23` |
| Error | pale warm red with dark red text | dark red-brown with pale red text |
| Success | pale sage with dark green text | deep sage with pale green text |

Use green for primary actions and selected states. Keep work-specific accents muted brown. Reserve red for destructive actions and errors. Avoid adding bright colors without a clear semantic role.

### Typography

- UI text: `DM Sans`, then system sans-serif fallbacks.
- Editorial headings: Georgia or a compatible serif fallback.
- Use small uppercase, letter-spaced kicker labels sparingly for section context.
- Keep body copy short, readable, and high contrast; avoid using tiny text for required instructions.

### Shape and spacing

- Use rounded cards and controls with consistent 7–14 px corner radii.
- Use thin neutral borders and subtle shadows. Avoid heavy gradients or decorative effects that compete with content.
- Align controls and labels. Use generous whitespace around headings and between sections.
- On narrow screens, stack columns and keep touch controls easy to reach.

## 4. Component conventions

- Primary action: dark green filled button with a concise verb (“Save profile”, “Create workspace”).
- Secondary action: light/transparent bordered button for optional or navigation actions.
- Destructive action: restrained red treatment plus a confirmation dialog that explains what will be deleted.
- Tabs: clear selected-state fill and border; use actual tab semantics where appropriate.
- Forms: every input has a visible label; validation messages appear near the related form and use alert/status semantics.
- Cards: use a clear title, one sentence of supporting copy, and a visible action where needed.
- Loading states should say what is happening (“Saving…”, “Creating…”); disable duplicate submits while pending.

## 5. Voice and writing

- Be clear, warm, and direct. Use familiar words and short sentences.
- Put the action first. Use sentence case in buttons and headings, except compact kicker labels.
- Explain an error with the cause and next useful step when known.
- Avoid shame or pressure. Prefer “Your notes will appear here” over language that blames the user.
- Be specific about AI: state when content is sent to an external provider, and do not describe generated work as verified or guaranteed correct.
- Use “School Mode” and “Work Mode” as product labels; use “workspace” for a named collection.

## 6. Accessibility

- Maintain WCAG AA contrast for text and controls, including both themes.
- Support keyboard navigation and visible focus rings.
- Use semantic headings, landmarks, buttons, links, labels, and status/alert roles.
- Do not use color alone to communicate priority, selection, completion, or errors.
- Provide accessible names for icon-only actions. Honor reduced-motion preferences for any future animations.
- Ensure responsive layouts do not require horizontal scrolling for ordinary forms or settings.

## 7. Do / avoid

| Do | Avoid |
| --- | --- |
| Use the established green and warm neutral palette. | Adding unrelated accent palettes to feature areas. |
| Make labels and actions concrete. | Vague button labels such as “Go” or “Do it”. |
| Keep content calm and scannable. | Dense dashboards, excessive badges, or decorative noise. |
| Show the actual AI/data behavior and limits. | Promising accuracy or live search when the provider did not return sources. |
| Keep interaction states consistent across pages. | Inventing a new control style for each feature. |

