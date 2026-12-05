# WakilKu storefront design library

Use Node 22.12 or newer. From the repository root:

```sh
cd packages/ui
npm ci
npm run dev
```

Open the local URL printed by Vite. Switch between Bahasa Melayu and English, open the seller review and check the pack size and price. Confirmation changes only the on-screen specimen. The publication service owns the real listing state.

## Catalogue and photography

The specimen reads published products belonging to published shops from `/assets/catalogue-library/catalogue.json`. Money is integer sen formatted with Intl.NumberFormat. The canonical Ah Bakes cookie has approved bilingual copy. Other product and business names retain their supplied spelling. Stock labels follow each record.

Vite serves and bundles the repository’s `assets/catalogue-library` data and photo files automatically. To use assets from a sibling checkout, set `WAKILKU_CATALOGUE_DIR` to its absolute catalogue-library directory when starting Vite or building. When the catalogue is absent, the specimen labels its three local examples. A valid empty catalogue stays empty.

The separate photography gallery reads `photos/credits.json` and shows each image with its source, creator, licence and changes. These are real-world visual references. Fictional catalogue entries use text cards when seller photography is unavailable.

## Theme and source components

The official shadcn registry supplied the New York Button, Badge, Card, Dialog, Toggle and Toggle Group components. The source is under `src/components/ui`. Package exports expose each as `@wakilku/ui/components/button` and similar paths for JSX-aware consumers. Import `@wakilku/ui/theme.css` in the Tailwind v4 entry and include this package’s component source when configuring Tailwind source detection.

The theme maps deep green to primary actions and ink, warm paper to the page, and cream to secondary surfaces. Georgia sets shop and product titles. Controls and amounts use system sans. Use the original botanical tile as a narrow decorative border on a plain surface. It carries no claim of regional motif or artisan provenance. The asset section links to the approved wordmark, monogram, small icon and tile.

## Verify the build

```sh
npm run build
npx playwright install chromium
npm test
```

Set `PLAYWRIGHT_CHANNEL=chrome` to use installed Google Chrome. The tests run against the production build at 360px and 1440px. They exercise confirmation, cancellation, focus restoration, language changes, recovery from a failed catalogue read, publication filtering, layout overflow, and axe accessibility checks. When the photo manifest is present they also decode each local image and verify the accompanying credit links. Run `npm run preview` to inspect the build.
