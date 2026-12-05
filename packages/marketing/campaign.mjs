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
      ["published", "productId", "productRevision", "priceSen", "unit", "quantity"].includes(key),
    ) &&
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

export function createCampaign() {
  let revision = 0;
  let campaign = null;
  let source = null;
  const highestRevision = new Map();

  const nextRevision = () => ++revision;
  const requireCurrent = (expected) => {
    if (!campaign || !Number.isSafeInteger(expected) || expected !== campaign.revision)
      throw new Error("Stale campaign revision");
  };

  return {
    sync(listing) {
      if (listing?.published === false && listing.productId === undefined) {
        source = null;
        campaign = null;
        nextRevision();
        highestRevision.clear();
        return null;
      }
      if (sourceEvent(listing)) {
        const highest = highestRevision.get(listing.productId) ?? 0;
        if (listing.productRevision <= highest) return null;
        highestRevision.set(listing.productId, listing.productRevision);
        if (source?.productId === listing.productId) {
          source = null;
          campaign = null;
          nextRevision();
        }
        return null;
      }
      if (!validProduct(listing)) throw new TypeError("Invalid published listing");
      const highest = highestRevision.get(listing.productId) ?? 0;
      if (listing.productRevision <= highest) {
        if (source?.productId === listing.productId && source.productRevision === listing.productRevision)
          return snapshot(campaign);
        return null;
      }
      highestRevision.set(listing.productId, listing.productRevision);
      source = {
        productId: listing.productId,
        productRevision: listing.productRevision,
        priceSen: listing.priceSen,
        unit: listing.unit.trim(),
        quantity: listing.quantity,
      };
      const price = `${formatPrice(source.priceSen)} per ${source.unit} of ${source.quantity}`;
      campaign = {
        revision: nextRevision(),
        caption: `Our Matcha Cookies are made to order. ${price}.`,
        script: `Show the Matcha Cookies box. On-screen text: ${price}. End with a clear shot of the packed cookies.`,
        imageIds: [],
        approved: false,
      };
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
      campaign = {
        ...campaign,
        ...changes,
        imageIds: changes.imageIds ? [...changes.imageIds] : [...campaign.imageIds],
        revision: nextRevision(),
        approved: false,
      };
      return snapshot(campaign);
    },
    approve(expectedRevision) {
      requireCurrent(expectedRevision);
      if (!campaign.caption.trim()) throw new Error("Caption must not be blank");
      campaign = { ...campaign, revision: nextRevision(), approved: true };
      return snapshot(campaign);
    },
    export(expectedRevision) {
      requireCurrent(expectedRevision);
      if (!campaign.approved || !source) throw new Error("Current campaign must be approved");
      return [
        campaign.caption,
        campaign.script,
        `Source price: ${formatPrice(source.priceSen)} per ${source.unit} of ${source.quantity}`,
        `Mock images: ${campaign.imageIds.length ? campaign.imageIds.join(", ") : "none"}`,
      ].join("\n\n");
    },
  };
}
