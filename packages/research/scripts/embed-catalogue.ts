// Embeds skills and roles that have no embedding. Add --all after changing the embedding model.
import { getDb } from "@skillpath/db";
import { embeddingsFromEnv } from "@skillpath/llm";
import { embedCatalogue } from "../src/embed";

const all = process.argv.includes("--all");
const done = await embedCatalogue(getDb(), embeddingsFromEnv(), { all });
console.log("embedded:", JSON.stringify(done));
process.exit(0);
