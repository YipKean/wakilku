import { mkdir, rename, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { rehearsalFile, seedCatalogue } from "./catalogue.mjs";

const action = process.argv[2];
if (!["reset", "withdraw"].includes(action)) throw new Error("Choose reset or withdraw");
const catalogue = await seedCatalogue({ cookieVariants: true });
if (action === "withdraw") catalogue.products[0].status = "unpublished";
await mkdir(new URL(".", rehearsalFile), { recursive: true });
const temporary = new URL(randomUUID() + ".tmp", rehearsalFile);
await writeFile(temporary, JSON.stringify(catalogue, null, 2));
await rename(temporary, rehearsalFile);
console.log("Rehearsal listing is " + catalogue.products[0].status + ". Start the server with WAKILKU_REHEARSAL=1 to use this catalogue.");
