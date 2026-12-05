import { sellerTurn } from "../../packages/seller-agent/turn.mjs";

// Bind a private conversation per session. Speech never supplies a review revision.
export function sellerTranscriptHandler(chat, provider = null) {
  return async (text, signal) => {
    const state = await sellerTurn(chat, provider, { text, online: Boolean(provider) }, signal);
    return state.reply;
  };
}
