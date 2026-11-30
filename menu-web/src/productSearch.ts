import type { Product } from "./types";

export function filterProducts(products: Product[], selectedCategoryId: string, search: string): Product[] {
  const query = search.trim().toLocaleLowerCase();
  return products.filter((product) => {
    if (!query) return product.categoryId === selectedCategoryId;
    return `${product.name.ar} ${product.name.en} ${product.description.ar} ${product.description.en}`
      .toLocaleLowerCase().includes(query);
  });
}
