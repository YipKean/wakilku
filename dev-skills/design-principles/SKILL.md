---
name: design-principles
description: Design, implement, or review task-focused web interfaces using the Daily review and Transaction review prototypes' approach to hierarchy, responsive data layouts, reusable components, and purposeful motion. Apply when asked to carry this design philosophy forward or when working on this dashboard's frontend.
---

# Design principles

Make frequent work easy to scan, operate, and resume. Give the data the most space and contrast. Let controls explain what can happen next, and let motion show what just changed.

Written for General Data Dashboard's Daily review and Transaction review prototypes. In any other project, follow its own design guidance and tokens; take decisions from here, never colors or pixel values.

## Start with the work

1. Name the user's primary action and the information they need to complete it. Put those in the first scan. Place preferences and advanced actions beside the work they affect, behind a labeled disclosure when secondary.
2. Read the project's design guidance and inspect an adjacent screen at its normal and narrowest supported widths. Reuse its semantic tokens and interaction patterns. If you cannot render the screen, read its markup and styles and say the check was not visual. In General Data Dashboard, use [Prototype patterns](references/prototype-patterns.md) to locate the live examples and their code.
3. Choose one surface hierarchy. Use the workspace as quiet context, records on the clearest surface, muted text for supporting facts, and accent for actionable or selected states. Pair status color with a short label. Keep loading, empty, error, disabled, and saved states distinguishable in text.
4. Group by alignment and consistent spacing. Use smaller gaps within related controls, larger gaps between tasks, and thin rules between dense records. Reserve space for changing labels, counts, and controls. Fill the available space before truncating: show as many items as fit and fold the rest only when space runs out. Check long content and narrow containers before tuning decorative details.
5. Change the layout with the task. Use columns when users compare records and labeled stacks when they inspect one at a time. Preserve reading and focus order. Give wide tables and field strips their own scroll region. Keep the page and dialog usable when labels wrap and the virtual keyboard is open.

## Decide whether to animate

Ask these questions for each proposed movement.

| Question | Decision |
| --- | --- |
| Can motion help here? What state change, destination, or cause does it explain? | If the state is already clear and the effect adds delay or distraction, use a direct state change. |
| If motion helps, which part should move? | Reveal an inline panel from its trigger, enter a menu from its anchor, slide a drawer along its edge, and let dragged content follow the input. Keep adjacent content stable unless making room is the interaction. |
| Which duration and easing feel right under real use? | Start from the nearest existing pattern. Ease out an arrival, use a short ease-in exit when leaving an anchor, and consider ease-in-out for reversible travel between two visible positions. Use a damped spring when release velocity and a physical snap matter. When reusing motion from another component, compare its distances and sizes with the source and bound stretch and overshoot to the new geometry. Judge the beginning and settle by interacting, including reversal. |
| Can the person act again during the movement? | Check rapid toggles, focus changes, Escape, drag cancellation, and resize. Reverse from the current position. Keep modal focus and scroll lock through an animated exit, then restore focus to its opener. |
| What changes under reduced motion? | Remove travel, rotation, stagger, and animated reflow. Use an immediate state or a short fade. Keep the same actions, labels, focus behavior, and direct manipulation. |

Use CSS transitions or keyframes for known states. Prefer transform and opacity for movement without reflow. A measured grid or width transition can be appropriate when revealing actual content or a label. Bound it locally and verify surrounding positions. Use a gesture engine for tracking and velocity only when the interaction needs it.

## Build and review components

- Put the component's visual states, interaction, focus styles, and motion beside its markup. Accept content and callbacks from the caller. Keep data mutations, persistence, and coordination across sibling controls with the owning feature.
- Choose native button, disclosure, and dialog semantics where they fit. Give icon-only controls a useful accessible name. Show the same preview on keyboard-visible focus as on hover, with direct touch activation. A selected control with no action of its own can open its editor in place, keeping its role and selected state until the edit starts. Give primary touch targets at least 44px, even in dense layouts.
- Keep a closing panel mounted for a reversible transition when needed. Make its controls inert while closed. Keep keyboard navigation and overlays within the current dialog's focus and stacking boundary.
- Verify the actual screen at a wide and narrow width, plus the breakpoint or container edge that changes behavior. Exercise mouse, keyboard, touch, and reduced motion where relevant. Check no page overflow, legible labels, visible focus, return focus, and a stable layout during motion. Judge motion from captured frames at the shortest and longest travel, slowing the clock when the page is hidden, not from position numbers. Report each check you could not run. For reviews, name the affected task and observable issue before proposing a change, and change code only when asked.
- Update the project's design record when an interaction pattern changes. Update the prototype reference when its examples or values move. Do not edit this skill during project work; propose a recurring decision to the user.
