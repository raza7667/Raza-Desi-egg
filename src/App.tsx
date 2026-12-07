import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { CheckCircle2, MessageCircle, Truck, X } from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard.tsx';
import { CartDrawer } from './components/CartDrawer.tsx';
import { CheckoutModal } from './components/CheckoutModal.tsx';
import { CustomerStorefront } from './components/CustomerStorefront.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { OrderTrackingModal } from './components/OrderTrackingModal.tsx';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton.tsx';
import { DEFAULT_BUSINESS_SETTINGS, DEFAULT_PRODUCTS } from './lib/defaults.ts';
import { auth, testFirestoreConnection } from './lib/firebase.ts';
import { calculateBill, formatINR } from './lib/pricing.ts';
import {
  subscribeBusinessSettings,
  subscribeCoupons,
  subscribeOffers,
  subscribeProducts,
  subscribeReviews,
} from './lib/storeService.ts';
import type {
  BillSummary,
  BusinessSettings,
  CartItem,
  Coupon,
  Offer,
  Product,
  Review,
} from './types.ts';

interface TrackedOrderMeta {
  orderCode: string;
  trackingId: string;
  whatsappUrl?: string;
}

const CART_STORAGE_KEY = 'raja_anda_cart_v1';
const TRACKING_STORAGE_KEY = 'raja_anda_tracking_v1';

