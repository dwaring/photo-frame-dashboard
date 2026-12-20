// Family Credits lives inside the existing kiosk shell. Load it only while active.
(function () {
  "use strict";
  var frame = null;
  function mount(el) {
    if (App.current !== "family-credits" || frame) return;
    frame = document.createElement("iframe");
    frame.title = "Family Credits";
    frame.src = "/family-credits/?embedded=1";
    frame.className = "family-credits-frame";
    frame.scrolling = "yes";
    frame.style.cssText =
      "display:block;width:100%;height:100%;border:0;background:var(--paper,#F2EEE6);";
    el.appendChild(frame);
  }
  window.addEventListener("message", function (event) {
    if (
      !frame ||
      event.origin !== location.origin ||
      event.source !== frame.contentWindow
    )
      return;
    if (event.data && event.data.type === "family-credits-activity")
      App.resetIdle();
    if (
      event.data &&
      event.data.type === "family-credits-navigate" &&
      event.data.view === "tasks"
    ) {
      App.resetIdle();
      App.go("tasks");
    }
  });
  App.register("family-credits", {
    show: mount,
    resume: mount,
    hide: function () {
      if (frame && frame.parentNode) frame.parentNode.removeChild(frame);
      frame = null;
    },
  });
})();
