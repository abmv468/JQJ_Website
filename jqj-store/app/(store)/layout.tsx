import { CartProvider } from "@/context/CartContext";
import { ShopExperienceProvider } from "@/context/ShopExperienceContext";
import StoreShell from "@/components/layout/StoreShell";

export default function StoreLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <CartProvider>
      <ShopExperienceProvider>
        <StoreShell>{children}</StoreShell>
      </ShopExperienceProvider>
    </CartProvider>
  );
}
