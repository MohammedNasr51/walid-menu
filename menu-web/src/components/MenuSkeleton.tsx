export function MenuSkeleton() {
  return <div className="shell loading"><div className="skeleton hero-placeholder" /><div className="menu-layout"><div className="skeleton sidebar-placeholder" /><div className="product-grid">{[1, 2, 3, 4].map((item) => <div className="skeleton card-placeholder" key={item} />)}</div></div></div>;
}
