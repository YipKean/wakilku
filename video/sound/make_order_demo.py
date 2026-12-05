"""Build the seller's order walkthrough with offline macOS speech and FFmpeg."""
import sys
from pathlib import Path

sys.dont_write_bytecode = True
import make_workflow as soundtrack

CUES = [
    (0.13, "Samantha", 174, "I'm packing cookies. Did that order come through?", 3.95),
    (4.25, "Daniel", 165, "Set up Ah Bakes. Ten matcha cookies per box, twenty-eight ringgit.", 9.30),
    (9.55, "Daniel", 165, "In Telegram, type slash publish. Review the listing and tap Publish.", 14.35),
    (14.61, "Samantha", 164, "I'll take one box. I open the shop, review the total, and send my order request.", 21.45),
    (21.75, "Daniel", 168, "In the seller's private Telegram chat, type slash orders. Match the reference. One box, twenty-eight ringgit. Payment is unconfirmed.", 29.85),
]

if __name__ == "__main__":
    soundtrack.PUBLIC = Path(__file__).resolve().parents[1] / "public" / "order-demo"
    soundtrack.LINES = CUES
    soundtrack.main()
