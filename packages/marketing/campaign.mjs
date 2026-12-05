const MAX_CAPTION = 500;
const MAX_SCRIPT = 4000;
const MAX_QUANTITY = 1_000_000;
const IMAGE_IDS = new Set(["pack", "cookies"]);

const snapshot = (campaign) =>
  campaign && {
    revision: campaign.revision,
    caption: campaign.caption,
    script: campaign.script,
    imageIds: [...campaign.imageIds],
    approved: campaign.approved,
  };

function validProduct(listing) {
  return (
    listing &&
    typeof listing === "object" &&
    listing.published === true &&
    Object.keys(listing).every((key) =>
      ["published", "productId", "productRevision", "priceSen", "unit", "quantity", "name", "availability"].includes(key),
    ) &&
    (listing.name === undefined || (typeof listing.name === "string" && listing.name.trim().length > 0)) &&
    (listing.availability === undefined || ["made_to_order", "in_stock", "out_of_stock", "unknown"].includes(listing.availability)) &&
    typeof listing.productId === "string" &&
    listing.productId.length > 0 &&
    listing.productId.length <= 120 &&
    Number.isSafeInteger(listing.productRevision) &&
    listing.productRevision > 0 &&
    Number.isSafeInteger(listing.priceSen) &&
    listing.priceSen > 0 &&
    listing.priceSen <= 100_000_000 &&
    typeof listing.unit === "string" &&
    listing.unit.trim().length > 0 &&
    listing.unit.length <= 40 &&
    Number.isSafeInteger(listing.quantity) &&
    listing.quantity > 0 &&
    listing.quantity <= MAX_QUANTITY
  );
}

function sourceEvent(listing) {
  return (
    listing &&
    typeof listing === "object" &&
    listing.published === false &&
    typeof listing.productId === "string" &&
    listing.productId.length > 0 &&
    listing.productId.length <= 120 &&
    Number.isSafeInteger(listing.productRevision) &&
    listing.productRevision > 0
  );
}

const formatPrice = (sen) => `RM${(sen / 100).toFixed(2)}`;

function priceLabel(source) {
  const count = source.quantity === 1 ? "" : ` of ${source.quantity}`;
  return `${formatPrice(source.priceSen)} per ${source.unit}${count}`;
}

