// iOS 12 WKWebView runtime support; keep this classic script before module imports.
(function () {
  if (typeof globalThis === "undefined") window.globalThis = window;
  if (!Object.fromEntries)
    Object.fromEntries = function (entries) {
      var o = {};
      entries.forEach(function (e) {
        Object.defineProperty(o, e[0], {
          value: e[1],
          enumerable: true,
          writable: true,
          configurable: true,
        });
      });
      return o;
    };
  if (!Promise.allSettled)
    Promise.allSettled = function (items) {
      return Promise.all(
        items.map(function (p) {
          return Promise.resolve(p).then(
            function (value) {
              return { status: "fulfilled", value: value };
            },
            function (reason) {
              return { status: "rejected", reason: reason };
            },
          );
        }),
      );
    };
  if (window.crypto && !window.crypto.randomUUID)
    window.crypto.randomUUID = function () {
      var a = new Uint8Array(16);
      window.crypto.getRandomValues(a);
      a[6] = (a[6] & 15) | 64;
      a[8] = (a[8] & 63) | 128;
      var h = Array.prototype.map
        .call(a, function (n) {
          return ("0" + n.toString(16)).slice(-2);
        })
        .join("");
      return (
        h.slice(0, 8) +
        "-" +
        h.slice(8, 12) +
        "-" +
        h.slice(12, 16) +
        "-" +
        h.slice(16, 20) +
        "-" +
        h.slice(20)
      );
    };
  if (/OS 12[_\d]* like Mac OS X/.test(navigator.userAgent))
    document.documentElement.className += " credits-ios12";
  var last = 0;
  function activity() {
    if (window.parent === window || Date.now() - last < 800) return;
    last = Date.now();
    window.parent.postMessage(
      { type: "family-credits-activity" },
      location.origin,
    );
  }
  ["touchstart", "pointerdown", "keydown", "scroll"].forEach(function (name) {
    document.addEventListener(name, activity, { capture: true, passive: true });
  });
})();
