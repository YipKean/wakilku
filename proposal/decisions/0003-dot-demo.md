# 0003 · Present the buyer demo in ChatGPT dot

5 December 2026 · T3 demo scope

The buyer talks to their dot. T3 provides one read-only MCP endpoint that ChatGPT registers as a plugin. External clients can use the same tools. The presentation covers discovery across the seller’s catalogue, comparisons, published fulfilment terms, current availability and a requested, simulated seller contact. This decision supersedes the Telegram-first presentation order for T3.

T3 owns the buyer tools and the fixture adapter. T1 owns future authoritative catalogue reads. Keep the existing product IDs, MYR sen, pack size and publication rules at that boundary. Seller setup and commerce integration remain in the wider team proposal.

The demo passes locally when an MCP client discovers the buyer tools, finds the published cookie fixture and loses access after withdrawal. Only the requested, configured demo channel can appear. The venue rehearsal adds one more check: the presentation dot must invoke the buyer tools in the target workspace. Follow the [runbook](../../packages/buyer-agent/README.md).

**5 December 2026 update from T3.** Buyers can now choose a displayed product to reveal the links its seller published. An explicitly labelled availability enquiry can combine choosing and asking when an operator has connected a verified bot for that shop. T3 owns the buyer interaction and transport adapter. T2 owns the receiving seller bot and T1 verifies its shop binding. Browse and selection are read-only. Sending an enquiry is a separate MCP write action with a request ID and recipient acknowledgement. The portable Ah Bakes database has published links and no registered bot. The [buyer rehearsal and tests](../../packages/buyer-agent/README.md#connect-the-presentation-dot) cover this rollout.

**5 December 2026 buyer consent revision (T3).** A product choice shows the listing. The buyer must separately ask to see shop links, request a specific contact channel, or ask the seller about a supported topic. For chat, the MCP host supplies the current buyer message and its selected listing outside model-generated arguments. For the embedded card, T3 binds each contact button to its action and displayed terms. The buyer-contact tests exercise both paths with zero risk scores and check the recipient and the complete tool response.

**5 December 2026 · Paged product selection.** T3 shows up to three products in a transparent list. Buyers reply in chat with a displayed number or name. A typed request for more continues the same search. The list highlights the lowest eligible whole-pack cost for a stated quantity or budget. Selection opens a read-only product link. The buyer can then explicitly ask a connected seller agent about availability. T3 uses the existing enquiry contract with T2's shop-bound receiver. The buyer plugin tests cover paging, product-link withdrawal and enquiry retries.
