import { StoreGrid } from "@/components/shop/stores";

export const metadata = { title: "Do'konlar" };

export default function StoresPage() {
  return <div className="wrap section"><h1 className="listing-title">Do'konlar</h1><StoreGrid /></div>;
}
