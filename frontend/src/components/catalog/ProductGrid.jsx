import { ProductCard } from './ProductCard';

export function ProductGrid({ products, className = '' }) {
  return (
    <div className={`store-product-grid ${className}`.trim()}>
      {products.map((product) => (
        <ProductCard key={product.id} product={product} />
      ))}
    </div>
  );
}
