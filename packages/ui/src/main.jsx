import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import logo from "../../../assets/brand/logo.svg";
import monogram from "../../../assets/brand/monogram.svg";
import smallIcon from "../../../assets/brand/icon-small.svg";
import botanical from "../assets/botanical-repeat.svg";
import {
  assetRoot,
  details,
  reviewProduct,
  reviewShop,
  specimens,
  visibleListings,
} from "./catalogue";
import "./theme.css";

const translations = {
  "ms-MY": {
    library: "Pustaka reka bentuk",
    title: "Kedai penjual",
    intro:
      "Semak nama produk, harga dan saiz pek sebelum menerbitkan penyenaraian.",
    example: "Pratonton penjual",
    demo: "Simulasi penerbitan. Semua kedai dan harga ialah contoh.",
    draft: "Draf",
    published: "Diterbitkan",
    confirm: "Sahkan dan terbitkan",
    reset: "Lihat draf semula",
    cancel: "Batal",
    catalogue: "Katalog contoh",
    listings: "produk",
    empty: "Tiada produk diterbitkan.",
    fallback: "Contoh tempatan",
    references: "Rujukan fotografi",
    credits: "Imej jenama sebenar untuk rujukan reka bentuk.",
    assets: "Aset jenama",
    wordmark: "Logo",
    mark: "Monogram",
    tile: "Corak botani",
    icon: "Ikon kecil",
    loadError: "Katalog tidak dapat dimuatkan.",
    retry: "Cuba lagi",
  },
  "en-MY": {
    library: "Design library",
    title: "The seller storefront",
    intro:
      "Review the product name, price and pack size before publishing a listing.",
    example: "Seller preview",
    demo: "Publication is simulated. All shops and prices are examples.",
    draft: "Draft",
    published: "Published",
    confirm: "Confirm and publish",
    reset: "View draft again",
    cancel: "Cancel",
    catalogue: "Sample catalogue",
    listings: "products",
    empty: "No published products.",
    fallback: "Local specimens",
    references: "Photography references",
    credits: "Real brand imagery for design reference.",
    assets: "Brand assets",
    wordmark: "Wordmark",
    mark: "Monogram",
    tile: "Botanical tile",
    icon: "Small icon",
    loadError: "Couldn’t load the catalogue.",
    retry: "Try again",
  },
};

async function readAsset(file, missing, signal) {
  const response = await fetch(assetRoot + file, { signal });
  if (
    response.status === 404 ||
    (response.ok && response.headers.get("content-type")?.includes("text/html"))
  )
    return missing;
  if (!response.ok) throw Error("Asset unavailable");
  return response.json();
}

function SellerPreview({ locale, copy }) {
  const [published, setPublished] = useState(false);
  const item = details(reviewProduct, locale);
  return (
    <section
      aria-label={copy.example}
      className="grid overflow-hidden rounded-xl border md:grid-cols-[1.05fr_1fr]"
    >
      <div className="review-panel relative flex min-h-40 flex-col justify-between gap-3 p-5 sm:min-h-64 sm:gap-8 sm:p-10">
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm font-medium">{copy.example}</span>
          <img
            src={monogram}
            alt=""
            className="size-14 object-contain rounded-lg bg-background p-2"
          />
        </div>
        <div className="pb-5">
          <h2 className="text-4xl sm:text-6xl">Ah Bakes</h2>
          <p className="mt-3 flex items-center gap-2 text-sm">
            {locale === "ms-MY" ? "Kawasan perkhidmatan" : "Service area"} ·
            {reviewShop.service_area}
          </p>
        </div>
        <div className="botanical absolute inset-x-0 bottom-0" aria-hidden />
      </div>
      <div className="flex flex-col items-start justify-center gap-4 bg-card p-7 sm:p-10">
        <span role="status">
          <Badge variant={published ? "default" : "secondary"}>
            {published ? copy.published : copy.draft}
          </Badge>
        </span>
        <h3 className="text-4xl">{item.name}</h3>
        <p>
          <strong>{item.price}</strong> {item.pack}
        </p>
        <p className="text-sm text-muted-foreground">{item.availability}</p>
        <Dialog>
          <DialogTrigger asChild>
            <Button
              variant={published ? "outline" : "default"}
              onClick={(event) => {
                if (published) {
                  event.preventDefault();
                  setPublished(false);
                }
              }}
            >
              {published ? copy.reset : copy.confirm}
            </Button>
          </DialogTrigger>
          <DialogContent showCloseButton={false}>
            <DialogHeader>
              <DialogTitle>{item.name}</DialogTitle>
              <DialogDescription>{copy.demo}</DialogDescription>
            </DialogHeader>
            <p>
              <strong>{item.price}</strong> {item.pack}
            </p>
            <p>{item.availability}</p>
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="outline">{copy.cancel}</Button>
              </DialogClose>
              <DialogClose asChild>
                <Button onClick={() => setPublished(true)}>
                  {copy.confirm}
                </Button>
              </DialogClose>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </section>
  );
}

function ProductCard({ product, shop, locale }) {
  const item = details(product, locale);
  return (
    <article>
      <Card className="h-full">
        <CardHeader>
          <CardDescription>{shop.name}</CardDescription>
          <CardTitle>
            <h3 className="text-2xl leading-tight">{item.name}</h3>
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-baseline gap-x-2">
          <strong className="tabular-nums">{item.price}</strong>
          <span>{item.pack}</span>
        </CardContent>
        <CardFooter className="mt-auto flex-wrap justify-between gap-2">
          <Badge variant="outline">{item.availability}</Badge>
          <span className="text-xs text-muted-foreground">
            {locale === "ms-MY" ? "Kawasan perkhidmatan" : "Service area"} · {shop.service_area}
          </span>
        </CardFooter>
      </Card>
    </article>
  );
}

