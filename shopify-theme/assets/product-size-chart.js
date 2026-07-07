(() => {
  const focusableSelector =
    'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

  document.querySelectorAll("[data-product-size-chart]").forEach((root) => {
    const openButton = root.querySelector("[data-size-chart-open]");
    const modal = root.querySelector("[data-size-chart-modal]");
    const panel = root.querySelector("[data-size-chart-panel]");
    const closeButton = root.querySelector("[data-size-chart-close]");
    let previousFocus = null;

    function open() {
      previousFocus = document.activeElement;
      modal.hidden = false;
      document.body.style.overflow = "hidden";
      closeButton.focus();
      document.addEventListener("keydown", onKeydown);
    }

    function close() {
      modal.hidden = true;
      document.body.style.overflow = "";
      document.removeEventListener("keydown", onKeydown);
      if (previousFocus) previousFocus.focus();
    }

    function onKeydown(event) {
      if (event.key === "Escape") close();
      if (event.key !== "Tab") return;
      const focusable = Array.from(panel.querySelectorAll(focusableSelector));
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    openButton.addEventListener("click", open);
    closeButton.addEventListener("click", close);
    modal.addEventListener("click", (event) => {
      if (event.target === modal) close();
    });
  });
})();
