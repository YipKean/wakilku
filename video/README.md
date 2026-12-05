# WakilKu pitch films

## Current judging film

[Play the 30-second order demonstration](../pitch/media/wakilku-order-motion.mp4). This animated bakery short follows one request. The [presenter notes](../pitch/judging-flow.md) map its action to all six judging questions. The seller claims Ah Bakes and publishes through Telegram. A buyer requests one RM28 box through the storefront API. The seller's private `/orders` command returns the matching reference.

[Composition](src/OrderDemo.tsx) · [English captions](../pitch/media/wakilku-order-demo.en.vtt) · [Recording and local runner](rehearsal/README.md). The illustrated counter, phone and receipt printer replay the recorded transaction. The Telegram dialogue comes from the bot handlers over simulated transport. The recording used a film-only adapter to format the seller-authorized read. The current rehearsal uses the bot’s built-in order reader. The receipt shows a buyer request.

Run `npm ci` and `npm run render:order` in this directory. The soundtrack is bundled. To regenerate it with local synthetic voices on macOS, run `python3 sound/make_order_demo.py` with FFmpeg installed, then `python3 sound/make_motion_mix.py` to add the packing, phone and printer sounds.

## Earlier 30-second campaign and budget film

[Play the Ah Bakes workflow](../pitch/media/wakilku-workflow.mp4). The buyer asks at 0:00. At 0:04 the seller reviews RM28 for a box of ten. At 0:11 she edits a caption and approves it for manual export. At 0:18 the buyer finds the listing. At 0:24 the budget check gives 20 cookies for RM56 before delivery.

[Remotion composition](src/WorkflowFilm.tsx) · [English captions](../pitch/media/wakilku-workflow.en.vtt) · [Downloaded caption export](public/workflow/campaign-export.txt). The review and campaign images came from the local fictional seller app. The storefront and buyer images are separate local rehearsal captures. The edit does not depict a live sync or a social post. The soundtrack combines synthetic English voices and an original score.

From this directory, install with `npm ci` and render with `npm run render:workflow`. The mix is bundled. To regenerate it on macOS with FFmpeg installed, run `python3 sound/make_workflow.py`.

## Earlier phone concept film

Open the [bundled MP4](../pitch/media/wakilku-social-cut.mp4) to review the 22-second cut. A fresh render is written to `out/wakilku-phone.mp4`. The editable Remotion composition is `WakilKu-Phone`, 1920 × 1080 at 30 fps. It follows one delivery question from a customer's phone to a seller-confirmed Saturday rule. Instagram story replies and a WhatsApp conversation illustrate the seller’s usual inboxes. After the WhatsApp question, “Now with WakilKu.” wipes onto the screen before the Telegram seller-bot scene. All messages are fictional.

```sh
cd video
npm ci
npm run studio
npm run typecheck
npm run render
```

Edit camera positions and timing in `src/PhoneFilm.tsx`, the device and chat in `src/Phone.tsx`, and the packing graphic in `src/Parcel.tsx`. The opening buzz, rule confirmation and packing sounds are mixed with an original score. Rebuild the bundled WAV with `python3 sound/make_score.py` from this folder. Local typefaces and their licences are in `public/type/`.

One synthetic narrator follows Kak Siti through a delivery question, her decision to save the Saturday schedule for Subang, and the next buyer who gets an answer while Siti keeps packing. OpenAI generated the narration with `gpt-audio-1.5`. The timed voice track is `public/phone-voice.wav`; the composition lowers the original score during speech. The shop and conversations are fictional.

## From shop link to buyer reply

[Watch the 40-second proposed journey](../pitch/media/wakilku-shop-flow.mp4). Mei asks about Saturday pickup. Follow Ah Bakes from the owner’s private chat to the published storefront, then follow the buyer’s consented question to the shop bot and back. The shop bot asks the owner when the storefront lacks the answer. The pickup time and cross-chat exchange are illustrative. The three customer entry points in the proposal are direct messages, a bio link and a buyer assistant. This film follows the bio link into ChatGPT.

Render with `npx remotion render src/index.ts WakilKu-ShopFlow out/wakilku-shop-flow.mp4` from this directory. The stage deck has a separate 30-second slot.

## Three-pillar variant

[Watch the 36-second matcha cookie film](../pitch/media/wakilku-three-stops.mp4). From this directory, run `npx remotion render src/index.ts WakilKu-ThreeStops out/three-stops-film.mp4`. Edit the frames in `src/ThreeStops.tsx`. The dialogue and effects are in `public/three-stops/story-mix.wav`.

| Time | What the viewer sees |
| --- | --- |
| 0–10s | A buyer asks whether RM50 buys 12 cookies. The answer depends on the pack size. |
| 10–20s | The story cuts back to Ah Bakes importing its menu link. A private draft shows RM28 for ten. |
| 20–27s | The seller checks that same listing and confirms publication. |
| 27–36s | Back with the buyer, two boxes make 20 cookies and cost RM56 before delivery. |

The UI is an animated illustration using the Ah Bakes product image. The pack calculation matches the local buyer rehearsal. The voices are synthetic.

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

## Storefront onboarding in 15 seconds

[Play the 16:9 clip](../pitch/media/storefront-onboarding-15s.mp4). A phone mockup frames captured WakilKu screens. It moves from the seller’s shop-link form to private review, confirmation, publication and the buyer’s shop. Confetti starts on the success screen. The film ends with a single tap on **Ask in ChatGPT** from the published shop. Cut straight to the separate dot recording at 00:15.

The seller screens come from the local Ah Bakes onboarding rehearsal. The buyer screen was captured at 390 CSS pixels from the local storefront. Cursor, rainbow import skeleton, camera moves and confetti are editorial overlays. The button opens ChatGPT with a prompt containing the shop name and published offer details. The clip ends before that navigation. The soundtrack uses the pitch film’s existing instrumental score.

From the video directory, run:

```sh
npx remotion render src/index.ts WakilKu-StorefrontImport ../pitch/media/storefront-onboarding-15s.mp4
```

## Telegram seller bot in 15 seconds

[Play the seller bot journey](../pitch/media/telegram-seller-journey-15s.mp4). A buyer asks Ah Bakes about Sunday pickup for Matcha Cookies. The seller replies in Telegram and the answer returns to the buyer’s original chat. The messages follow the [local pickup round-trip test](../packages/buyer-agent/telegram/pickup.test.mjs). The Telegram interface is an animated mockup.

The [editable Remotion composition](src/TelegramSeller.tsx) uses the same phone frame, hand cursor and instrumental score as the storefront film. Render it from the video directory:

```sh
npx remotion render src/index.ts WakilKu-TelegramSeller ../pitch/media/telegram-seller-journey-15s.mp4
```

The separate [15-second publication clip](../pitch/media/telegram-seller-15s.mp4) follows the seller’s private draft and explicit publication. Render it with `npx remotion render src/index.ts WakilKu-TelegramPublish ../pitch/media/telegram-seller-15s.mp4`.
