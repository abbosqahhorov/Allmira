import { CartView } from "@/components/shop/cart-view";

export const metadata = { title: "Savat", robots: { index: false } };

export default function CartPage() {
  return <div className="wrap section"><h1 className="listing-title">Savat</h1><CartView /></div>;
}