export default function App() {
  const [route, setRoute] = useState<'store' | 'admin'>(() =>
    window.location.pathname.startsWith('/admin') ? 'admin' : 'store'
  );

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [products, setProducts] = useState<Product[]>(DEFAULT_PRODUCTS);
  const [hasLiveProducts, setHasLiveProducts] = useState(false);
  const [settings, setSettings] = useState<BusinessSettings>(DEFAULT_BUSINESS_SETTINGS);
  const [hasLiveSettings, setHasLiveSettings] = useState(false);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);

  const [cartItems, setCartItems] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as CartItem[]) : [];
    } catch {
      return [];
    }
  });
  const [couponCode, setCouponCode] = useState('');

  const [recentOrders, setRecentOrders] = useState<TrackedOrderMeta[]>(() => {
    try {
      const saved = localStorage.getItem(TRACKING_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as TrackedOrderMeta[]) : [];
    } catch {
      return [];
    }
  });
  const [activeTrackingId, setActiveTrackingId] = useState<string | null>(null);

  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [trackingOpen, setTrackingOpen] = useState(false);
  const [orderConfirmedBanner, setOrderConfirmedBanner] = useState<{
    orderCode: string;
    trackingId: string;
    whatsappUrl: string;
    bill: BillSummary;
  } | null>(null);

  useEffect(() => {
    testFirestoreConnection();
    const unsubAuth = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
    return () => unsubAuth();
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setRoute(window.location.pathname.startsWith('/admin') ? 'admin' : 'store');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const unsubProducts = subscribeProducts((list, live) => {
      setProducts(list);
      setHasLiveProducts(live);
    });
    const unsubSettings = subscribeBusinessSettings((s, live) => {
      setSettings(s);
      setHasLiveSettings(live);
    });
    const unsubOffers = subscribeOffers(setOffers);
    const unsubCoupons = subscribeCoupons(route === 'admin', setCoupons);
    const unsubReviews = subscribeReviews(route === 'admin', setReviews);

    return () => {
      unsubProducts();
      unsubSettings();
      unsubOffers();
      unsubCoupons();
      unsubReviews();
    };
  }, [route]);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cartItems));
    } catch {
      // Ignore storage quota errors
    }
  }, [cartItems]);

  useEffect(() => {
    try {
      localStorage.setItem(TRACKING_STORAGE_KEY, JSON.stringify(recentOrders.slice(0, 10)));
    } catch {
      // Ignore storage quota errors
    }
  }, [recentOrders]);

  const navigateTo = (target: 'store' | 'admin') => {
    const nextPath = target === 'admin' ? '/admin' : '/';
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setRoute(target);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const activeCoupon = useMemo(
    () =>
      couponCode
        ? coupons.find((c) => c.code.toUpperCase() === couponCode.toUpperCase() && c.isActive) ||
          null
        : null,
    [couponCode, coupons]
  );

  const bill = useMemo(
    () => calculateBill(cartItems, products, settings, activeCoupon),
    [cartItems, products, settings, activeCoupon]
  );

  const handleAddToCart = (product: Product, quantity: number, weightKg: number) => {
    setCartItems((prev) => {
      const idx = prev.findIndex((item) => item.productId === product.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = {
          ...next[idx],
          unitPrice: product.price,
          quantity: Math.min(5000, next[idx].quantity + quantity),
          weightKg: product.isWeightBased ? weightKg : 0,
        };
        return next;
      }
      return [
        ...prev,
        {
          productId: product.id,
          name: product.name,
          unitPrice: product.price,
          imageUrl: product.imageUrl,
          quantity,
          isWeightBased: product.isWeightBased,
          weightKg: product.isWeightBased ? weightKg : 0,
        },
      ];
    });
  };

  const handleUpdateQuantity = (productId: string, quantity: number) => {
    if (quantity <= 0) {
      setCartItems((prev) => prev.filter((item) => item.productId !== productId));
      return;
    }
    setCartItems((prev) =>
      prev.map((item) =>
        item.productId === productId ? { ...item, quantity: Math.min(5000, quantity) } : item
      )
    );
  };

  const handleUpdateWeight = (productId: string, weightKg: number) => {
    setCartItems((prev) =>
      prev.map((item) => (item.productId === productId ? { ...item, weightKg } : item))
    );
  };

  const handleRemoveItem = (productId: string) => {
    setCartItems((prev) => prev.filter((item) => item.productId !== productId));
  };

  const handleOrderSuccess = (result: {
    orderId: string;
    orderCode: string;
    trackingId: string;
    whatsappUrl: string;
    bill: BillSummary;
  }) => {
    setCheckoutOpen(false);
    setCartOpen(false);
    setCartItems([]);
    setCouponCode('');

    const meta: TrackedOrderMeta = {
      orderCode: result.orderCode,
      trackingId: result.trackingId,
      whatsappUrl: result.whatsappUrl,
    };
    setRecentOrders((prev) => [meta, ...prev.filter((o) => o.trackingId !== result.trackingId)]);
    setActiveTrackingId(result.trackingId);
    setOrderConfirmedBanner(result);
  };

  return (
    <ErrorBoundary>
      <OfflineIndicator />

      {route === 'admin' ? (
        <AdminDashboard
          user={user}
          authReady={authReady}
          products={products}
          hasLiveProducts={hasLiveProducts}
          settings={settings}
          hasLiveSettings={hasLiveSettings}
          offers={offers}
          coupons={coupons}
          reviews={reviews}
          onBackToStore={() => navigateTo('store')}
        />
      ) : (
        <>
          <CustomerStorefront
            products={products}
            settings={settings}
            offers={offers}
            coupons={coupons}
            reviews={reviews}
            cartItems={cartItems}
            bill={bill}
            onAddToCart={handleAddToCart}
            onOpenCart={() => setCartOpen(true)}
            onOpenTracking={() => setTrackingOpen(true)}
            onNavigateAdmin={() => navigateTo('admin')}
          />

          <CartDrawer
            isOpen={cartOpen}
            onClose={() => setCartOpen(false)}
            cartItems={cartItems}
            bill={bill}
            settings={settings}
            coupons={coupons}
            couponCode={couponCode}
            onCouponCodeChange={setCouponCode}
            onUpdateQuantity={handleUpdateQuantity}
            onUpdateWeight={handleUpdateWeight}
            onRemoveItem={handleRemoveItem}
            onProceedToCheckout={() => {
              setCartOpen(false);
              setCheckoutOpen(true);
            }}
          />

          <CheckoutModal
            isOpen={checkoutOpen}
            onClose={() => setCheckoutOpen(false)}
            cartItems={cartItems}
            bill={bill}
            settings={settings}
            couponCode={couponCode}
            onOrderSuccess={handleOrderSuccess}
          />

          <OrderTrackingModal
            isOpen={trackingOpen}
            onClose={() => setTrackingOpen(false)}
            recentOrders={recentOrders}
            activeTrackingId={activeTrackingId}
            onSelectTrackingId={setActiveTrackingId}
          />

          {orderConfirmedBanner && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4"
              role="dialog"
              aria-modal="true"
              aria-label="Order Confirmed"
            >
              <div className="w-full max-w-md rounded-3xl bg-[#FAF7F0] text-[#12231B] border border-[#E5A93C]/50 p-6 shadow-2xl space-y-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-emerald-700 text-white flex items-center justify-center shrink-0">
                      <CheckCircle2 className="w-6 h-6" />
                    </div>
                    <div>
                      <h2 className="font-display text-xl font-bold text-[#0E291D]">
                        Order Placed Successfully!
                      </h2>
                      <p className="text-xs font-mono font-semibold text-[#A67010]">
                        Order ID: {orderConfirmedBanner.orderCode}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOrderConfirmedBanner(null)}
                    aria-label="Close confirmation"
                    className="p-2 rounded-lg text-[#4A5D53] hover:bg-black/5"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="rounded-2xl bg-white border border-[#0E291D]/10 p-4 text-sm space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-[#4A5D53]">Items</span>
                    <span className="font-mono font-semibold tabular-nums">
                      {orderConfirmedBanner.bill.totalQuantity}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#4A5D53]">Final Payable</span>
                    <span className="font-mono font-bold tabular-nums text-[#0E291D]">
                      {formatINR(orderConfirmedBanner.bill.finalTotal)}
                    </span>
                  </div>
                </div>

                <p className="text-xs text-[#4A5D53] leading-relaxed">
                  Your order has been saved to Raja Anda Dukaan. If WhatsApp did not open automatically, tap below to send your pre-filled order message.
                </p>

                <div className="flex flex-col gap-2.5">
                  <a
                    href={orderConfirmedBanner.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full min-h-[46px] rounded-xl bg-emerald-700 text-white font-semibold text-sm flex items-center justify-center gap-2 hover:bg-emerald-800 transition-colors"
                  >
                    <MessageCircle className="w-4 h-4" />
                    Open WhatsApp Order Message
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      setOrderConfirmedBanner(null);
                      setTrackingOpen(true);
                    }}
                    className="w-full min-h-[44px] rounded-xl bg-[#0E291D] text-[#F0B941] font-semibold text-sm flex items-center justify-center gap-2 hover:bg-[#163B2A] transition-colors"
                  >
                    <Truck className="w-4 h-4" />
                    Track Live Order Status
                  </button>
                </div>
              </div>
            </div>
          )}

          <PWAInstallButton />
        </>
      )}
    </ErrorBoundary>
  );
}
