import React, { useEffect, useMemo, useRef, useState } from 'react';
import { signInWithPopup, signOut, type User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import {
  ArrowLeft,
  Bell,
  BellOff,
  Check,
  CheckCircle2,
  Download,
  ExternalLink,
  ImagePlus,
  LayoutDashboard,
  Lock,
  LogOut,
  MapPin,
  Package,
  Plus,
  QrCode,
  Search,
  Settings,
  ShoppingBag,
  Star,
  Tag,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { INITIAL_ADMIN_EMAIL } from '../lib/defaults.ts';
import { auth, db, googleProvider } from '../lib/firebase.ts';
import { formatINR } from '../lib/pricing.ts';
import {
  deleteCouponAdmin,
  deleteOfferAdmin,
  deleteProductAdmin,
  deleteReviewAdmin,
  moderateReviewAdmin,
  saveBusinessSettingsAdmin,
  saveCouponAdmin,
  saveOfferAdmin,
  saveProductAdmin,
  seedInitialStoreData,
  subscribeOrdersAdmin,
  subscribePaymentRecordsAdmin,
  updateOrderStatusAdmin,
  updatePaymentVerificationAdmin,
  uploadStoreImage,
} from '../lib/storeService.ts';
import type {
  BusinessSettings,
  Coupon,
  Offer,
  OrderRecord,
  OrderStatus,
  PaymentRecord,
  Product,
  Review,
} from '../types.ts';
import { BrandLogo } from './BrandLogo.tsx';

interface AdminDashboardProps {
  user: User | null;
  authReady: boolean;
  products: Product[];
  hasLiveProducts: boolean;
  settings: BusinessSettings;
  hasLiveSettings: boolean;
  offers: Offer[];
  coupons: Coupon[];
  reviews: Review[];
  onBackToStore: () => void;
}

type AdminTab = 'overview' | 'orders' | 'products' | 'offers' | 'reviews' | 'settings';

const ORDER_STATUSES: OrderStatus[] = [
  'Pending',
  'Accepted',
  'Preparing',
  'Ready',
  'Out for Delivery',
  'Delivered',
  'Cancelled',
];

function playNotificationChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.11);
      gain.gain.setValueAtTime(0.001, now + i * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.18, now + i * 0.11 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.11 + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.11);
      osc.stop(now + i * 0.11 + 0.26);
    });
  } catch {
    // Ignore audio context restrictions before user gesture
  }
}

