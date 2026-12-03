/**
 * Sandbox for third-party previews. `allow-same-origin` keeps the preview's *own* origin
 * (module scripts, storage, origin-checked messages) without access to this page. `allow-forms`
 * lets form demos run their submit handlers (validation, success states); it adds nothing a
 * sandboxed script couldn't already do to its own frame, and top-level navigation, popups and
 * this page stay out of reach. A submit the demo leaves
 * unhandled is cancelled by the preview bridge, and the preview origin sends `form-action 'none'`.
 */
export const PREVIEW_SANDBOX = "allow-scripts allow-same-origin allow-forms";
