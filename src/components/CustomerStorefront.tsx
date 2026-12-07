import React, { useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Flame,
  HeartHandshake,
  MapPin,
  MessageCircle,
  Minus,
  Phone,
  Plus,
  Scale,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Tag,
  Truck,
  UtensilsCrossed,
} from 'lucide-react';
import { HERO_BANNER_IMAGE } from '../lib/defaults.ts';
import { calculateWeightCharge, formatINR } from '../lib/pricing.ts';
import { submitCustomerReview } from '../lib/storeService.ts';
import type {
  BillSummary,
  BusinessSettings,
  CartItem,
  Coupon,
  Offer,
  Product,
  Review,
} from '../types.ts';
import { BrandLogo } from './BrandLogo.tsx';

interface CustomerStorefrontProps {
  products: Product[];
  settings: BusinessSettings;
  offers: Offer[];
  coupons: Coupon[];
  reviews: Review[];
  cartItems: CartItem[];
  bill: BillSummary;
  onAddToCart: (product: Product, quantity: number, weightKg: number) => void;
  onOpenCart: () => void;
  onOpenTracking: () => void;
  onNavigateAdmin: () => void;
}

const ProductCardImage: React.FC<{ src: string; alt: string }> = ({ src, alt }) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div className="w-full h-full bg-gradient-to-br from-[#0E291D] via-[#163B2A] to-[#091D14] flex flex-col items-center justify-center p-4 text-center">
        <UtensilsCrossed className="w-8 h-8 text-[#F0B941] mb-2" />
        <span className="font-display text-sm text-[#FAF7F0]">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-103"
    />
  );
};