function Gallery({ photos, copy }) {
  if (!photos.length) return null;
  return (
    <section id="photography">
      <h2 className="text-4xl">{copy.references}</h2>
      <p className="my-4 text-muted-foreground">{copy.credits}</p>
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {photos.map((photo) => (
          <figure key={photo.id} lang="en">
            <img
              loading="lazy"
              className="aspect-[4/3] w-full rounded-lg bg-muted object-contain"
              src={assetRoot + photo.path}
              alt={photo.alt}
            />
            <figcaption className="mt-2 text-sm">
              <strong>{photo.brand}</strong> · {photo.subject}
              <br />
              <a className="underline" href={photo.sourceUrl}>
                {photo.author}
              </a>{" "}
              ·{" "}
              <a className="underline" href={photo.licenseUrl}>
                {photo.license}
              </a>
              {photo.changes && <p>{photo.changes}</p>}
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}

function App() {
  const [locale, setLocale] = useState("ms-MY");
  const [catalogue, setCatalogue] = useState(null);
  const [photos, setPhotos] = useState([]);
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  const copy = translations[locale];
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  useEffect(() => {
    const controller = new AbortController();
    setFailed(false);
    readAsset("catalogue.json", specimens, controller.signal)
      .then((data) =>
        setCatalogue({
          listings: visibleListings(data),
          local: data === specimens,
        }),
      )
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    readAsset("photos/credits.json", [], controller.signal)
      .then(setPhotos)
      .catch(() => {});
    return () => controller.abort();
  }, [attempt]);
  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-5 px-5 pb-14 sm:gap-14 sm:px-10">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b py-5">
        <img width="126" src={logo} alt="WakilKu" />
        <nav aria-label={copy.library} className="flex flex-wrap gap-5 text-sm">
          <a
            className="py-3 underline-offset-4 hover:underline"
            href="#catalogue"
          >
            {copy.catalogue}
          </a>
          {photos.length > 0 && (
            <a
              className="py-3 underline-offset-4 hover:underline"
              href="#photography"
            >
              {copy.references}
            </a>
          )}
        </nav>
        <ToggleGroup
          type="single"
          variant="outline"
          aria-label="Bahasa / Language"
          value={locale}
          onValueChange={(value) => value && setLocale(value)}
        >
          <ToggleGroupItem value="ms-MY" lang="ms">
            Bahasa Melayu
          </ToggleGroupItem>
          <ToggleGroupItem value="en-MY" lang="en">
            English
          </ToggleGroupItem>
        </ToggleGroup>
      </header>
      <div>
        <p className="mb-3 text-sm font-medium tracking-wide text-muted-foreground">
          {copy.library}
        </p>
        <h1 className="text-4xl tracking-tight sm:text-7xl">{copy.title}</h1>
        <p className="mt-2 sm:mt-4 max-w-xl text-muted-foreground">{copy.intro}</p>
      </div>
      <div>
        <SellerPreview locale={locale} copy={copy} />
        <p className="mt-3 text-sm text-muted-foreground">{copy.demo}</p>
      </div>
      <section id="catalogue">
        <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-4xl">{copy.catalogue}</h2>
          {catalogue && (
            <span className="text-sm text-muted-foreground">
              {catalogue.local && copy.fallback + " · "}
              {catalogue.listings.length} {copy.listings}
            </span>
          )}
        </div>
        {failed && (
          <p role="alert">
            {copy.loadError}{" "}
            <Button variant="outline" onClick={() => retry(attempt + 1)}>
              {copy.retry}
            </Button>
          </p>
        )}
        {catalogue?.listings.length === 0 && <p>{copy.empty}</p>}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {catalogue?.listings.map(({ product, shop }) => (
            <ProductCard
              key={product.id}
              product={product}
              shop={shop}
              locale={locale}
            />
          ))}
        </div>
      </section>
      <Gallery photos={photos} copy={copy} />
      <footer className="border-t pt-6">
        <h2 className="text-3xl">{copy.assets}</h2>
        <ul className="mt-5 mb-6 grid gap-3 sm:grid-cols-3">
          {[
            [
              "bg-primary",
              locale === "ms-MY" ? "Hijau tua" : "Deep green",
              "#153F39",
            ],
            ["bg-secondary", locale === "ms-MY" ? "Krim" : "Cream", "#FFE7B3"],
            ["bg-brass", locale === "ms-MY" ? "Loyang" : "Brass", "#C99554"],
          ].map(([swatch, name, hex]) => (
            <li key={hex} className="flex items-center gap-3">
              <span
                className={"size-9 rounded-full border " + swatch}
                aria-hidden
              />
              <div>
                <p>{name}</p>
                <p className="text-xs text-muted-foreground">{hex}</p>
              </div>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex flex-wrap gap-2">
          {[
            [logo, copy.wordmark],
            [monogram, copy.mark],
            [smallIcon, copy.icon],
            [botanical, copy.tile],
          ].map(([url, label]) => (
            <Button asChild variant="outline" key={label}>
              <a href={url}>
                {label}
                <ArrowUpRight data-icon="inline-end" />
              </a>
            </Button>
          ))}
        </div>
      </footer>
    </main>
  );
}

createRoot(document.getElementById("root")).render(<App />);
