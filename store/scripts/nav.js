// Sticky header behaviour: collapse the announcement bar on scroll and run the mobile drawer.
(function () {
  var header = document.getElementById("site-header");
  var toggle = header.querySelector(".nav__toggle");
  var drawer = document.getElementById("drawer");

  // Scrolled state
  var ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () {
      header.classList.toggle("is-scrolled", window.scrollY > 8);
      ticking = false;
    });
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  // Mobile drawer
  function setOpen(open) {
    toggle.setAttribute("aria-expanded", String(open));
    drawer.hidden = !open;
  }
  toggle.addEventListener("click", function () {
    setOpen(toggle.getAttribute("aria-expanded") !== "true");
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && !drawer.hidden) { setOpen(false); toggle.focus(); }
  });
  window.matchMedia("(min-width: 64rem)").addEventListener("change", function (mq) {
    if (mq.matches) setOpen(false);
  });

  var year = document.getElementById("year");
  if (year) year.textContent = new Date().getFullYear();
})();