export function createCampaign(isCurrent = () => true, persistence = null) {
  let revision = 0;
  let campaign = null;
  let source = null;
  const highestRevision = new Map();

  const requireCurrent = (expected) => {
    if (!isCurrent() || !campaign || !Number.isSafeInteger(expected) || expected !== campaign.revision)
      throw new Error("Stale campaign revision");
    if (persistence && persistence.revision() !== campaign.revision)
      throw new Error("Stale campaign revision");
  };
  const persist = (next, expected) => {
    if (persistence && !persistence.save(next, expected)) throw new Error("Stale campaign revision");
    revision = next.campaign.revision;
  };

  return {
    sync(listing) {
      if (listing?.published === false && listing.productId === undefined) {
        source = null;
        campaign = null;
        revision++;
        highestRevision.clear();
        return null;
      }
      if (sourceEvent(listing)) {
        const highest = highestRevision.get(listing.productId) ?? 0;
        if (listing.productRevision <= highest) return null;
        if (persistence && !persistence.withdraw(listing.productRevision)) return null;
        highestRevision.set(listing.productId, listing.productRevision);
        if (source?.productId === listing.productId) { source = null; campaign = null; revision++; }
        return null;
      }
      if (!validProduct(listing)) throw new TypeError("Invalid published listing");
      const highest = highestRevision.get(listing.productId) ?? 0;
      if (listing.productRevision <= highest) {
        if (source?.productId === listing.productId && source.productRevision === listing.productRevision) {
          const saved = persistence?.load();
          if (saved && (saved.withdrawn || saved.productRevision !== listing.productRevision)) return null;
          if (saved?.campaign && saved.campaign.revision > campaign.revision) {
            campaign = { ...saved.campaign };
            revision = campaign.revision;
          }
          return snapshot(campaign);
        }
        return null;
      }
      const saved = persistence?.load();
      if (saved && listing.productRevision < saved.productRevision) return null;
      if (saved?.withdrawn && listing.productRevision <= saved.productRevision) return null;
      const nextSource = {
        productId: listing.productId,
        productRevision: listing.productRevision,
        priceSen: listing.priceSen,
        unit: listing.unit.trim(),
        quantity: listing.quantity,
      };
      if (saved?.campaign && saved.productRevision === nextSource.productRevision) {
        source = nextSource;
        highestRevision.set(listing.productId, listing.productRevision);
        revision = Math.max(revision, saved.campaign.revision);
        campaign = { ...saved.campaign, approved: false };
        return snapshot(campaign);
      }
      const previousRevision = saved?.campaignRevision ?? revision;
      const nextCampaignRevision = Math.max(revision, previousRevision) + 1;
      const price = priceLabel(nextSource);
      const name = listing.name ?? "Matcha Cookies";
      const availability = listing.availability ?? "made_to_order";
      const status = availability === "unknown" ? "availability unknown" : availability.replaceAll("_", " ");
      const nextCampaign = {
        revision: nextCampaignRevision,
        caption: `${name} (${status}). ${price}.`,
        script: `Show ${name}. Display ${price} (${status}).`,
        imageIds: [],
        approved: false,
      };
      persist({ productRevision: nextSource.productRevision, campaign: nextCampaign }, saved?.campaignRevision ?? null);
      source = nextSource;
      campaign = nextCampaign;
      highestRevision.set(listing.productId, listing.productRevision);
      return snapshot(campaign);
    },
    edit(expectedRevision, changes) {
      requireCurrent(expectedRevision);
      if (!changes || typeof changes !== "object" || Array.isArray(changes))
        throw new TypeError("Invalid campaign edits");
      const keys = Object.keys(changes);
      if (!keys.length || keys.some((key) => !["caption", "script", "imageIds"].includes(key)))
        throw new TypeError("Invalid campaign edit fields");
      if (
        Object.hasOwn(changes, "caption") &&
        (typeof changes.caption !== "string" || changes.caption.length > MAX_CAPTION)
      )
        throw new TypeError("Invalid caption");
      if (
        Object.hasOwn(changes, "script") &&
        (typeof changes.script !== "string" || changes.script.length > MAX_SCRIPT)
      )
        throw new TypeError("Invalid script");
      if (
        Object.hasOwn(changes, "imageIds") &&
        (!Array.isArray(changes.imageIds) ||
          changes.imageIds.length > IMAGE_IDS.size ||
          changes.imageIds.some((id) => !IMAGE_IDS.has(id)) ||
          new Set(changes.imageIds).size !== changes.imageIds.length)
      )
        throw new TypeError("Invalid image selection");
      const previousRevision = campaign.revision;
      const nextCampaign = {
        ...campaign,
        ...changes,
        imageIds: changes.imageIds ? [...changes.imageIds] : [...campaign.imageIds],
        revision: revision + 1,
        approved: false,
      };
      persist({ productRevision: source.productRevision, campaign: nextCampaign }, previousRevision);
      campaign = nextCampaign;
      return snapshot(campaign);
    },
    approve(expectedRevision) {
      requireCurrent(expectedRevision);
      if (!campaign.caption.trim()) throw new Error("Caption must not be blank");
      const previousRevision = campaign.revision;
      const nextCampaign = { ...campaign, revision: revision + 1, approved: true };
      persist({ productRevision: source.productRevision, campaign: nextCampaign }, previousRevision);
      campaign = nextCampaign;
      return snapshot(campaign);
    },
    export(expectedRevision) {
      requireCurrent(expectedRevision);
      if (!campaign.approved || !source) throw new Error("Current campaign must be approved");
      return [
        campaign.caption,
        campaign.script,
        `Source price: ${priceLabel(source)}`,
        `Mock images: ${campaign.imageIds.length ? campaign.imageIds.join(", ") : "none"}`,
      ].join("\n\n");
    },
  };
}
