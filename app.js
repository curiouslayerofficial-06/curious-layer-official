(() => {
  const { social, contact } = window.CURIOUS_LAYER;
  for (const key of Object.keys(social)) {
    document.querySelectorAll("[data-" + key + "]").forEach(link => link.href = social[key]);
  }
  document.querySelectorAll("[data-email]").forEach(link => {
    link.href = "mailto:" + contact.email;
    link.textContent = contact.email;
  });
  const header = document.querySelector(".site-header");
  const toggle = header.querySelector(".menu-toggle");
  function setMenu(open) {
    header.classList.toggle("nav-open", open);
    toggle.setAttribute("aria-expanded", String(open));
  }
  toggle.onclick = () => setMenu(!header.classList.contains("nav-open"));
  document.addEventListener("click", event => {
    if (!toggle.contains(event.target)) setMenu(false);
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && header.classList.contains("nav-open")) {
      setMenu(false);
      toggle.focus();
    }
  });
})();
