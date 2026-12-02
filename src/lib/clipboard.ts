export async function copyTextCrossPlatform(text: string): Promise<boolean> {
  if (typeof window === "undefined") return false;

  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to synchronous textarea copy fallback
    }
  }

  try {
    const activeDialog =
      document.activeElement?.closest?.('[role="dialog"]') ?? null;
    const host = (activeDialog as HTMLElement | null) ?? document.body;

    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.top = "0";
    textarea.style.left = "0";
    textarea.style.width = "1px";
    textarea.style.height = "1px";
    textarea.style.padding = "0";
    textarea.style.border = "none";
    textarea.style.outline = "none";
    textarea.style.opacity = "0";
    host.appendChild(textarea);

    const prevFocus = document.activeElement as HTMLElement | null;
    textarea.focus({ preventScroll: true });
    textarea.select();
    textarea.setSelectionRange(0, text.length);

    const ok = document.execCommand("copy");
    host.removeChild(textarea);
    prevFocus?.focus?.({ preventScroll: true });
    return ok;
  } catch {
    return false;
  }
}
