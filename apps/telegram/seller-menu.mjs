export const SELLER_COMMANDS = [
  { command: "start", description: "Open the seller menu" },
  { command: "menu", description: "Show seller actions" },
  { command: "draft", description: "View the current draft" },
  { command: "catalogue", description: "View published listings" },
  { command: "orders", description: "View buyer orders placed in the past 24 hours" },
  { command: "reset", description: "Start a fresh draft" },
  { command: "online", description: "Enable AI for this chat" },
  { command: "offline", description: "Use local-only mode" },
];

export function sellerCommands(canPublish) {
  if (!canPublish) return SELLER_COMMANDS;
  return [...SELLER_COMMANDS,
    { command: "publish", description: "Review a listing for publication" },
    { command: "withdraw", description: "Review a listing for withdrawal" },
  ];
}

export const SELLER_MENU_KEYBOARD = {
  inline_keyboard: [
    [{ text: "View draft", callback_data: "menu:draft" }, { text: "View catalogue", callback_data: "menu:catalogue" }],
    [{ text: "Start fresh", callback_data: "menu:reset" }, { text: "AI settings", callback_data: "menu:settings" }],
  ],
};

export function cataloguePage(text) {
  const match = text.match(/^\/catalogue(?:@\w+)?(?:\s+(\d+))?$/i);
  if (!match) return null;
  if (!match[1]) return 1;
  const page = Number(match[1]);
  return Number.isSafeInteger(page) && page > 0 ? page : null;
}

export function enquiryPage({ entries, next_before }) {
  if (!entries.length) return "No buyer enquiries on this page.";
  const topics = { availability: "Availability", pack_options: "Pack options", pickup: "Pickup" };
  const page = entries.slice(0, 10);
  const lines = page.map(row => [
    `${topics[row.topic]} · ${row.handled_at ? "Handled" : "Open"} · ${row.created_at}`,
    `Product ${row.product_id} · Receipt ${row.request_id}`,
  ].join("\n"));
  if (entries.length > page.length || next_before) lines.push("Next page · /enquiries " + page.at(-1).request_id);
  return lines.join("\n\n");
}
