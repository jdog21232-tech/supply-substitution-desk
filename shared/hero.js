// Show the static SVG poster first. Start the CSS 3D hero only after load.
(function () {
  function start() {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var hero = document.querySelector(".hero");
    if (!hero) return;
    var go = function () { hero.classList.add("hero-live"); };
    setTimeout(function () {
      if ("requestIdleCallback" in window) requestIdleCallback(go, { timeout: 800 });
      else go();
    }, 4000);
  }
  if (document.readyState === "complete") start();
  else window.addEventListener("load", start);
})();
