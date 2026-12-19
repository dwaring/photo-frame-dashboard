import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
test("kiosk Credits view loads only on demand and accepts activity from its own frame", async () => {
  let view,
    receive,
    resets = 0,
    removed = 0;
  const window = {
    addEventListener: (_name, fn) => {
      receive = fn;
    },
  };
  const frames = [];
  const el = {
    appendChild(frame) {
      frames.push(frame);
      frame.parentNode = {
        removeChild() {
          removed++;
        },
      };
    },
  };
  const App = {
    current: "home",
    register(_name, v) {
      view = v;
    },
    resetIdle() {
      resets++;
    },
  };
  vm.runInNewContext(
    await readFile(
      new URL("../../js/views/family-credits.js", import.meta.url),
      "utf8",
    ),
    {
      window,
      App,
      document: {
        createElement() {
          return { style: {}, contentWindow: {} };
        },
      },
      location: { origin: "https://example.invalid" },
    },
  );
  view.show(el);
  assert.equal(
    frames.length,
    0,
    "background prebuild must not load auth iframe",
  );
  App.current = "family-credits";
  view.resume(el);
  view.show(el);
  assert.equal(frames.length, 1);
  assert.equal(frames[0].title, "Family Credits");
  receive({
    origin: "https://attacker.invalid",
    source: frames[0].contentWindow,
    data: { type: "family-credits-activity" },
  });
  assert.equal(resets, 0);
  receive({
    origin: "https://example.invalid",
    source: {},
    data: { type: "family-credits-activity" },
  });
  assert.equal(resets, 0);
  receive({
    origin: "https://example.invalid",
    source: frames[0].contentWindow,
    data: { type: "family-credits-activity" },
  });
  assert.equal(resets, 1);
  view.hide();
  assert.equal(removed, 1);
  view.resume(el);
  assert.equal(frames.length, 2);
});