export const CustomerStorefront: React.FC<CustomerStorefrontProps> = ({
  products,
  settings,
  offers,
  coupons,
  reviews,
  bill,
  onAddToCart,
  onOpenCart,
  onOpenTracking,
  onNavigateAdmin,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [cardQuantities, setCardQuantities] = useState<Record<string, number>>({});
  const [cardWeights, setCardWeights] = useState<Record<string, number>>({});
  const [justAddedId, setJustAddedId] = useState<string | null>(null);

  // Review form state
  const [revName, setRevName] = useState('');
  const [revArea, setRevArea] = useState('');
  const [revRating, setRevRating] = useState(5);
  const [revComment, setRevComment] = useState('');
  const [revSubmitting, setRevSubmitting] = useState(false);
  const [revSuccess, setRevSuccess] = useState('');
  const [revError, setRevError] = useState('');

  const visibleProducts = useMemo(() => {
    return products
      .filter((p) => p.isAvailable)
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [products]);

  const categories = useMemo(() => {
    const cats = Array.from(new Set(visibleProducts.map((p) => p.category).filter(Boolean)));
    return ['All', ...cats];
  }, [visibleProducts]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return visibleProducts.filter((p) => {
      const catMatch = selectedCategory === 'All' || p.category === selectedCategory;
      const textMatch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q);
      return catMatch && textMatch;
    });
  }, [visibleProducts, selectedCategory, searchQuery]);

  const featuredProducts = useMemo(
    () => visibleProducts.filter((p) => p.isFeatured).slice(0, 3),
    [visibleProducts]
  );

  const activeOffers = useMemo(() => offers.filter((o) => o.isActive), [offers]);
  const activeCoupons = useMemo(() => coupons.filter((c) => c.isActive), [coupons]);

  const whatsappDigits = settings.whatsappNumber.replace(/\D/g, '');
  const whatsappPhone = whatsappDigits.length === 10 ? `91${whatsappDigits}` : whatsappDigits;
  const whatsappChatUrl = `https://wa.me/${whatsappPhone}?text=${encodeURIComponent(
    'Namaste Raja Anda Dukaan! I would like to place an order.'
  )}`;

  const getQty = (id: string) => cardQuantities[id] ?? 1;
  const setQty = (id: string, val: number) => {
    const safe = Math.max(1, Math.min(5000, Math.floor(val || 1)));
    setCardQuantities((prev) => ({ ...prev, [id]: safe }));
  };

  const getWeight = (p: Product) =>
    cardWeights[p.id] ?? (p.defaultWeightKg > 0 ? p.defaultWeightKg : 1);
  const setWeight = (id: string, val: number) => {
    const safe = Math.max(0.25, Math.min(500, val || 0));
    setCardWeights((prev) => ({ ...prev, [id]: safe }));
  };

  const handleAdd = (product: Product) => {
    if (product.isSoldOut || !product.isAvailable) return;
    const qty = getQty(product.id);
    const weight = product.isWeightBased ? getWeight(product) : 0;
    onAddToCart(product, qty, weight);
    setJustAddedId(product.id);
    window.setTimeout(() => {
      setJustAddedId((curr) => (curr === product.id ? null : curr));
    }, 1200);
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRevError('');
    setRevSuccess('');
    if (revName.trim().length < 2 || revComment.trim().length < 3) {
      setRevError('Please provide your name and a short review.');
      return;
    }
    setRevSubmitting(true);
    try {
      await submitCustomerReview({
        customerName: revName,
        area: revArea || 'Gaya',
        rating: revRating,
        comment: revComment,
      });
      setRevName('');
      setRevArea('');
      setRevRating(5);
      setRevComment('');
      setRevSuccess('Thank you! Your review has been sent to the owner for approval.');
    } catch {
      setRevError('Could not submit review right now. Please try again.');
    } finally {
      setRevSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF7F0] text-[#12231B] pb-16 md:pb-0">
      {/* 1. Top Navigation Bar (Strict 3-Zone Contract) */}
      <header className="sticky top-0 z-40 h-14 md:h-16 bg-[#0E291D]/95 backdrop-blur-md border-b border-[#E5A93C]/25">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          <a href="#top" className="whitespace-nowrap shrink-0">
            <BrandLogo size="sm" variant="light" />
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#FAF7F0]/85">
            <a href="#menu" className="hover:text-[#F0B941] transition-colors whitespace-nowrap shrink-0">
              Menu
            </a>
            <a href="#offers" className="hover:text-[#F0B941] transition-colors whitespace-nowrap shrink-0">
              Offers
            </a>
            <a href="#why-us" className="hover:text-[#F0B941] transition-colors whitespace-nowrap shrink-0">
              Why Us
            </a>
            <a href="#reviews" className="hover:text-[#F0B941] transition-colors whitespace-nowrap shrink-0">
              Reviews
            </a>
            <a href="#contact" className="hover:text-[#F0B941] transition-colors whitespace-nowrap shrink-0">
              Contact
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onOpenCart}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#E5A93C] text-[#0E291D] font-bold text-xs sm:text-sm inline-flex items-center gap-2 hover:bg-[#F0B941] transition-colors whitespace-nowrap shrink-0 shadow-sm"
            >
              <ShoppingBag className="w-4 h-4" />
              <span className="font-mono tabular-nums">
                {bill.totalQuantity > 0
                  ? `${bill.totalQuantity} · ${formatINR(bill.finalTotal)}`
                  : 'Cart'}
              </span>
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* 2. Royal Hero Banner */}
        <section className="bg-[#0E291D] text-[#FAF7F0] border-b border-[#E5A93C]/20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-14 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-5">
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#F0B941]">
                <span>Pani Tanki, Gaya, Bihar</span>
                <span aria-hidden="true">·</span>
                <span>
                  {settings.deliveryAvailable ? 'Home Delivery Available' : 'Store Pickup Available'}
                </span>
                <span aria-hidden="true">·</span>
                <span>{settings.isOpen ? `Open (${settings.openingTime} – ${settings.closingTime})` : 'Currently Closed'}</span>
              </div>

              <div className="space-y-3">
                <p className="text-lg sm:text-xl font-semibold text-[#F0B941] tracking-normal">
                  {settings.taglineHindi}
                </p>
                <h1 className="font-display text-3xl sm:text-5xl font-bold leading-tight text-balance text-[#FAF7F0]">
                  Royal Desi Egg Kitchen, Cooked Fresh to Order
                </h1>
                <p className="text-sm sm:text-base text-[#FAF7F0]/80 max-w-xl leading-relaxed">
                  {settings.taglineEnglish}. Hot masala omelettes, sizzling Anda Bhurji, spiced boiled eggs, and golden poached half-fry delivered straight from Pani Tanki, Gaya.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href="#menu"
                  className="min-h-[46px] px-6 py-2.5 rounded-xl bg-[#E5A93C] text-[#0E291D] font-bold text-sm inline-flex items-center gap-2 hover:bg-[#F0B941] transition-colors whitespace-nowrap shadow-lg"
                >
                  <UtensilsCrossed className="w-4 h-4" />
                  Order Now
                </a>
                <a
                  href="#menu"
                  className="min-h-[46px] px-5 py-2.5 rounded-xl border border-[#FAF7F0]/25 text-[#FAF7F0] font-semibold text-sm inline-flex items-center gap-2 hover:bg-white/10 transition-colors whitespace-nowrap"
                >
                  View Menu
                </a>
                <a
                  href={whatsappChatUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[46px] px-5 py-2.5 rounded-xl bg-emerald-700 text-white font-semibold text-sm inline-flex items-center gap-2 hover:bg-emerald-600 transition-colors whitespace-nowrap"
                >
                  <MessageCircle className="w-4 h-4" />
                  WhatsApp Order
                </a>
              </div>

              <div className="pt-3 border-t border-white/10 grid grid-cols-3 gap-4 text-xs sm:text-sm">
                <div>
                  <span className="block font-mono font-bold text-base sm:text-lg text-[#F0B941] tabular-nums">
                    ₹20+
                  </span>
                  <span className="text-[#FAF7F0]/70">Fresh Egg Plates</span>
                </div>
                <div>
                  <span className="block font-mono font-bold text-base sm:text-lg text-[#F0B941]">
                    100% Fresh
                  </span>
                  <span className="text-[#FAF7F0]/70">Made on Order</span>
                </div>
                <div>
                  <span className="block font-mono font-bold text-base sm:text-lg text-[#F0B941] tabular-nums">
                    823002
                  </span>
                  <span className="text-[#FAF7F0]/70">Pani Tanki, Gaya</span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 flex">
              <div className="relative w-full rounded-3xl overflow-hidden border border-[#E5A93C]/30 shadow-2xl min-h-[260px] lg:min-h-[400px]">
                <img
                  src={HERO_BANNER_IMAGE}
                  alt="Raja Anda Dukaan fresh Indian masala omelette with buttered pav and mint chutney"
                  referrerPolicy="no-referrer"
                  className="w-full h-full lg:h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#091D14]/85 via-transparent to-transparent" />
                <div className="absolute bottom-4 left-4 right-4 flex items-end justify-between gap-4 text-[#FAF7F0]">
                  <div>
                    <p className="text-xs text-[#F0B941] font-semibold">Signature Kitchen Platter</p>
                    <p className="font-display text-lg font-bold">Hot Masala Omelette &amp; Desi Spices</p>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenTracking}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#FAF7F0]/15 backdrop-blur-md border border-white/20 text-xs font-semibold text-white hover:bg-[#FAF7F0]/25 transition-colors whitespace-nowrap"
                  >
                    Track Order
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Featured Favorites Strip */}
        {featuredProducts.length > 0 && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-10 pb-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-5">
              <div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0E291D]">
                  Royal Kitchen Favorites
                </h2>
                <p className="text-sm text-[#4A5D53] mt-1">Most-ordered egg dishes from Pani Tanki</p>
              </div>
              <a href="#menu" className="text-sm font-semibold text-[#0E291D] hover:text-[#A67010] underline">
                See Full Menu
              </a>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {featuredProducts.map((item) => (
                <div
                  key={`feat-${item.id}`}
                  className="rounded-2xl bg-white border border-[#0E291D]/10 p-3.5 flex items-center gap-4 shadow-xs hover:shadow-md transition-shadow"
                >
                  <div className="w-20 h-20 rounded-xl overflow-hidden shrink-0">
                    <ProductCardImage src={item.imageUrl} alt={item.name} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-semibold text-sm text-[#0E291D] truncate">{item.name}</h3>
                    <p className="font-mono font-bold text-sm text-[#A67010] tabular-nums mt-0.5">
                      {formatINR(item.price)}
                    </p>
                    <button
                      type="button"
                      disabled={item.isSoldOut}
                      onClick={() => handleAdd(item)}
                      className="mt-2 min-h-[36px] px-3 rounded-lg bg-[#0E291D] text-[#F0B941] text-xs font-semibold hover:bg-[#163B2A] disabled:opacity-50 transition-colors"
                    >
                      {item.isSoldOut ? 'Sold Out' : 'Quick Add'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* 4. Full Food Menu */}
        <section id="menu" className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-7">
            <div>
              <h2 className="font-display text-2xl sm:text-4xl font-bold text-[#0E291D]">
                Fresh Egg Menu
              </h2>
              <p className="text-sm text-[#4A5D53] mt-1">
                Pick your plate, set custom quantities (1, 5, 10, 20+), and add directly to your basket.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-[#4A5D53] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search omelette, bhurji, poach..."
                  className="w-full sm:w-64 min-h-[44px] pl-10 pr-4 rounded-xl border border-[#0E291D]/20 bg-white text-sm focus:outline-none focus:border-[#0E291D]"
                />
              </div>
            </div>
          </div>

          {/* Interactive Category Filter Controls */}
          <div className="flex items-center gap-2 overflow-x-auto pb-3 mb-6">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  selectedCategory === cat
                    ? 'bg-[#0E291D] text-[#F0B941]'
                    : 'bg-white text-[#12231B] border border-[#0E291D]/15 hover:border-[#0E291D]/40'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {filteredProducts.length === 0 ? (
            <div className="rounded-2xl bg-white border border-[#0E291D]/10 p-10 text-center text-[#4A5D53]">
              No matching menu items found. Try another search or category.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredProducts.map((product) => {
                const qty = getQty(product.id);
                const weightKg = getWeight(product);
                const weightExtra = calculateWeightCharge(weightKg, product.isWeightBased, settings);
                const wasAdded = justAddedId === product.id;

                return (
                  <article
                    key={product.id}
                    className="group rounded-2xl bg-white border border-[#0E291D]/12 overflow-hidden flex flex-col shadow-xs hover:shadow-md transition-all"
                  >
                    <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#0E291D]/5">
                      <ProductCardImage src={product.imageUrl} alt={product.name} />
                      {product.isSoldOut && (
                        <div className="absolute inset-0 bg-black/55 flex items-center justify-center">
                          <span className="px-4 py-1.5 rounded-xl bg-[#B91C1C] text-white text-xs font-bold tracking-wide">
                            Currently Sold Out
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2 text-xs text-[#4A5D53]">
                          <span>{product.category}</span>
                          <span aria-hidden="true">·</span>
                          <span className={product.isSoldOut ? 'text-[#B91C1C] font-semibold' : 'text-emerald-700 font-medium'}>
                            {product.isSoldOut ? 'Sold Out' : 'Available'}
                          </span>
                          {product.isWeightBased && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#A67010] font-medium">Weight-based</span>
                            </>
                          )}
                        </div>

                        <div className="flex items-baseline justify-between gap-2">
                          <h3 className="font-display text-xl font-bold text-[#0E291D]">
                            {product.name}
                          </h3>
                          <span className="font-mono font-bold text-lg text-[#0E291D] tabular-nums shrink-0">
                            {formatINR(product.price)}
                          </span>
                        </div>

                        <p className="text-sm text-[#4A5D53] leading-relaxed line-clamp-2">
                          {product.description}
                        </p>
                      </div>

                      <div className="space-y-3 pt-2 border-t border-[#0E291D]/10">
                        {product.isWeightBased && (
                          <div className="rounded-xl bg-[#FAF7F0] p-2.5 space-y-1.5">
                            <div className="flex items-center justify-between text-xs">
                              <span className="inline-flex items-center gap-1 font-semibold text-[#0E291D]">
                                <Scale className="w-3.5 h-3.5 text-[#A67010]" />
                                Select Weight (kg)
                              </span>
                              <span className="font-mono tabular-nums text-[#A67010]">
                                {settings.weightChargeEnabled
                                  ? `+${formatINR(weightExtra)} (${formatINR(settings.weightChargePerKg)}/kg)`
                                  : 'No weight fee'}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {[1, 2, 3, 5].map((preset) => (
                                <button
                                  key={preset}
                                  type="button"
                                  onClick={() => setWeight(product.id, preset)}
                                  className={`px-2 py-1 text-xs font-mono rounded-lg border ${
                                    weightKg === preset
                                      ? 'bg-[#0E291D] text-[#F0B941] border-[#0E291D]'
                                      : 'bg-white text-[#12231B] border-[#0E291D]/15'
                                  }`}
                                >
                                  {preset}kg
                                </button>
                              ))}
                              <input
                                type="number"
                                step="0.25"
                                min="0.25"
                                max="500"
                                value={weightKg}
                                onChange={(e) => setWeight(product.id, parseFloat(e.target.value))}
                                aria-label={`Weight in kg for ${product.name}`}
                                className="w-16 px-2 py-1 text-xs font-mono tabular-nums rounded-lg border border-[#0E291D]/20 bg-white"
                              />
                            </div>
                          </div>
                        )}

                        <div className="flex items-center gap-2.5">
                          <div className="inline-flex items-center rounded-xl border border-[#0E291D]/20 bg-[#FAF7F0] shrink-0">
                            <button
                              type="button"
                              onClick={() => setQty(product.id, qty - 1)}
                              aria-label={`Decrease ${product.name} quantity`}
                              className="w-10 h-11 flex items-center justify-center text-[#0E291D] hover:bg-[#0E291D]/10 rounded-l-xl"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <input
                              type="number"
                              min={1}
                              max={5000}
                              value={qty}
                              onChange={(e) => {
                                const val = parseInt(e.target.value, 10);
                                if (!Number.isNaN(val)) setQty(product.id, val);
                              }}
                              aria-label={`Quantity for ${product.name}`}
                              className="w-12 h-11 text-center text-sm font-mono font-bold tabular-nums bg-transparent text-[#0E291D] focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => setQty(product.id, qty + 1)}
                              aria-label={`Increase ${product.name} quantity`}
                              className="w-10 h-11 flex items-center justify-center text-[#0E291D] hover:bg-[#0E291D]/10 rounded-r-xl"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <button
                            type="button"
                            disabled={product.isSoldOut || !product.isAvailable}
                            onClick={() => handleAdd(product)}
                            className={`flex-1 min-h-[44px] px-4 rounded-xl font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
                              wasAdded
                                ? 'bg-emerald-700 text-white'
                                : 'bg-[#0E291D] text-[#F0B941] hover:bg-[#163B2A]'
                            } disabled:opacity-50 disabled:cursor-not-allowed`}
                          >
                            {wasAdded ? (
                              <>
                                <Check className="w-4 h-4" />
                                Added
                              </>
                            ) : product.isSoldOut ? (
                              'Sold Out'
                            ) : (
                              `Add · ${formatINR(product.price * qty + weightExtra)}`
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* 5. Owner-Configured Offers & Coupons */}
        <section id="offers" className="bg-[#0E291D] text-[#FAF7F0] py-12 border-y border-[#E5A93C]/20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#FAF7F0]">
                  Special Offers &amp; Combos
                </h2>
                <p className="text-sm text-[#FAF7F0]/75 mt-1">
                  Active seasonal combos and coupon codes published by Raja Anda Dukaan
                </p>
              </div>
            </div>

            {activeOffers.length === 0 && activeCoupons.length === 0 ? (
              <div className="rounded-2xl bg-[#163B2A] border border-[#E5A93C]/25 p-6 text-sm text-[#FAF7F0]/85 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <Sparkles className="w-5 h-5 text-[#F0B941] shrink-0" />
                  <span>
                    Fresh everyday royal menu prices are live! Whenever the owner activates special combos or coupon codes, they appear right here.
                  </span>
                </div>
                <a
                  href="#menu"
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-[#E5A93C] text-[#0E291D] text-xs font-bold whitespace-nowrap inline-flex items-center justify-center"
                >
                  Browse Daily Menu
                </a>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {activeOffers.map((offer) => (
                  <div
                    key={offer.id}
                    className="rounded-2xl bg-[#163B2A] border border-[#E5A93C]/35 p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs text-[#F0B941] font-semibold">
                        <span>{offer.badgeText || offer.offerType.toUpperCase()}</span>
                        {offer.validUntil && <span>Valid until {offer.validUntil}</span>}
                      </div>
                      <h3 className="font-display text-xl font-bold text-white">{offer.title}</h3>
                      <p className="text-sm text-[#FAF7F0]/80">{offer.subtitle}</p>
                    </div>
                    <div className="flex items-baseline justify-between pt-3 border-t border-white/10">
                      <div className="flex items-baseline gap-2">
                        <span className="font-mono text-xl font-bold text-[#F0B941] tabular-nums">
                          {formatINR(offer.comboPrice)}
                        </span>
                        {offer.originalPrice > offer.comboPrice && (
                          <span className="font-mono text-sm line-through text-[#FAF7F0]/50 tabular-nums">
                            {formatINR(offer.originalPrice)}
                          </span>
                        )}
                      </div>
                      <a
                        href="#menu"
                        className="text-xs font-semibold text-[#F0B941] hover:underline"
                      >
                        Order Now
                      </a>
                    </div>
                  </div>
                ))}

                {activeCoupons.map((cpn) => (
                  <div
                    key={cpn.id}
                    className="rounded-2xl bg-[#163B2A] border border-[#E5A93C]/35 p-5 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2 text-xs text-[#F0B941] font-semibold">
                        <Tag className="w-3.5 h-3.5" />
                        <span>COUPON CODE</span>
                      </div>
                      <p className="font-mono text-xl font-bold tracking-wider text-white">
                        {cpn.code}
                      </p>
                      <p className="text-sm text-[#FAF7F0]/80">{cpn.description}</p>
                    </div>
                    <p className="text-xs text-[#FAF7F0]/70 font-mono">
                      Save {cpn.discountType === 'flat' ? formatINR(cpn.discountValue) : `${cpn.discountValue}%`}
                      {cpn.minOrderAmount > 0 ? ` · Min order ${formatINR(cpn.minOrderAmount)}` : ''}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* 6. Why Choose Us & Quality / Hygiene */}
        <section id="why-us" className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
          <div className="max-w-2xl mb-8">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0E291D]">
              Why Gaya Loves Raja Anda Dukaan
            </h2>
            <p className="text-sm text-[#4A5D53] mt-1">
              Crafted with clean ingredients, authentic Bihari street masala, and warm hospitality.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              {
                icon: ShieldCheck,
                title: 'Hygienic Kitchen',
                desc: 'Cleaned iron tawa, fresh cooking oil, and covered prep counter maintained every hour.',
              },
              {
                icon: Flame,
                title: 'Cooked Hot on Order',
                desc: 'Every omelette, bhurji, and poach is seared fresh right after your order arrives.',
              },
              {
                icon: HeartHandshake,
                title: 'Honest Desi Taste',
                desc: 'Crisp red onions, green chillies, fresh coriander, and house-roasted jeera chaat masala.',
              },
              {
                icon: Truck,
                title: 'Pani Tanki Local Delivery',
                desc: settings.estimatedDeliveryTime
                  ? `Serving Gaya (${settings.estimatedDeliveryTime}) with live WhatsApp & GPS support.`
                  : 'Direct delivery from Pani Tanki, Gaya with optional live GPS pin sharing.',
              },
            ].map((item) => (
              <div
                key={item.title}
                className="rounded-2xl bg-white border border-[#0E291D]/10 p-5 space-y-2.5"
              >
                <div className="w-10 h-10 rounded-xl bg-[#0E291D] text-[#F0B941] flex items-center justify-center">
                  <item.icon className="w-5 h-5" />
                </div>
                <h3 className="font-display text-lg font-bold text-[#0E291D]">{item.title}</h3>
                <p className="text-sm text-[#4A5D53] leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 7. Customer Reviews + Submission */}
        <section id="reviews" className="max-w-7xl mx-auto px-4 sm:px-6 py-10 border-t border-[#0E291D]/10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-7 space-y-5">
              <div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0E291D]">
                  Customer Reviews
                </h2>
                <p className="text-sm text-[#4A5D53] mt-1">
                  Real feedback from egg lovers across Gaya, Bihar
                </p>
              </div>

              {reviews.length === 0 ? (
                <div className="rounded-2xl bg-white border border-[#0E291D]/10 p-6 text-sm text-[#4A5D53]">
                  No published reviews yet. Tried our omelette or Anda Bhurji? Share the first review using the form!
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {reviews.map((rev) => (
                    <div key={rev.id} className="rounded-2xl bg-white border border-[#0E291D]/10 p-4 space-y-2">
                      <div className="flex items-center gap-1 text-[#E5A93C]">
                        {Array.from({ length: rev.rating }).map((_, idx) => (
                          <Star key={idx} className="w-4 h-4 fill-current" />
                        ))}
                      </div>
                      <p className="text-sm text-[#12231B] leading-relaxed">“{rev.comment}”</p>
                      <p className="text-xs text-[#4A5D53] font-medium">
                        {rev.customerName} · {rev.area || 'Gaya'}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <form
              onSubmit={handleReviewSubmit}
              className="lg:col-span-5 rounded-2xl bg-white border border-[#0E291D]/12 p-5 space-y-3.5"
            >
              <h3 className="font-display text-lg font-bold text-[#0E291D]">Share Your Review</h3>
              {revSuccess && (
                <p className="text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl p-3">
                  {revSuccess}
                </p>
              )}
              {revError && (
                <p className="text-xs font-medium text-[#B91C1C] bg-[#B91C1C]/10 border border-[#B91C1C]/20 rounded-xl p-3">
                  {revError}
                </p>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={revName}
                  onChange={(e) => setRevName(e.target.value)}
                  placeholder="Your Name"
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#0E291D]/20 bg-[#FAF7F0] text-sm"
                />
                <input
                  type="text"
                  value={revArea}
                  onChange={(e) => setRevArea(e.target.value)}
                  placeholder="Area (e.g. Pani Tanki)"
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#0E291D]/20 bg-[#FAF7F0] text-sm"
                />
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-[#243B30]">Rating:</span>
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRevRating(star)}
                    aria-label={`Rate ${star} stars`}
                    className="p-1"
                  >
                    <Star
                      className={`w-5 h-5 ${
                        star <= revRating ? 'text-[#E5A93C] fill-[#E5A93C]' : 'text-[#0E291D]/20'
                      }`}
                    />
                  </button>
                ))}
              </div>
              <textarea
                required
                rows={3}
                value={revComment}
                onChange={(e) => setRevComment(e.target.value)}
                placeholder="How did you enjoy your omelette or bhurji?"
                className="w-full p-3 rounded-xl border border-[#0E291D]/20 bg-[#FAF7F0] text-sm"
              />
              <button
                type="submit"
                disabled={revSubmitting}
                className="w-full min-h-[44px] rounded-xl bg-[#0E291D] text-[#F0B941] font-semibold text-sm hover:bg-[#163B2A] disabled:opacity-60 transition-colors"
              >
                {revSubmitting ? 'Submitting...' : 'Submit Review'}
              </button>
            </form>
          </div>
        </section>

        {/* 8. About, Hours, Contact & Map Location */}
        <section id="contact" className="max-w-7xl mx-auto px-4 sm:px-6 py-12 border-t border-[#0E291D]/10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-5 rounded-3xl bg-[#0E291D] text-[#FAF7F0] p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <BrandLogo size="md" variant="light" showTagline />
                <p className="text-sm text-[#FAF7F0]/80 leading-relaxed">
                  Serving freshly prepared omelettes, Anda Bhurji, boiled eggs, and poached dishes in the heart of Gaya with strict hygiene and authentic desi spices.
                </p>

                <div className="space-y-3 pt-2 text-sm">
                  <div className="flex items-start gap-3">
                    <MapPin className="w-4 h-4 text-[#F0B941] shrink-0 mt-1" />
                    <span>{settings.address}</span>
                  </div>
                  <div className="flex items-start gap-3">
                    <Clock className="w-4 h-4 text-[#F0B941] shrink-0 mt-1" />
                    <span>
                      Daily Hours: {settings.openingTime} – {settings.closingTime}
                    </span>
                  </div>
                  <div className="flex items-start gap-3">
                    <Phone className="w-4 h-4 text-[#F0B941] shrink-0 mt-1" />
                    <span className="font-mono">{settings.phoneNumber}</span>
                  </div>
                  {settings.deliveryZones.length > 0 && (
                    <div className="flex items-start gap-3">
                      <Truck className="w-4 h-4 text-[#F0B941] shrink-0 mt-1" />
                      <span>Delivery Zones: {settings.deliveryZones.join(', ')}</span>
                    </div>
                  )}
                  {settings.deliveryInstructions && (
                    <p className="text-xs text-[#FAF7F0]/75">{settings.deliveryInstructions}</p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                <a
                  href={whatsappChatUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 min-h-[44px] px-4 rounded-xl bg-emerald-700 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 hover:bg-emerald-600 transition-colors whitespace-nowrap"
                >
                  <MessageCircle className="w-4 h-4" />
                  WhatsApp Chat
                </a>
                <a
                  href={`tel:${settings.phoneNumber.replace(/\s+/g, '')}`}
                  className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#E5A93C] text-[#0E291D] font-bold text-sm inline-flex items-center justify-center gap-2 hover:bg-[#F0B941] transition-colors whitespace-nowrap"
                >
                  <Phone className="w-4 h-4" />
                  Call Now
                </a>
              </div>
            </div>

            <div className="lg:col-span-7 rounded-3xl overflow-hidden border border-[#0E291D]/15 bg-white flex flex-col">
              <iframe
                title="Raja Anda Dukaan Pani Tanki Gaya Bihar Location"
                src="https://maps.google.com/maps?q=Pani%20Tanki,%20Gaya,%20Bihar%20823002&t=&z=15&ie=UTF8&iwloc=&output=embed"
                loading="lazy"
                className="w-full flex-1 min-h-[280px] border-0"
              />
              <div className="px-5 py-3.5 bg-white border-t border-[#0E291D]/10 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs sm:text-sm font-medium text-[#243B30]">
                  Pani Tanki, Gaya, Bihar, India – 823002
                </span>
                <a
                  href="https://www.google.com/maps/search/?api=1&query=Pani+Tanki+Gaya+Bihar+823002"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-bold text-[#0E291D] hover:text-[#A67010] underline"
                >
                  Open in Google Maps
                </a>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-[#091D14] text-[#FAF7F0]/80 border-t border-[#E5A93C]/20 py-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
          <span>
            © {new Date().getFullYear()} Raja Anda Dukaan · Pani Tanki, Gaya, Bihar 823002
          </span>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={onOpenTracking}
              className="hover:text-[#F0B941] transition-colors"
            >
              Track Order
            </button>
            <a href={whatsappChatUrl} target="_blank" rel="noopener noreferrer" className="hover:text-[#F0B941] transition-colors">
              WhatsApp Support
            </a>
            <button
              type="button"
              onClick={onNavigateAdmin}
              className="text-[#F0B941] font-semibold hover:underline"
            >
              Owner / Admin Dashboard
            </button>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Navigation (4 Thumb Targets, <= 15% Viewport Cap) */}
      <nav
        aria-label="Mobile quick navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-15 pb-safe bg-[#0E291D]/95 backdrop-blur-md border-t border-[#E5A93C]/30 grid grid-cols-4 items-center text-[#FAF7F0]"
      >
        <a href="#menu" className="flex flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-medium hover:text-[#F0B941]">
          <UtensilsCrossed className="w-5 h-5" />
          <span>Menu</span>
        </a>
        <a href="#offers" className="flex flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-medium hover:text-[#F0B941]">
          <Sparkles className="w-5 h-5" />
          <span>Offers</span>
        </a>
        <button
          type="button"
          onClick={onOpenTracking}
          className="flex flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-medium hover:text-[#F0B941]"
        >
          <Truck className="w-5 h-5" />
          <span>Track</span>
        </button>
        <button
          type="button"
          onClick={onOpenCart}
          className="flex flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-bold text-[#F0B941]"
        >
          <ShoppingBag className="w-5 h-5" />
          <span>Cart ({bill.totalQuantity})</span>
        </button>
      </nav>
    </div>
  );
};
