# Anti-Loop, Theming & Performance Patterns
> Invariants in Svelte 5 reactivity, GPU-accelerated styling and xterm memory ceiling

## 1. Anti-Loop Reactive Invariant (Svelte 5)
- Rule: Never modify DOM node properties captured via `bind:this` inside reactive `$:` or `$effect` blocks
- Reason: Causes recursive `mutate()` in Svelte 5 microtasks, freezing UI thread at 100% CPU
- Fix: Use transition sentinels (`let prevVisible = false; $: if (visible && !prevVisible) ...`) with decoupled `setTimeout(..., 60)` and CSS base dimensions (`min-height`)
- Top-level markup rule: `<svelte:window>` tags must remain top-level, never nested within `{#if}`

## 2. GPU-Accelerated Theming
- Location: `src/lib/theme/themeStore.ts:setTheme()` → internal `applyThemeToDOM()`
- Mechanism: Writes CSS Custom Properties to `document.documentElement` (`:root`)
- Benefit: Zero JS DOM re-renders; color & layout updates processed in < 0.1ms by GPU compositor
- Canonical theme: `veumd` (Catppuccin Mocha palette with Roboto font) defined in `src/lib/theme/defaultThemes.ts`
- Manual user tweaks automatically flip theme identifier to `'custom'`

## 3. Terminal xterm Memory Ceiling
- Location: `src/lib/terminal/xtermSetup.ts:createVeuTerminal()` (`scrollback: 500`)
- Policy: single `@xterm/xterm` engine per tab with a 500-line scrollback cap (half the 1000 default)
- Benefit: bounded RAM per PTY tab during long-running builds/watchers; no DOM node timeline to retain

Updated: 2026-12-13