function getOrderDate(createdAt: unknown): Date {
  if (!createdAt) return new Date();
  if (typeof createdAt === 'object' && createdAt !== null && 'toDate' in createdAt) {
    return (createdAt as { toDate: () => Date }).toDate();
  }
  if (typeof createdAt === 'string' || typeof createdAt === 'number') {
    const d = new Date(createdAt);
    return Number.isNaN(d.getTime()) ? new Date() : d;
  }
  return new Date();
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  user,
  authReady,
  products,
  hasLiveProducts,
  settings,
  hasLiveSettings,
  offers,
  coupons,
  reviews,
  onBackToStore,
}) => {
  const [isAdminAuthorized, setIsAdminAuthorized] = useState(false);
  const [checkingAdmin, setCheckingAdmin] = useState(false);
  const [authError, setAuthError] = useState('');

  const [activeTab, setActiveTab] = useState<AdminTab>('orders');
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [paymentRecords, setPaymentRecords] = useState<PaymentRecord[]>([]);
  const [newOrderAlert, setNewOrderAlert] = useState<string>('');
  const knownOrderIdsRef = useRef<Set<string> | null>(null);

  // Order filters
  const [orderSearch, setOrderSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | 'week' | 'month'>('all');

  // Product editor state
  const [editingProduct, setEditingProduct] = useState<(Omit<Product, 'id'> & { id?: string }) | null>(null);
  const [productUploading, setProductUploading] = useState(false);
  const [productSaving, setProductSaving] = useState(false);

  // Offer editor state
  const [offerTitle, setOfferTitle] = useState('');
  const [offerSubtitle, setOfferSubtitle] = useState('');
  const [offerBadge, setOfferBadge] = useState('Combo Offer');
  const [offerType, setOfferType] = useState<'combo' | 'discount' | 'limited'>('combo');
  const [offerComboPrice, setOfferComboPrice] = useState(0);
  const [offerOrigPrice, setOfferOrigPrice] = useState(0);
  const [offerValidUntil, setOfferValidUntil] = useState('');

  // Coupon editor state
  const [cpnCode, setCpnCode] = useState('');
  const [cpnDesc, setCpnDesc] = useState('');
  const [cpnType, setCpnType] = useState<'flat' | 'percent'>('flat');
  const [cpnValue, setCpnValue] = useState(10);
  const [cpnMinOrder, setCpnMinOrder] = useState(100);
  const [cpnMaxDisc, setCpnMaxDisc] = useState(50);
  const [cpnExpires, setCpnExpires] = useState('');

  // Settings form state
  const [settingsForm, setSettingsForm] = useState<BusinessSettings>(settings);
  const [newZoneInput, setNewZoneInput] = useState('');
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [settingsMessage, setSettingsMessage] = useState('');
  const [qrUploading, setQrUploading] = useState(false);
  const [seeding, setSeeding] = useState(false);

  useEffect(() => {
    setSettingsForm(settings);
  }, [settings]);

  // Verify admin authorization
  useEffect(() => {
    let active = true;
    async function verify() {
      if (!authReady || !user) {
        setIsAdminAuthorized(false);
        return;
      }
      if (!user.emailVerified) {
        setIsAdminAuthorized(false);
        return;
      }
      if (user.email?.toLowerCase() === INITIAL_ADMIN_EMAIL.toLowerCase()) {
        setIsAdminAuthorized(true);
        return;
      }
      setCheckingAdmin(true);
      try {
        const snap = await getDoc(doc(db, 'admins', user.uid));
        if (active) {
          setIsAdminAuthorized(snap.exists());
        }
      } catch {
        if (active) setIsAdminAuthorized(false);
      } finally {
        if (active) setCheckingAdmin(false);
      }
    }
    verify();
    return () => {
      active = false;
    };
  }, [user, authReady]);

  // Subscribe to live orders & payment records when authorized
  useEffect(() => {
    if (!isAdminAuthorized) return;

    const unsubOrders = subscribeOrdersAdmin((liveOrders) => {
      setOrders(liveOrders);

      if (knownOrderIdsRef.current === null) {
        knownOrderIdsRef.current = new Set(liveOrders.map((o) => o.id));
        return;
      }

      const freshPending = liveOrders.filter(
        (o) => !knownOrderIdsRef.current!.has(o.id) && o.orderStatus === 'Pending'
      );
      liveOrders.forEach((o) => knownOrderIdsRef.current!.add(o.id));

      if (freshPending.length > 0) {
        setNewOrderAlert(
          `New order ${freshPending[0].orderCode} from ${freshPending[0].customerName} (${formatINR(freshPending[0].finalTotal)})!`
        );
        if (settings.notificationSoundEnabled) {
          playNotificationChime();
        }
      }
    });

    const unsubPayments = subscribePaymentRecordsAdmin((records) => {
      setPaymentRecords(records);
    });

    return () => {
      unsubOrders();
      unsubPayments();
    };
  }, [isAdminAuthorized, settings.notificationSoundEnabled]);

  const handleSignIn = async () => {
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    }
  };

  const handleSeedStore = async () => {
    setSeeding(true);
    try {
      await seedInitialStoreData();
    } finally {
      setSeeding(false);
    }
  };

  // Analytics & KPIs
  const analytics = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const sevenDaysAgo = startOfToday - 6 * 24 * 60 * 60 * 1000;
    const thirtyDaysAgo = startOfToday - 29 * 24 * 60 * 60 * 1000;

    let totalSales = 0;
    let todayOrders = 0;
    let todaySales = 0;
    let weekSales = 0;
    let monthSales = 0;
    let pendingCount = 0;
    let completedCount = 0;
    let cancelledCount = 0;

    const productQtyMap = new Map<string, { name: string; qty: number; revenue: number }>();

    for (const o of orders) {
      const ts = getOrderDate(o.createdAt).getTime();
      const isCancelled = o.orderStatus === 'Cancelled';
      if (o.orderStatus === 'Pending') pendingCount++;
      if (o.orderStatus === 'Delivered') completedCount++;
      if (isCancelled) cancelledCount++;

      if (!isCancelled) {
        totalSales += o.finalTotal;
        if (ts >= startOfToday) {
          todayOrders++;
          todaySales += o.finalTotal;
        }
        if (ts >= sevenDaysAgo) weekSales += o.finalTotal;
        if (ts >= thirtyDaysAgo) monthSales += o.finalTotal;
      } else if (ts >= startOfToday) {
        todayOrders++;
      }

      // Parse itemsSummary segments like "Omelette (1 Egg) x2 (₹40)"
      if (!isCancelled && o.itemsSummary) {
        const parts = o.itemsSummary.split(',').map((s) => s.trim());
        for (const part of parts) {
          const match = part.match(/^(.+?)\s+x(\d+)\s+\(₹([\d.]+)\)/);
          if (match) {
            const name = match[1].trim();
            const qty = parseInt(match[2], 10);
            const rev = parseFloat(match[3]);
            const existing = productQtyMap.get(name) || { name, qty: 0, revenue: 0 };
            existing.qty += qty;
            existing.revenue += rev;
            productQtyMap.set(name, existing);
          }
        }
      }
    }

    const bestSellers = Array.from(productQtyMap.values())
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 6);

    return {
      totalOrders: orders.length,
      todayOrders,
      totalSales,
      todaySales,
      weekSales,
      monthSales,
      pendingCount,
      completedCount,
      cancelledCount,
      bestSellers,
    };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const weekAgo = startOfToday - 6 * 24 * 60 * 60 * 1000;
    const monthAgo = startOfToday - 29 * 24 * 60 * 60 * 1000;

    return orders.filter((o) => {
      if (statusFilter !== 'All' && o.orderStatus !== statusFilter) return false;
      const ts = getOrderDate(o.createdAt).getTime();
      if (dateFilter === 'today' && ts < startOfToday) return false;
      if (dateFilter === 'week' && ts < weekAgo) return false;
      if (dateFilter === 'month' && ts < monthAgo) return false;
      if (q) {
        const match =
          o.orderCode.toLowerCase().includes(q) ||
          o.customerName.toLowerCase().includes(q) ||
          o.customerPhone.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [orders, statusFilter, dateFilter, orderSearch]);

  const handleExportCsv = () => {
    const header = [
      'Order Code',
      'Date',
      'Customer Name',
      'Mobile',
      'Address',
      'Landmark',
      'Items',
      'Qty',
      'Subtotal',
      'Weight Charge',
      'Delivery Charge',
      'Discount',
      'Final Total',
      'Payment Method',
      'Payment Status',
      'Order Status',
      'GPS Link',
    ];
    const rows = filteredOrders.map((o) => [
      o.orderCode,
      getOrderDate(o.createdAt).toISOString(),
      o.customerName,
      o.customerPhone,
      o.deliveryAddress,
      o.landmark,
      o.itemsSummary,
      String(o.totalQuantity),
      String(o.subtotal),
      String(o.weightCharge),
      String(o.deliveryCharge),
      String(o.discountAmount),
      String(o.finalTotal),
      o.paymentMethod,
      o.paymentStatus,
      o.orderStatus,
      o.gpsLat != null && o.gpsLng != null ? `https://www.google.com/maps?q=${o.gpsLat},${o.gpsLng}` : '',
    ]);

    const csv = [header, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `raja-anda-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleUploadProductPhoto = async (file: File) => {
    if (!editingProduct) return;
    setProductUploading(true);
    try {
      const url = await uploadStoreImage(file, 'product');
      setEditingProduct({ ...editingProduct, imageUrl: url });
    } catch (err) {
      setSettingsMessage(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setProductUploading(false);
    }
  };

  const handleUploadQrPhoto = async (file: File) => {
    setQrUploading(true);
    setSettingsMessage('');
    try {
      const url = await uploadStoreImage(file, 'qr');
      const updated = { ...settingsForm, phonePeQrImageUrl: url };
      setSettingsForm(updated);
      await saveBusinessSettingsAdmin(updated);
      setSettingsMessage('Original PhonePe Merchant QR uploaded and saved!');
    } catch (err) {
      setSettingsMessage(err instanceof Error ? err.message : 'QR upload failed');
    } finally {
      setQrUploading(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsSaving(true);
    setSettingsMessage('');
    try {
      await saveBusinessSettingsAdmin(settingsForm);
      setSettingsMessage('Store settings saved successfully.');
    } catch (err) {
      setSettingsMessage(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSettingsSaving(false);
    }
  };

  // --- Auth Gate ---
  if (!authReady || checkingAdmin) {
    return (
      <div className="min-h-screen bg-[#0E291D] text-[#FAF7F0] flex items-center justify-center p-6">
        <p className="text-sm font-medium">Verifying Raja Anda Dukaan administrator session...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#0E291D] text-[#FAF7F0] flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl bg-[#163B2A] border border-[#E5A93C]/35 p-8 space-y-6 shadow-2xl">
          <BrandLogo size="md" variant="light" showTagline />
          <div className="space-y-2">
            <h1 className="font-display text-2xl font-bold flex items-center gap-2">
              <Lock className="w-5 h-5 text-[#F0B941]" />
              Store Owner Admin Login
            </h1>
            <p className="text-sm text-[#FAF7F0]/75 leading-relaxed">
              Sign in with your authorized Google administrator account ({INITIAL_ADMIN_EMAIL}) to manage orders, menu prices, PhonePe QR, and delivery settings.
            </p>
          </div>
          {authError && (
            <div className="rounded-xl bg-[#B91C1C]/20 border border-[#B91C1C]/50 p-3 text-xs text-red-200">
              {authError}
            </div>
          )}
          <div className="space-y-3">
            <button
              type="button"
              onClick={handleSignIn}
              className="w-full min-h-[48px] rounded-xl bg-[#E5A93C] text-[#0E291D] font-bold text-sm hover:bg-[#F0B941] transition-colors"
            >
              Sign In with Google
            </button>
            <button
              type="button"
              onClick={onBackToStore}
              className="w-full min-h-[44px] rounded-xl border border-white/20 text-sm font-medium hover:bg-white/10 transition-colors flex items-center justify-center gap-2"
            >
              <ArrowLeft className="w-4 h-4" />
              Return to Storefront
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!isAdminAuthorized) {
    return (
      <div className="min-h-screen bg-[#0E291D] text-[#FAF7F0] flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl bg-[#163B2A] border border-[#B91C1C]/50 p-8 space-y-5">
          <h1 className="font-display text-2xl font-bold text-white">Unauthorized Account</h1>
          <p className="text-sm text-[#FAF7F0]/80">
            Signed in as <span className="font-mono text-[#F0B941]">{user.email}</span>, which is not authorized as a store administrator for Raja Anda Dukaan.
          </p>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => signOut(auth)}
              className="flex-1 min-h-[44px] rounded-xl bg-[#B91C1C] text-white text-sm font-semibold"
            >
              Sign Out
            </button>
            <button
              type="button"
              onClick={onBackToStore}
              className="flex-1 min-h-[44px] rounded-xl border border-white/25 text-sm font-semibold"
            >
              Back to Store
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF7F0] text-[#12231B] flex flex-col">
      {/* Top Admin Header */}
      <header className="sticky top-0 z-40 bg-[#0E291D] text-[#FAF7F0] border-b border-[#E5A93C]/30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <BrandLogo size="sm" variant="light" />
            <span className="hidden sm:inline text-xs font-semibold text-[#F0B941] border-l border-white/20 pl-3 whitespace-nowrap">
              Admin Dashboard
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                const updated = {
                  ...settingsForm,
                  notificationSoundEnabled: !settingsForm.notificationSoundEnabled,
                };
                setSettingsForm(updated);
                saveBusinessSettingsAdmin(updated);
              }}
              title="Toggle new order alert sound"
              className="min-h-[40px] px-3 rounded-xl border border-white/20 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-white/10"
            >
              {settingsForm.notificationSoundEnabled ? (
                <Bell className="w-4 h-4 text-[#F0B941]" />
              ) : (
                <BellOff className="w-4 h-4 text-white/60" />
              )}
              <span className="hidden md:inline">
                {settingsForm.notificationSoundEnabled ? 'Sound On' : 'Muted'}
              </span>
            </button>

            <button
              type="button"
              onClick={onBackToStore}
              className="min-h-[40px] px-3 rounded-xl border border-white/20 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-white/10 whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" />
              Storefront
            </button>

            <button
              type="button"
              onClick={() => signOut(auth)}
              className="min-h-[40px] px-3 rounded-xl bg-white/10 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-white/20 whitespace-nowrap"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6 flex-1">
        {/* First-time DB initialization prompt */}
        {(!hasLiveProducts || !hasLiveSettings) && (
          <div className="rounded-2xl bg-[#E5A93C]/20 border border-[#E5A93C] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="text-sm">
              <p className="font-bold text-[#0E291D]">Initialize Live Store Database</p>
              <p className="text-xs text-[#243B30] mt-0.5">
                Save the 6 initial Raja Anda Dukaan menu items and default settings to Firestore so your edits persist live.
              </p>
            </div>
            <button
              type="button"
              disabled={seeding}
              onClick={handleSeedStore}
              className="min-h-[42px] px-5 rounded-xl bg-[#0E291D] text-[#F0B941] text-xs font-bold whitespace-nowrap"
            >
              {seeding ? 'Saving...' : 'Initialize Menu & Settings'}
            </button>
          </div>
        )}

        {/* Live New Order Notification Banner */}
        {newOrderAlert && (
          <div className="rounded-2xl bg-[#0E291D] text-[#F0B941] border-2 border-[#E5A93C] px-5 py-3.5 flex items-center justify-between gap-4 shadow-lg">
            <div className="flex items-center gap-3 text-sm font-bold">
              <Bell className="w-5 h-5 shrink-0" />
              <span>{newOrderAlert}</span>
            </div>
            <button
              type="button"
              onClick={() => setNewOrderAlert('')}
              className="p-1.5 rounded-lg hover:bg-white/10 text-white"
              aria-label="Dismiss notification"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Tab Bar */}
        <div className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-[#0E291D]/10">
          {[
            { id: 'orders', label: `Orders (${analytics.pendingCount} Pending)`, icon: ShoppingBag },
            { id: 'overview', label: 'Sales & Analytics', icon: LayoutDashboard },
            { id: 'products', label: `Products (${products.length})`, icon: Package },
            { id: 'offers', label: 'Offers & Coupons', icon: Tag },
            { id: 'reviews', label: `Reviews (${reviews.length})`, icon: Star },
            { id: 'settings', label: 'Settings & PhonePe QR', icon: Settings },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as AdminTab)}
              className={`min-h-[42px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
                activeTab === tab.id
                  ? 'bg-[#0E291D] text-[#F0B941]'
                  : 'bg-white text-[#12231B] border border-[#0E291D]/15 hover:border-[#0E291D]/40'
              }`}
            >
              <tab.icon className="w-4 h-4" />
              {tab.label}
            </button>
          ))}
        </div>

        {/* TAB 1: ORDERS MANAGEMENT */}
        {activeTab === 'orders' && (
          <div className="space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5 flex-1">
                <div className="relative flex-1 min-w-[220px] max-w-sm">
                  <Search className="w-4 h-4 text-[#4A5D53] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Search Order ID, name, mobile..."
                    className="w-full min-h-[42px] pl-10 pr-3 rounded-xl border border-[#0E291D]/20 bg-white text-sm"
                  />
                </div>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="min-h-[42px] px-3 rounded-xl border border-[#0E291D]/20 bg-white text-sm"
                >
                  <option value="All">All Statuses</option>
                  {ORDER_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <select
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value as 'all' | 'today' | 'week' | 'month')}
                  className="min-h-[42px] px-3 rounded-xl border border-[#0E291D]/20 bg-white text-sm"
                >
                  <option value="all">All Dates</option>
                  <option value="today">Today</option>
                  <option value="week">Last 7 Days</option>
                  <option value="month">Last 30 Days</option>
                </select>
              </div>

              <button
                type="button"
                onClick={handleExportCsv}
                className="min-h-[42px] px-4 rounded-xl bg-white border border-[#0E291D]/20 text-xs font-semibold inline-flex items-center gap-2 hover:bg-[#0E291D]/5 whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                Export Orders CSV
              </button>
            </div>

            {filteredOrders.length === 0 ? (
              <div className="rounded-2xl bg-white border border-[#0E291D]/10 p-10 text-center text-sm text-[#4A5D53]">
                No orders match the current filters.
              </div>
            ) : (
              <div className="space-y-4">
                {filteredOrders.map((order) => {
                  const payRecord = paymentRecords.find((p) => p.orderId === order.id);
                  const isPending = order.orderStatus === 'Pending';

                  return (
                    <div
                      key={order.id}
                      className={`rounded-2xl bg-white p-5 space-y-4 border ${
                        isPending
                          ? 'border-[#E5A93C] ring-2 ring-[#E5A93C]/30 shadow-md'
                          : 'border-[#0E291D]/12 shadow-xs'
                      }`}
                    >
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-[#0E291D]/10 pb-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <span className="font-mono font-bold text-base text-[#0E291D]">
                              {order.orderCode}
                            </span>
                            <span className="text-xs text-[#4A5D53]">
                              {getOrderDate(order.createdAt).toLocaleString()}
                            </span>
                            {isPending && (
                              <span className="text-xs font-bold text-[#A67010]">
                                · New Pending Order
                              </span>
                            )}
                          </div>
                          <p className="text-sm font-semibold text-[#12231B]">
                            {order.customerName} ·{' '}
                            <a href={`tel:${order.customerPhone}`} className="font-mono underline">
                              {order.customerPhone}
                            </a>
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {isPending && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  updateOrderStatusAdmin(order, 'Accepted', settings.estimatedDeliveryTime)
                                }
                                className="min-h-[38px] px-3.5 rounded-xl bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-emerald-800"
                              >
                                <Check className="w-3.5 h-3.5" />
                                Accept
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  updateOrderStatusAdmin(order, 'Cancelled', settings.estimatedDeliveryTime)
                                }
                                className="min-h-[38px] px-3.5 rounded-xl bg-[#B91C1C] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-red-800"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                Reject
                              </button>
                            </>
                          )}
                          <select
                            value={order.orderStatus}
                            onChange={(e) =>
                              updateOrderStatusAdmin(
                                order,
                                e.target.value as OrderStatus,
                                settings.estimatedDeliveryTime
                              )
                            }
                            aria-label={`Update status for ${order.orderCode}`}
                            className="min-h-[38px] px-3 rounded-xl border border-[#0E291D]/25 bg-[#FAF7F0] text-xs font-semibold text-[#0E291D]"
                          >
                            {ORDER_STATUSES.map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-sm">
                        <div className="lg:col-span-6 space-y-2">
                          <p className="text-xs font-semibold text-[#4A5D53]">ORDERED ITEMS</p>
                          <p className="text-sm text-[#12231B] leading-relaxed">{order.itemsSummary}</p>
                          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-mono text-[#4A5D53] tabular-nums">
                            <span>Qty: {order.totalQuantity}</span>
                            <span>Subtotal: {formatINR(order.subtotal)}</span>
                            {order.weightCharge > 0 && (
                              <span className="text-[#A67010]">
                                Weight ({order.totalWeightKg}kg): +{formatINR(order.weightCharge)}
                              </span>
                            )}
                            <span>Delivery: {formatINR(order.deliveryCharge)}</span>
                            {order.discountAmount > 0 && (
                              <span className="text-emerald-700">
                                Discount ({order.couponCode}): -{formatINR(order.discountAmount)}
                              </span>
                            )}
                            <span className="font-bold text-[#0E291D]">
                              Total: {formatINR(order.finalTotal)}
                            </span>
                          </div>
                          {(order.cookingInstructions || order.deliveryInstructions) && (
                            <p className="text-xs text-[#4A5D53]">
                              Notes: {[order.cookingInstructions, order.deliveryInstructions].filter(Boolean).join(' · ')}
                            </p>
                          )}
                        </div>

                        <div className="lg:col-span-3 space-y-1.5">
                          <p className="text-xs font-semibold text-[#4A5D53]">DELIVERY &amp; GPS</p>
                          <p className="text-xs text-[#12231B]">
                            {order.deliveryAddress}
                            {order.landmark ? ` (Landmark: ${order.landmark})` : ''}
                          </p>
                          {order.gpsLat != null && order.gpsLng != null ? (
                            <a
                              href={`https://www.google.com/maps?q=${order.gpsLat},${order.gpsLng}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0E291D] underline pt-1"
                            >
                              <MapPin className="w-3.5 h-3.5 text-[#A67010]" />
                              Open Customer GPS on Maps
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          ) : (
                            <span className="block text-xs text-[#4A5D53]">
                              GPS: {order.gpsStatus}
                            </span>
                          )}
                        </div>

                        <div className="lg:col-span-3 space-y-2">
                          <p className="text-xs font-semibold text-[#4A5D53]">PAYMENT VERIFICATION</p>
                          <p className="text-xs font-medium text-[#12231B]">
                            {order.paymentMethod === 'phonepe_qr' ? 'PhonePe QR' : 'Cash on Delivery'} ·{' '}
                            <span
                              className={
                                order.paymentStatus === 'verified'
                                  ? 'text-emerald-700 font-bold'
                                  : order.paymentStatus === 'rejected'
                                    ? 'text-[#B91C1C] font-bold'
                                    : 'text-[#A67010] font-bold'
                              }
                            >
                              {order.paymentStatus}
                            </span>
                          </p>
                          {order.paymentReference && (
                            <p className="text-xs font-mono text-[#243B30]">
                              Ref/UTR: {order.paymentReference}
                            </p>
                          )}
                          <div className="flex gap-2">
                            {order.paymentStatus !== 'verified' && (
                              <button
                                type="button"
                                onClick={() =>
                                  updatePaymentVerificationAdmin(
                                    order,
                                    payRecord,
                                    'verified',
                                    settings.estimatedDeliveryTime
                                  )
                                }
                                className="px-2.5 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800"
                              >
                                Verify Payment
                              </button>
                            )}
                            {order.paymentStatus !== 'rejected' && order.paymentMethod === 'phonepe_qr' && (
                              <button
                                type="button"
                                onClick={() =>
                                  updatePaymentVerificationAdmin(
                                    order,
                                    payRecord,
                                    'rejected',
                                    settings.estimatedDeliveryTime
                                  )
                                }
                                className="px-2.5 py-1.5 rounded-lg border border-[#B91C1C]/40 text-[#B91C1C] text-xs font-semibold hover:bg-[#B91C1C]/10"
                              >
                                Reject
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: OVERVIEW & ANALYTICS */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                { label: 'Total Orders', value: String(analytics.totalOrders) },
                { label: "Today's Orders", value: String(analytics.todayOrders) },
                { label: 'Total Sales', value: formatINR(analytics.totalSales) },
                { label: "Today's Sales", value: formatINR(analytics.todaySales) },
                { label: 'Pending Orders', value: String(analytics.pendingCount) },
                { label: 'Delivered Orders', value: String(analytics.completedCount) },
                { label: 'Cancelled Orders', value: String(analytics.cancelledCount) },
                { label: 'Last 7 Days Sales', value: formatINR(analytics.weekSales) },
              ].map((kpi) => (
                <div
                  key={kpi.label}
                  className="rounded-2xl bg-white border border-[#0E291D]/12 p-4 space-y-1"
                >
                  <span className="text-xs text-[#4A5D53] font-medium block">{kpi.label}</span>
                  <span className="font-mono text-2xl font-bold text-[#0E291D] tabular-nums block">
                    {kpi.value}
                  </span>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="rounded-2xl bg-white border border-[#0E291D]/12 p-5 space-y-4">
                <h3 className="font-display text-lg font-bold text-[#0E291D]">Sales Breakdown</h3>
                <div className="space-y-2.5 text-sm">
                  <div className="flex justify-between py-2 border-b border-[#0E291D]/10">
                    <span className="text-[#4A5D53]">Daily Sales (Today)</span>
                    <span className="font-mono font-bold tabular-nums">{formatINR(analytics.todaySales)}</span>
                  </div>
                  <div className="flex justify-between py-2 border-b border-[#0E291D]/10">
                    <span className="text-[#4A5D53]">Weekly Sales (7 Days)</span>
                    <span className="font-mono font-bold tabular-nums">{formatINR(analytics.weekSales)}</span>
                  </div>
                  <div className="flex justify-between py-2">
                    <span className="text-[#4A5D53]">Monthly Sales (30 Days)</span>
                    <span className="font-mono font-bold tabular-nums">{formatINR(analytics.monthSales)}</span>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl bg-white border border-[#0E291D]/12 p-5 space-y-4">
                <h3 className="font-display text-lg font-bold text-[#0E291D]">Best-Selling Products</h3>
                {analytics.bestSellers.length === 0 ? (
                  <p className="text-sm text-[#4A5D53]">No completed sales data yet.</p>
                ) : (
                  <div className="space-y-2 text-sm">
                    {analytics.bestSellers.map((item) => (
                      <div
                        key={item.name}
                        className="flex items-center justify-between py-2 border-b border-[#0E291D]/10 last:border-0"
                      >
                        <span className="font-medium text-[#12231B]">{item.name}</span>
                        <span className="font-mono text-xs tabular-nums text-[#4A5D53]">
                          {item.qty} sold · {formatINR(item.revenue)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: PRODUCT MANAGEMENT */}
        {activeTab === 'products' && (
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-[#0E291D]">Menu &amp; Prices</h2>
              <button
                type="button"
                onClick={() =>
                  setEditingProduct({
                    name: '',
                    description: '',
                    price: 20,
                    category: 'Omelettes',
                    imageUrl: '/src/assets/images/product_omelette_single_1796622681137.jpg',
                    isAvailable: true,
                    isSoldOut: false,
                    isWeightBased: false,
                    defaultWeightKg: 0,
                    isFeatured: false,
                    sortOrder: products.length + 1,
                  })
                }
                className="min-h-[42px] px-4 rounded-xl bg-[#0E291D] text-[#F0B941] text-xs font-bold inline-flex items-center gap-2"
              >
                <Plus className="w-4 h-4" />
                Add Product
              </button>
            </div>

            {editingProduct && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setProductSaving(true);
                  try {
                    await saveProductAdmin(editingProduct);
                    setEditingProduct(null);
                  } finally {
                    setProductSaving(false);
                  }
                }}
                className="rounded-2xl bg-white border-2 border-[#0E291D] p-5 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-lg font-bold text-[#0E291D]">
                    {editingProduct.id ? `Edit ${editingProduct.name}` : 'New Menu Item'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setEditingProduct(null)}
                    className="p-2 rounded-lg hover:bg-black/5"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Product Name *</label>
                    <input
                      type="text"
                      required
                      value={editingProduct.name}
                      onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                      className="w-full min-h-[42px] px-3 rounded-xl border border-[#0E291D]/20 bg-[#FAF7F0] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Price (₹) *</label>
                    <input
                      type="number"
                      required
                      min="0"
                      step="0.5"
                      value={editingProduct.price}
                      onChange={(e) =>
                        setEditingProduct({ ...editingProduct, price: parseFloat(e.target.value) || 0 })
                      }
                      className="w-full min-h-[42px] px-3 rounded-xl border border-[#0E291D]/20 bg-[#FAF7F0] text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Category *</label>
                    <input
                      type="text"
                      required
                      value={editingProduct.category}
                      onChange={(e) => setEditingProduct({ ...editingProduct, category: e.target.value })}
                      className="w-full min-h-[42px] px-3 rounded-xl border border-[#0E291D]/20 bg-[#FAF7F0] text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Description</label>
                  <textarea
                    rows={2}
                    value={editingProduct.description}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, description: e.target.value })
                    }
                    className="w-full p-3 rounded-xl border border-[#0E291D]/20 bg-[#FAF7F0] text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Photo URL</label>
                    <input
                      type="text"
                      value={editingProduct.imageUrl}
                      onChange={(e) => setEditingProduct({ ...editingProduct, imageUrl: e.target.value })}
                      className="w-full min-h-[42px] px-3 rounded-xl border border-[#0E291D]/20 bg-[#FAF7F0] text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="min-h-[42px] px-4 rounded-xl border border-[#0E291D]/25 bg-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer hover:bg-[#FAF7F0]">
                      <ImagePlus className="w-4 h-4 text-[#0E291D]" />
                      {productUploading ? 'Uploading Photo...' : 'Upload Product Photo'}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleUploadProductPhoto(f);
                        }}
                      />
                    </label>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-5 text-xs font-medium">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingProduct.isAvailable}
                      onChange={(e) =>
                        setEditingProduct({ ...editingProduct, isAvailable: e.target.checked })
                      }
                      className="w-4 h-4 accent-[#0E291D]"
                    />
                    Visible / Available
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingProduct.isSoldOut}
                      onChange={(e) =>
                        setEditingProduct({ ...editingProduct, isSoldOut: e.target.checked })
                      }
                      className="w-4 h-4 accent-[#B91C1C]"
                    />
                    Mark Sold Out
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingProduct.isFeatured}
                      onChange={(e) =>
                        setEditingProduct({ ...editingProduct, isFeatured: e.target.checked })
                      }
                      className="w-4 h-4 accent-[#0E291D]"
                    />
                    Featured Dish
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingProduct.isWeightBased}
                      onChange={(e) =>
                        setEditingProduct({
                          ...editingProduct,
                          isWeightBased: e.target.checked,
                          defaultWeightKg: e.target.checked ? editingProduct.defaultWeightKg || 1 : 0,
                        })
                      }
                      className="w-4 h-4 accent-[#0E291D]"
                    />
                    Apply Weight-Based Extra Charge
                  </label>
                </div>

                <div className="flex gap-3">
                  <button
                    type="submit"
                    disabled={productSaving}
                    className="min-h-[44px] px-6 rounded-xl bg-[#0E291D] text-[#F0B941] text-sm font-bold"
                  >
                    {productSaving ? 'Saving...' : 'Save Product'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingProduct(null)}
                    className="min-h-[44px] px-4 rounded-xl border border-[#0E291D]/20 text-sm font-medium"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {products.map((p) => (
                <div
                  key={p.id}
                  className="rounded-2xl bg-white border border-[#0E291D]/12 p-4 flex flex-col justify-between gap-3"
                >
                  <div className="flex gap-3">
                    <img
                      src={p.imageUrl}
                      alt={p.name}
                      referrerPolicy="no-referrer"
                      className="w-18 h-18 rounded-xl object-cover shrink-0 bg-[#0E291D]/5"
                    />
                    <div className="min-w-0 flex-1">
                      <h4 className="font-semibold text-sm text-[#0E291D] truncate">{p.name}</h4>
                      <p className="font-mono font-bold text-sm text-[#A67010] tabular-nums">
                        {formatINR(p.price)}
                      </p>
                      <p className="text-xs text-[#4A5D53] mt-0.5">
                        {p.category} · {p.isSoldOut ? 'Sold Out' : p.isAvailable ? 'Active' : 'Disabled'}
                        {p.isWeightBased ? ' · Weight-based' : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-2 border-t border-[#0E291D]/10">
                    <button
                      type="button"
                      onClick={() => setEditingProduct(p)}
                      className="px-3 py-1.5 rounded-lg bg-[#FAF7F0] border border-[#0E291D]/20 text-xs font-semibold"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => saveProductAdmin({ ...p, isSoldOut: !p.isSoldOut })}
                      className="px-3 py-1.5 rounded-lg bg-[#FAF7F0] border border-[#0E291D]/20 text-xs font-semibold"
                    >
                      {p.isSoldOut ? 'Mark In Stock' : 'Mark Sold Out'}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteProductAdmin(p.id)}
                      className="px-3 py-1.5 rounded-lg text-[#B91C1C] hover:bg-[#B91C1C]/10 text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 4: OFFERS & COUPONS */}
        {activeTab === 'offers' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Special Offers */}
            <div className="space-y-4">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await saveOfferAdmin({
                    title: offerTitle,
                    subtitle: offerSubtitle,
                    badgeText: offerBadge,
                    offerType,
                    comboPrice: offerComboPrice,
                    originalPrice: offerOrigPrice,
                    isActive: true,
                    validUntil: offerValidUntil,
                  });
                  setOfferTitle('');
                  setOfferSubtitle('');
                }}
                className="rounded-2xl bg-white border border-[#0E291D]/12 p-5 space-y-3"
              >
                <h3 className="font-display text-lg font-bold text-[#0E291D]">Create Special Offer / Combo</h3>
                <input
                  type="text"
                  required
                  value={offerTitle}
                  onChange={(e) => setOfferTitle(e.target.value)}
                  placeholder="Offer Title (e.g. Royal Evening Combo)"
                  className="w-full min-h-[40px] px-3 rounded-xl border border-[#0E291D]/20 bg-[#FAF7F0] text-sm"
                />
                <input
                  type="text"
                  required
                  value={offerSubtitle}
                  onChange={(e) => setOfferSubtitle(e.target.value)}
                  placeholder="Description (e.g. 2x Double Omelette + Boiled Eggs)"
                  className="w-full min-h-[40px] px-3 rounded-xl border border-[#0E291D]/20 bg-[#FAF7F0] text-sm"
                />
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <select
                    value={offerType}
                    onChange={(e) => setOfferType(e.target.value as 'combo' | 'discount' | 'limited')}
                    className="min-h-[40px] px-2.5 rounded-xl border border-[#0E291D]/20 bg-[#FAF7F0] text-xs"
                  >
                    <option value="combo">Combo</option>
                    <option value="discount">Discount</option>
                    <option value="limited">Limited Time</option>
                  </select>
                  <input
                    type="text"
                    value={offerBadge}
                    onChange={(e) => setOfferBadge(e.target.value)}
                    placeholder="Label"
                    className="min-h-[40px] px-2.5 rounded-xl border border-[#0E291D]/20 bg-[#FAF7F0] text-xs"
                  />
                  <input
                    type="number"
                    min="0"
                    value={offerComboPrice}
                    onChange={(e) => setOfferComboPrice(parseFloat(e.target.value) || 0)}
                    placeholder="Offer ₹"
                    className="min-h-[40px] px-2.5 rounded-xl border border-[#0E291D]/20 bg-[#FAF7F0] text-xs font-mono"
                  />
                  <input
                    type="number"
                    min="0"
                    value={offerOrigPrice}
                    onChange={(e) => setOfferOrigPrice(parseFloat(e.target.value) || 0)}
                    placeholder="Orig ₹"
                    className="min-h-[40px] px-2.5 rounded-xl border border-[#0E291D]/20 bg-[#FAF7F0] text-xs font-mono"
                  />
                </div>
                <input
                  type="text"
                  value={offerValidUntil}
                  onChange={(e) => setOfferValidUntil(e.target.value)}
                  placeholder="Valid until (optional, e.g. Sunday 10 PM)"
                  className="w-full min-h-[40px] px-3 rounded-xl border border-[#0E291D]/20 bg-[#FAF7F0] text-xs"
                />
                <button
                  type="submit"
                  className="min-h-[42px] px-5 rounded-xl bg-[#0E291D] text-[#F0B941] text-xs font-bold"
                >
                  Publish Offer
                </button>
              </form>

              <div className="space-y-2.5">
                {offers.map((o) => (
                  <div
                    key={o.id}
                    className="rounded-xl bg-white border border-[#0E291D]/12 p-3.5 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="font-semibold text-sm text-[#0E291D]">{o.title}</p>
                      <p className="text-xs text-[#4A5D53]">
                        {formatINR(o.comboPrice)} · {o.isActive ? 'Active' : 'Paused'}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => saveOfferAdmin({ ...o, isActive: !o.isActive })}
                        className="px-2.5 py-1 rounded-lg border border-[#0E291D]/20 text-xs font-semibold"
                      >
                        {o.isActive ? 'Pause' : 'Activate'}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteOfferAdmin(o.id)}
                        className="px-2.5 py-1 rounded-lg text-[#B91C1C] text-xs font-semibold"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Discount Coupons */}
            <div className="space-y-4">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await saveCouponAdmin({
                    code: cpnCode,
                    description: cpnDesc,
                    discountType: cpnType,
                    discountValue: cpnValue,
                    minOrderAmount: cpnMinOrder,
                    maxDiscount: cpnMaxDisc,
                    isActive: true,
                    expiresAt: cpnExpires,
                  });
                  setCpnCode('');
                  setCpnDesc('');
                }}
                className="rounded-2xl bg-white border border-[#0E291D]/12 p-5 space-y-3"
              >
                <h3 className="font-display text-lg font-bold text-[#0E291D]">Create Coupon Code</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={cpnCode}
                    onChange={(e) => setCpnCode(e.target.value.toUpperCase())}
                    placeholder="Code (e.g. RAJA10)"
                    className="min-h-[40px] px-3 rounded-xl border border-[#0E291D]/20 bg-[#FAF7F0] text-sm font-mono uppercase"
                  />
                  <select
                    value={cpnType}
                    onChange={(e) => setCpnType(e.target.value as 'flat' | 'percent')}
                    className="min-h-[40px] px-3 rounded-xl border border-[#0E291D]/20 bg-[#FAF7F0] text-sm"
                  >
                    <option value="flat">Flat ₹ Discount</option>
                    <option value="percent">% Percentage Discount</option>
                  </select>
                </div>
                <input
                  type="text"
                  required
                  value={cpnDesc}
                  onChange={(e) => setCpnDesc(e.target.value)}
                  placeholder="Description (e.g. ₹10 off on orders above ₹100)"
                  className="w-full min-h-[40px] px-3 rounded-xl border border-[#0E291D]/20 bg-[#FAF7F0] text-sm"
                />
                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">Value</label>
                    <input
                      type="number"
                      min="1"
                      value={cpnValue}
                      onChange={(e) => setCpnValue(parseFloat(e.target.value) || 0)}
                      className="w-full min-h-[38px] px-2.5 rounded-xl border border-[#0E291D]/20 bg-[#FAF7F0] text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">Min Order ₹</label>
                    <input
                      type="number"
                      min="0"
                      value={cpnMinOrder}
                      onChange={(e) => setCpnMinOrder(parseFloat(e.target.value) || 0)}
                      className="w-full min-h-[38px] px-2.5 rounded-xl border border-[#0E291D]/20 bg-[#FAF7F0] text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">Max Disc ₹</label>
                    <input
                      type="number"
                      min="0"
                      value={cpnMaxDisc}
                      onChange={(e) => setCpnMaxDisc(parseFloat(e.target.value) || 0)}
                      className="w-full min-h-[38px] px-2.5 rounded-xl border border-[#0E291D]/20 bg-[#FAF7F0] text-xs font-mono"
                    />
                  </div>
                </div>
                <input
                  type="date"
                  value={cpnExpires}
                  onChange={(e) => setCpnExpires(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-[#0E291D]/20 bg-[#FAF7F0] text-xs font-mono"
                />
                <button
                  type="submit"
                  className="min-h-[42px] px-5 rounded-xl bg-[#0E291D] text-[#F0B941] text-xs font-bold"
                >
                  Save Coupon
                </button>
              </form>

              <div className="space-y-2.5">
                {coupons.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-xl bg-white border border-[#0E291D]/12 p-3.5 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="font-mono font-bold text-sm text-[#0E291D]">{c.code}</p>
                      <p className="text-xs text-[#4A5D53]">
                        {c.description} · {c.isActive ? 'Active' : 'Inactive'}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => saveCouponAdmin({ ...c, isActive: !c.isActive })}
                        className="px-2.5 py-1 rounded-lg border border-[#0E291D]/20 text-xs font-semibold"
                      >
                        {c.isActive ? 'Disable' : 'Enable'}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteCouponAdmin(c.id)}
                        className="px-2.5 py-1 rounded-lg text-[#B91C1C] text-xs font-semibold"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: CUSTOMER REVIEWS MODERATION */}
        {activeTab === 'reviews' && (
          <div className="space-y-4">
            <h2 className="font-display text-xl font-bold text-[#0E291D]">Customer Reviews</h2>
            {reviews.length === 0 ? (
              <div className="rounded-2xl bg-white border border-[#0E291D]/10 p-8 text-sm text-[#4A5D53]">
                No customer reviews submitted yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {reviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="rounded-2xl bg-white border border-[#0E291D]/12 p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-sm text-[#0E291D]">
                          {rev.customerName} ({rev.area})
                        </span>
                        <span
                          className={`text-xs font-bold ${
                            rev.isApproved ? 'text-emerald-700' : 'text-[#A67010]'
                          }`}
                        >
                          {rev.isApproved ? 'Published' : 'Pending Approval'}
                        </span>
                      </div>
                      <p className="text-sm text-[#12231B]">“{rev.comment}”</p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => moderateReviewAdmin(rev, !rev.isApproved)}
                        className="px-3 py-1.5 rounded-lg bg-[#0E291D] text-[#F0B941] text-xs font-semibold"
                      >
                        {rev.isApproved ? 'Hide Review' : 'Approve & Publish'}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteReviewAdmin(rev.id)}
                        className="px-3 py-1.5 rounded-lg text-[#B91C1C] text-xs font-semibold"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 6: STORE, DELIVERY, WEIGHT & PHONEPE QR SETTINGS */}
        {activeTab === 'settings' && (
          <form onSubmit={handleSaveSettings} className="space-y-6">
            {settingsMessage && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm font-medium text-emerald-900 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{settingsMessage}</span>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Business & Hours */}
              <section className="rounded-2xl bg-white border border-[#0E291D]/12 p-5 space-y-4">
                <h3 className="font-display text-lg font-bold text-[#0E291D]">Business Info &amp; Hours</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">WhatsApp Number</label>
                    <input
                      type="text"
                      value={settingsForm.whatsappNumber}
                      onChange={(e) => setSettingsForm({ ...settingsForm, whatsappNumber: e.target.value })}
                      className="w-full min-h-[40px] px-3 rounded-xl border border-[#0E291D]/20 bg-[#FAF7F0] text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Call Phone Number</label>
                    <input
                      type="text"
                      value={settingsForm.phoneNumber}
                      onChange={(e) => setSettingsForm({ ...settingsForm, phoneNumber: e.target.value })}
                      className="w-full min-h-[40px] px-3 rounded-xl border border-[#0E291D]/20 bg-[#FAF7F0] text-sm font-mono"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Business Address</label>
                  <input
                    type="text"
                    value={settingsForm.address}
                    onChange={(e) => setSettingsForm({ ...settingsForm, address: e.target.value })}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-[#0E291D]/20 bg-[#FAF7F0] text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Opening Time</label>
                    <input
                      type="text"
                      value={settingsForm.openingTime}
                      onChange={(e) => setSettingsForm({ ...settingsForm, openingTime: e.target.value })}
                      className="w-full min-h-[40px] px-3 rounded-xl border border-[#0E291D]/20 bg-[#FAF7F0] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Closing Time</label>
                    <input
                      type="text"
                      value={settingsForm.closingTime}
                      onChange={(e) => setSettingsForm({ ...settingsForm, closingTime: e.target.value })}
                      className="w-full min-h-[40px] px-3 rounded-xl border border-[#0E291D]/20 bg-[#FAF7F0] text-sm"
                    />
                  </div>
                </div>
                <label className="inline-flex items-center gap-2.5 text-sm font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settingsForm.isOpen}
                    onChange={(e) => setSettingsForm({ ...settingsForm, isOpen: e.target.checked })}
                    className="w-4 h-4 accent-[#0E291D]"
                  />
                  Shop Open for Orders
                </label>
              </section>

              {/* Weight-Based Extra Charge */}
              <section className="rounded-2xl bg-white border border-[#0E291D]/12 p-5 space-y-4">
                <h3 className="font-display text-lg font-bold text-[#0E291D]">
                  Weight-Based Extra Charge &amp; Delivery
                </h3>
                <div className="flex flex-wrap gap-5 text-sm font-medium">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settingsForm.weightChargeEnabled}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, weightChargeEnabled: e.target.checked })
                      }
                      className="w-4 h-4 accent-[#0E291D]"
                    />
                    Enable Weight-Based Extra Charge
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settingsForm.deliveryAvailable}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, deliveryAvailable: e.target.checked })
                      }
                      className="w-4 h-4 accent-[#0E291D]"
                    />
                    Home Delivery Available
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Per-KG Charge (₹)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.5"
                      value={settingsForm.weightChargePerKg}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          weightChargePerKg: parseFloat(e.target.value) || 0,
                        })
                      }
                      className="w-full min-h-[40px] px-3 rounded-xl border border-[#0E291D]/20 bg-[#FAF7F0] text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Delivery Charge (₹)</label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={settingsForm.deliveryCharge}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          deliveryCharge: parseFloat(e.target.value) || 0,
                        })
                      }
                      className="w-full min-h-[40px] px-3 rounded-xl border border-[#0E291D]/20 bg-[#FAF7F0] text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Minimum Order (₹)</label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={settingsForm.minimumOrderAmount}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          minimumOrderAmount: parseFloat(e.target.value) || 0,
                        })
                      }
                      className="w-full min-h-[40px] px-3 rounded-xl border border-[#0E291D]/20 bg-[#FAF7F0] text-sm font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Estimated Delivery Time</label>
                    <input
                      type="text"
                      value={settingsForm.estimatedDeliveryTime}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, estimatedDeliveryTime: e.target.value })
                      }
                      placeholder="Set only if applicable"
                      className="w-full min-h-[40px] px-3 rounded-xl border border-[#0E291D]/20 bg-[#FAF7F0] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Delivery Instructions</label>
                    <input
                      type="text"
                      value={settingsForm.deliveryInstructions}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, deliveryInstructions: e.target.value })
                      }
                      placeholder="Optional delivery note"
                      className="w-full min-h-[40px] px-3 rounded-xl border border-[#0E291D]/20 bg-[#FAF7F0] text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Delivery Zones</label>
                  <div className="flex gap-2 mb-2">
                    <input
                      type="text"
                      value={newZoneInput}
                      onChange={(e) => setNewZoneInput(e.target.value)}
                      placeholder="Add zone (e.g. Pani Tanki)"
                      className="flex-1 min-h-[38px] px-3 rounded-xl border border-[#0E291D]/20 bg-[#FAF7F0] text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const clean = newZoneInput.trim();
                        if (clean && !settingsForm.deliveryZones.includes(clean)) {
                          setSettingsForm({
                            ...settingsForm,
                            deliveryZones: [...settingsForm.deliveryZones, clean],
                          });
                          setNewZoneInput('');
                        }
                      }}
                      className="px-3 rounded-xl bg-[#0E291D] text-[#F0B941] text-xs font-semibold"
                    >
                      Add
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs">
                    {settingsForm.deliveryZones.map((zone) => (
                      <span
                        key={zone}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FAF7F0] border border-[#0E291D]/20"
                      >
                        {zone}
                        <button
                          type="button"
                          onClick={() =>
                            setSettingsForm({
                              ...settingsForm,
                              deliveryZones: settingsForm.deliveryZones.filter((z) => z !== zone),
                            })
                          }
                          className="text-[#B91C1C]"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              </section>

              {/* Original PhonePe QR & COD */}
              <section className="lg:col-span-2 rounded-2xl bg-white border border-[#0E291D]/12 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="font-display text-lg font-bold text-[#0E291D] flex items-center gap-2">
                    <QrCode className="w-5 h-5 text-[#A67010]" />
                    Original PhonePe QR &amp; Payment Options
                  </h3>
                  <label className="inline-flex items-center gap-2 text-sm font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settingsForm.codEnabled}
                      onChange={(e) => setSettingsForm({ ...settingsForm, codEnabled: e.target.checked })}
                      className="w-4 h-4 accent-[#0E291D]"
                    />
                    Enable Cash on Delivery (COD)
                  </label>
                </div>

                <div className="flex flex-col sm:flex-row gap-5 items-start">
                  <div className="w-44 h-44 rounded-2xl border border-[#0E291D]/20 bg-[#FAF7F0] flex items-center justify-center p-2 shrink-0">
                    {settingsForm.phonePeQrImageUrl ? (
                      <img
                        src={settingsForm.phonePeQrImageUrl}
                        alt="Uploaded PhonePe Merchant QR"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain rounded-xl"
                      />
                    ) : (
                      <span className="text-xs text-center text-[#4A5D53] px-3">
                        No PhonePe QR uploaded yet
                      </span>
                    )}
                  </div>

                  <div className="flex-1 space-y-3 w-full">
                    <div className="flex flex-wrap gap-3">
                      <label className="min-h-[42px] px-4 rounded-xl bg-[#0E291D] text-[#F0B941] text-xs font-bold inline-flex items-center gap-2 cursor-pointer">
                        <Upload className="w-4 h-4" />
                        {qrUploading ? 'Uploading QR...' : 'Upload Original PhonePe QR'}
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleUploadQrPhoto(f);
                          }}
                        />
                      </label>
                      {settingsForm.phonePeQrImageUrl && (
                        <button
                          type="button"
                          onClick={() => setSettingsForm({ ...settingsForm, phonePeQrImageUrl: '' })}
                          className="min-h-[42px] px-3 rounded-xl border border-[#B91C1C]/30 text-[#B91C1C] text-xs font-semibold"
                        >
                          Remove QR
                        </button>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-1">Scan &amp; Pay Instructions</label>
                      <textarea
                        rows={2}
                        value={settingsForm.upiScanInstructions}
                        onChange={(e) =>
                          setSettingsForm({ ...settingsForm, upiScanInstructions: e.target.value })
                        }
                        className="w-full p-3 rounded-xl border border-[#0E291D]/20 bg-[#FAF7F0] text-sm"
                      />
                    </div>
                  </div>
                </div>
              </section>
            </div>

            <button
              type="submit"
              disabled={settingsSaving}
              className="min-h-[48px] px-8 rounded-2xl bg-[#0E291D] text-[#F0B941] font-bold text-sm hover:bg-[#163B2A] disabled:opacity-60 shadow-lg"
            >
              {settingsSaving ? 'Saving Settings...' : 'Save All Store Settings'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
