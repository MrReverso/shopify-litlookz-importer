import { extractLitlookzProduct } from "../src/lib/litlookz/product";
import { parseSourceUrl } from "../src/lib/source-url";

async function main() {
  const input = process.argv[2];
  if (!input)
    throw new Error(
      'Usage: npm run inspect:litlookz -- "https://www.litlookzstudio.com/products/example"',
    );
  const parsed = parseSourceUrl(input);
  if (parsed.type !== "PRODUCT")
    throw new Error(
      "Only product URLs are supported by this inspection command.",
    );
  const product = await extractLitlookzProduct(parsed.handle);
  console.log(
    JSON.stringify(
      {
        title: product.title,
        handle: product.handle,
        sourceProductId: product.sourceProductId,
        optionSummary: product.options.map((option) => ({
          name: option.name,
          values: option.values,
        })),
        variantCount: product.variants.length,
        imageCount: product.images.length,
        pricePreview: product.variants
          .slice(0, 3)
          .map((variant) => ({
            title: variant.title,
            price: variant.price,
            compareAtPrice: variant.compareAtPrice,
          })),
      },
      null,
      2,
    ),
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Inspection failed.");
  process.exit(1);
});
