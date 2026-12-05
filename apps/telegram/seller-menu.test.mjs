import test from "node:test";
import assert from "node:assert/strict";
import { cataloguePage, SELLER_COMMANDS, SELLER_MENU_KEYBOARD } from "./seller-menu.mjs";

test("seller command menu exposes the supported private seller actions", () => {
  assert.deepEqual(SELLER_COMMANDS.map(({ command }) => command), [
    "start", "menu", "draft", "catalogue", "orders", "reset", "online", "offline",
  ]);
  assert.deepEqual(SELLER_MENU_KEYBOARD.inline_keyboard.map((row) => row.map(({ text }) => text)), [
    ["View draft", "View catalogue"], ["Start fresh", "AI settings"],
  ]);
});

test("catalogue command accepts only positive safe integer pages", () => {
  assert.equal(cataloguePage("/catalogue"), 1);
  assert.equal(cataloguePage("/catalogue@WakilKuBot 8"), 8);
  for (const command of ["/catalogue 0", "/catalogue -1", "/catalogue 1.5", "/catalogue nope", "/catalogue 9007199254740992"])
    assert.equal(cataloguePage(command), null);
});
