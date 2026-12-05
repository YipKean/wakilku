# WakilKu phone film

Open the [bundled MP4](../pitch/media/wakilku-social-cut.mp4) to review the 22-second cut. A fresh render is written to `out/wakilku-phone.mp4`. The editable Remotion composition is `WakilKu-Phone`, 1920 × 1080 at 30 fps. It follows one delivery question from a customer's phone to a seller-confirmed Saturday rule. Instagram story replies and a WhatsApp conversation illustrate the seller’s usual inboxes. The film then cuts to the planned Telegram bot for the WakilKu demonstration. All messages are fictional.

```sh
cd video
npm ci
npm run studio
npm run typecheck
npm run render
```

Edit camera positions and timing in `src/PhoneFilm.tsx`, the device and chat in `src/Phone.tsx`, and the packing graphic in `src/Parcel.tsx`. The opening buzz, rule confirmation and packing sounds are mixed with an original score. Rebuild the bundled WAV with `python3 sound/make_score.py` from this folder. Local typefaces and their licences are in `public/type/`.

Voiceover comes after picture approval. The previous silent film is available in Studio as `WakilKu`.

## Earlier 60-second storyboard

| Seconds | Story | Sound to add after picture approval |
| --- | --- | --- |
| 0–12 | One seller, messages in three languages, packing still needs doing | Packing texture and three restrained notification cues |
| 12–22 | Spoken product details become a seller-confirmed card | Sound field clears; quiet rhythmic bed begins |
| 22–34 | Customer selects three jars at the confirmed tier | Light selection cues; buyer confirmation |
| 34–47 | Unknown delivery request goes to seller; exact rule confirmed | One question cue, then a soft save sound |
| 47–56 | Next buyer gets the rule; seller returns to packing | No new seller notification; warmer resolution |
| 56–60 | WakilKu closing line | Short musical resolve |

Motion graphics are the visual treatment: original SVG jars, kinetic headlines and sequenced messages. No generated actor or product photography is used. The Malay/Chinese lines are illustrative and should receive a native-speaker copy check before final delivery. Prices are fictional and expressed consistently as RM15 for one jar, RM12 each for three or more, total RM36. An order confirmation is not verified payment.

## Separate presentation

See the [deck brief](../pitch/deck-brief.md) for the six-minute live presentation: problem → research → this video → actual local demo → value → Codex. Research figures and Codex evidence belong there, not in this fictional seller story. The film does not assert H01–H04 integration or live payment support.
