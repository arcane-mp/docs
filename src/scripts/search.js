// The search button moves to the middle of the screen and becomes the search field, and goes back when it closes.
// The arrow keys move through the results.
(() => {
  const dialog = document.querySelector("site-search dialog");
  const button = document.querySelector("site-search button[data-open-modal]");
  if (!dialog || !button) return;

  const canMove = () => matchMedia("(min-width: 50rem) and (prefers-reduced-motion: no-preference)").matches;
  const timing = { duration: 420, easing: "cubic-bezier(0.32, 0.72, 0, 1)" };
  let closing = false;

  // From the button's place and size to the dialog's.
  const move = (options) => {
    const from = button.getBoundingClientRect();
    const to = dialog.getBoundingClientRect();
    const field = dialog.querySelector(".pagefind-ui__search-input");
    const x = from.left + from.width / 2 - (to.left + to.width / 2);
    const animation = dialog.animate([
      { translate: `${x}px ${from.top - to.top}px`, width: `${from.width}px`, height: `${from.height}px`, borderRadius: "8px" },
      { translate: "0 0", width: `${to.width}px`, height: `${to.height}px`, borderRadius: getComputedStyle(dialog).borderRadius },
    ], options);
    if (field) {
      const lift = (from.height - field.getBoundingClientRect().height) / 2;
      dialog.querySelector(".pagefind-ui__form")?.animate([{ translate: `-8px ${lift}px` }, { translate: "0 0" }], options);
      field.animate([{ fontSize: getComputedStyle(button).fontSize }, { fontSize: getComputedStyle(field).fontSize }], options);
    }
    return animation;
  };

  new MutationObserver(() => {
    button.style.visibility = dialog.open && canMove() ? "hidden" : "";
    if (dialog.open && canMove()) move(timing);
  }).observe(dialog, { attributeFilter: ["open"] });

  const close = HTMLDialogElement.prototype.close;
  dialog.close = async () => {
    if (closing || !dialog.open) return;
    if (canMove()) {
      closing = true;
      dialog.classList.add("docs-closing");
      await move({ ...timing, duration: 280, direction: "reverse", easing: "cubic-bezier(0.6, 0, 0.7, 0.3)" }).finished.catch(() => {});
      dialog.classList.remove("docs-closing");
      closing = false;
    }
    // Closing gives the focus back to the button, which cannot take it while it is hidden.
    button.style.visibility = "";
    close.call(dialog);
  };
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    dialog.close();
  });

  dialog.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const field = dialog.querySelector(".pagefind-ui__search-input");
    const stops = [field, ...dialog.querySelectorAll(".pagefind-ui__result-link, .pagefind-ui__button")].filter((stop) => stop?.offsetParent);
    const next = stops[stops.indexOf(document.activeElement) + (event.key === "ArrowDown" ? 1 : -1)];
    if (!next) return;
    event.preventDefault();
    next.focus({ preventScroll: true });
    (next.closest(".pagefind-ui__result-nested, .pagefind-ui__result-title") ?? next).scrollIntoView({ block: "nearest" });
  });
})();
