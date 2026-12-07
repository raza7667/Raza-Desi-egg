import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  MapPin,
  MessageCircle,
  Navigation,
  QrCode,
  ShieldCheck,
  Wallet,
  X,
} from 'lucide-react';
import { formatINR } from '../lib/pricing.ts';
import { buildWhatsAppOrderUrl, placeOrderWithBackendValidation } from '../lib/storeService.ts';
import type { BillSummary, BusinessSettings, CartItem, GpsStatus, PaymentMethod } from '../types.ts';

interface CheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  cartItems: CartItem[];
  bill: BillSummary;
  settings: BusinessSettings;
  couponCode: string;
  onOrderSuccess: (result: {
    orderId: string;
    orderCode: string;
    trackingId: string;
    whatsappUrl: string;
    bill: BillSummary;
  }) => void;
}

export const CheckoutModal: React.FC<CheckoutModalProps> = ({
  isOpen,
  onClose,
  cartItems,
  bill,
  settings,
  couponCode,
  onOrderSuccess,
}) => {
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [landmark, setLandmark] = useState('');
  const [cookingInstructions, setCookingInstructions] = useState('');
  const [deliveryInstructions, setDeliveryInstructions] = useState('');

  const [gpsLat, setGpsLat] = useState<number | null>(null);
  const [gpsLng, setGpsLng] = useState<number | null>(null);
  const [gpsStatus, setGpsStatus] = useState<GpsStatus>('not_requested');
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsMessage, setGpsMessage] = useState('');

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    settings.codEnabled ? 'cod' : 'phonepe_qr'
  );
  const [paymentReference, setPaymentReference] = useState('');
  const [paymentClaimed, setPaymentClaimed] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleRequestGps = () => {
    if (!('geolocation' in navigator)) {
      setGpsStatus('unavailable');
      setGpsMessage('GPS is unavailable on this browser. Please enter your full address manually.');
      return;
    }

    setGpsLoading(true);
    setGpsMessage('');

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsLat(Number(pos.coords.latitude.toFixed(6)));
        setGpsLng(Number(pos.coords.longitude.toFixed(6)));
        setGpsStatus('shared');
        setGpsLoading(false);
        setGpsMessage('Live GPS coordinates captured and ready to attach to your order.');
      },
      (err) => {
        setGpsLoading(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGpsStatus('denied');
          setGpsMessage('Location permission denied. No problem — please enter your address and landmark manually.');
        } else {
          setGpsStatus('unavailable');
          setGpsMessage('Unable to fetch GPS signal right now. Please enter your address manually.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanName = customerName.trim();
    const cleanPhone = customerPhone.replace(/\s+/g, '');
    const cleanAddress = deliveryAddress.trim();

    if (cleanName.length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!/^[+\d][\d-]{7,18}$/.test(cleanPhone)) {
      setError('Please enter a valid 10-digit mobile number.');
      return;
    }
    if (cleanAddress.length < 5) {
      setError('Please enter your full delivery address.');
      return;
    }
    if (paymentMethod === 'phonepe_qr' && !settings.phonePeQrImageUrl) {
      setError('PhonePe QR is not configured yet. Please select Cash on Delivery or order directly on WhatsApp.');
      return;
    }
    if (paymentMethod === 'cod' && !settings.codEnabled) {
      setError('Cash on Delivery is currently disabled. Please pay via PhonePe QR.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await placeOrderWithBackendValidation({
        customerName: cleanName,
        customerPhone: cleanPhone,
        deliveryAddress: cleanAddress,
        landmark: landmark.trim(),
        gpsLat,
        gpsLng,
        gpsStatus,
        cartItems,
        couponCode,
        paymentMethod,
        paymentReference: paymentReference.trim(),
        paymentClaimed,
        cookingInstructions: cookingInstructions.trim(),
        deliveryInstructions: deliveryInstructions.trim(),
        estimatedDeliveryTime: settings.estimatedDeliveryTime,
      });

      const whatsappUrl = buildWhatsAppOrderUrl({
        whatsappNumber: settings.whatsappNumber,
        orderCode: result.orderCode,
        customerName: cleanName,
        customerPhone: cleanPhone,
        deliveryAddress: cleanAddress,
        landmark: landmark.trim(),
        gpsLat,
        gpsLng,
        bill: result.bill,
        paymentMethod,
        paymentReference: paymentReference.trim(),
        cookingInstructions: cookingInstructions.trim(),
        deliveryInstructions: deliveryInstructions.trim(),
      });

      onOrderSuccess({
        orderId: result.orderId,
        orderCode: result.orderCode,
        trackingId: result.trackingId,
        whatsappUrl,
        bill: result.bill,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to place order. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-0 sm:p-4" role="dialog" aria-modal="true" aria-label="Customer Checkout">
      <div className="w-full max-w-3xl h-full sm:h-auto sm:max-h-[92vh] bg-[#FAF7F0] text-[#12231B] sm:rounded-3xl flex flex-col overflow-hidden shadow-2xl border border-[#E5A93C]/30">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-[#0E291D] text-[#FAF7F0] shrink-0">
          <div>
            <h2 className="font-display text-xl font-bold">Royal Checkout</h2>
            <p className="text-xs text-[#F0B941]">
              {bill.totalQuantity} items · Final Total {formatINR(bill.finalTotal)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close checkout"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[#FAF7F0]/80 hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handlePlaceOrder} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          {error && (
            <div className="flex items-start gap-2.5 rounded-xl bg-[#B91C1C]/10 border border-[#B91C1C]/30 px-4 py-3 text-sm text-[#B91C1C]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* 1. Customer & Delivery Details */}
          <section className="space-y-4">
            <h3 className="font-display text-base font-bold text-[#0E291D] border-b border-[#0E291D]/10 pb-2">
              1. Customer &amp; Delivery Details
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#243B30] mb-1.5" htmlFor="chk-name">
                  Full Name *
                </label>
                <input
                  id="chk-name"
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="e.g. Rahul Kumar"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#0E291D]/20 bg-white text-sm focus:outline-none focus:border-[#0E291D]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#243B30] mb-1.5" htmlFor="chk-phone">
                  Mobile Number *
                </label>
                <input
                  id="chk-phone"
                  type="tel"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="+91 98XXXXXXXX"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#0E291D]/20 bg-white text-sm font-mono focus:outline-none focus:border-[#0E291D]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#243B30] mb-1.5" htmlFor="chk-addr">
                Full Delivery Address *
              </label>
              <textarea
                id="chk-addr"
                required
                rows={2}
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
                placeholder="House / Flat No., Street, Mohalla, Gaya, Bihar"
                className="w-full p-3.5 rounded-xl border border-[#0E291D]/20 bg-white text-sm focus:outline-none focus:border-[#0E291D]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#243B30] mb-1.5" htmlFor="chk-landmark">
                  Landmark *
                </label>
                <input
                  id="chk-landmark"
                  type="text"
                  required
                  value={landmark}
                  onChange={(e) => setLandmark(e.target.value)}
                  placeholder="Near Pani Tanki, Temple, School..."
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#0E291D]/20 bg-white text-sm focus:outline-none focus:border-[#0E291D]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#243B30] mb-1.5" htmlFor="chk-cook">
                  Cooking Instructions (Optional)
                </label>
                <input
                  id="chk-cook"
                  type="text"
                  value={cookingInstructions}
                  onChange={(e) => setCookingInstructions(e.target.value)}
                  placeholder="Less spicy, extra onion, butter..."
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#0E291D]/20 bg-white text-sm focus:outline-none focus:border-[#0E291D]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#243B30] mb-1.5" htmlFor="chk-deliv-note">
                Delivery Instructions (Optional)
              </label>
              <input
                id="chk-deliv-note"
                type="text"
                value={deliveryInstructions}
                onChange={(e) => setDeliveryInstructions(e.target.value)}
                placeholder="Call on arrival, leave at main gate..."
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#0E291D]/20 bg-white text-sm focus:outline-none focus:border-[#0E291D]"
              />
            </div>
          </section>

          {/* 2. Customer Live GPS Location */}
          <section className="rounded-2xl bg-white border border-[#0E291D]/12 p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h3 className="font-semibold text-sm text-[#0E291D] flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-[#A67010]" />
                  Live Delivery GPS Location (Optional)
                </h3>
                <p className="text-xs text-[#4A5D53] mt-0.5">
                  Share your current pin only when you tap below so our rider finds your doorstep faster.
                </p>
              </div>
              <button
                type="button"
                onClick={handleRequestGps}
                disabled={gpsLoading}
                className="min-h-[44px] px-4 rounded-xl bg-[#0E291D] text-[#F0B941] text-xs font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#163B2A] transition-colors shrink-0"
              >
                {gpsLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Navigation className="w-4 h-4" />}
                {gpsStatus === 'shared' ? 'Refresh Live Location' : 'Share My Live Location'}
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span
                className={`font-medium ${
                  gpsStatus === 'shared'
                    ? 'text-emerald-700'
                    : gpsStatus === 'denied' || gpsStatus === 'unavailable'
                      ? 'text-[#B91C1C]'
                      : 'text-[#4A5D53]'
                }`}
              >
                Status:{' '}
                {gpsStatus === 'shared' && gpsLat != null && gpsLng != null
                  ? `Location Shared (${gpsLat}, ${gpsLng})`
                  : gpsStatus === 'denied'
                    ? 'Permission Denied — Manual address will be used'
                    : gpsStatus === 'unavailable'
                      ? 'GPS Unavailable — Manual address will be used'
                      : 'Not shared yet'}
              </span>

              {gpsStatus === 'shared' && gpsLat != null && gpsLng != null && (
                <a
                  href={`https://www.google.com/maps?q=${gpsLat},${gpsLng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-[#0E291D] underline"
                >
                  Verify Pin on Google Maps
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
            {gpsMessage && <p className="text-xs text-[#4A5D53]">{gpsMessage}</p>}
          </section>

          {/* 3. Order Summary */}
          <section className="rounded-2xl bg-white border border-[#0E291D]/12 p-4 space-y-2.5">
            <h3 className="font-display text-base font-bold text-[#0E291D]">2. Bill Breakdown</h3>
            <div className="divide-y divide-[#0E291D]/10 text-xs sm:text-sm">
              {bill.lineBreakdowns.map((line) => (
                <div key={line.productId} className="py-2 flex justify-between gap-3">
                  <div>
                    <span className="font-medium text-[#12231B]">
                      {line.productName} × {line.quantity}
                    </span>
                    {line.isWeightBased && line.weightKg > 0 && (
                      <span className="block text-xs text-[#A67010]">
                        Weight: {line.weightKg} kg (+{formatINR(line.weightCharge)} extra)
                      </span>
                    )}
                  </div>
                  <span className="font-mono font-semibold tabular-nums text-[#0E291D]">
                    {formatINR(line.lineTotal)}
                  </span>
                </div>
              ))}
            </div>
            <div className="pt-2 border-t border-[#0E291D]/15 space-y-1 text-sm">
              <div className="flex justify-between text-[#4A5D53]">
                <span>Subtotal ({bill.totalQuantity} items)</span>
                <span className="font-mono tabular-nums">{formatINR(bill.subtotal)}</span>
              </div>
              {bill.weightCharge > 0 && (
                <div className="flex justify-between text-[#A67010]">
                  <span>Weight Extra Charge ({bill.totalWeightKg} kg)</span>
                  <span className="font-mono tabular-nums">+{formatINR(bill.weightCharge)}</span>
                </div>
              )}
              <div className="flex justify-between text-[#4A5D53]">
                <span>Delivery Charges</span>
                <span className="font-mono tabular-nums">
                  {bill.deliveryCharge === 0 ? 'Free' : formatINR(bill.deliveryCharge)}
                </span>
              </div>
              {bill.discountAmount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Discount ({bill.appliedCouponCode})</span>
                  <span className="font-mono tabular-nums">-{formatINR(bill.discountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between pt-2 border-t border-[#0E291D]/10 font-bold text-base text-[#0E291D]">
                <span>Total Payable</span>
                <span className="font-mono tabular-nums">{formatINR(bill.finalTotal)}</span>
              </div>
            </div>
          </section>

          {/* 4. Payment Method */}
          <section className="space-y-3">
            <h3 className="font-display text-base font-bold text-[#0E291D] border-b border-[#0E291D]/10 pb-2">
              3. Payment Method
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setPaymentMethod('phonepe_qr')}
                className={`min-h-[56px] p-4 rounded-2xl border text-left flex items-center gap-3 transition-colors ${
                  paymentMethod === 'phonepe_qr'
                    ? 'bg-[#0E291D] text-[#FAF7F0] border-[#0E291D]'
                    : 'bg-white text-[#12231B] border-[#0E291D]/20 hover:border-[#0E291D]'
                }`}
              >
                <QrCode className={`w-5 h-5 shrink-0 ${paymentMethod === 'phonepe_qr' ? 'text-[#F0B941]' : 'text-[#0E291D]'}`} />
                <div>
                  <span className="block text-sm font-semibold">PhonePe QR Payment</span>
                  <span className={`block text-xs ${paymentMethod === 'phonepe_qr' ? 'text-[#FAF7F0]/75' : 'text-[#4A5D53]'}`}>
                    Scan &amp; pay with UPI
                  </span>
                </div>
              </button>

              {settings.codEnabled && (
                <button
                  type="button"
                  onClick={() => setPaymentMethod('cod')}
                  className={`min-h-[56px] p-4 rounded-2xl border text-left flex items-center gap-3 transition-colors ${
                    paymentMethod === 'cod'
                      ? 'bg-[#0E291D] text-[#FAF7F0] border-[#0E291D]'
                      : 'bg-white text-[#12231B] border-[#0E291D]/20 hover:border-[#0E291D]'
                  }`}
                >
                  <Wallet className={`w-5 h-5 shrink-0 ${paymentMethod === 'cod' ? 'text-[#F0B941]' : 'text-[#0E291D]'}`} />
                  <div>
                    <span className="block text-sm font-semibold">Cash on Delivery</span>
                    <span className={`block text-xs ${paymentMethod === 'cod' ? 'text-[#FAF7F0]/75' : 'text-[#4A5D53]'}`}>
                      Pay cash at your doorstep
                    </span>
                  </div>
                </button>
              )}
            </div>

            {paymentMethod === 'phonepe_qr' && (
              <div className="rounded-2xl bg-white border border-[#E5A93C]/40 p-4 space-y-4">
                {settings.phonePeQrImageUrl ? (
                  <div className="flex flex-col sm:flex-row items-center gap-5">
                    <div className="w-48 h-48 rounded-2xl border border-[#0E291D]/15 bg-[#FAF7F0] p-2 shrink-0 flex items-center justify-center">
                      <img
                        src={settings.phonePeQrImageUrl}
                        alt="Raja Anda Dukaan Official PhonePe Merchant QR"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain rounded-xl"
                      />
                    </div>
                    <div className="flex-1 space-y-3 text-sm">
                      <div className="flex items-center gap-2 text-[#0E291D] font-semibold">
                        <ShieldCheck className="w-4 h-4 text-[#A67010]" />
                        <span>Scan &amp; Pay {formatINR(bill.finalTotal)}</span>
                      </div>
                      <p className="text-xs text-[#4A5D53] leading-relaxed">
                        {settings.upiScanInstructions}
                      </p>
                      <div>
                        <label className="block text-xs font-semibold text-[#243B30] mb-1" htmlFor="chk-utr">
                          PhonePe UTR / Transaction Reference
                        </label>
                        <input
                          id="chk-utr"
                          type="text"
                          value={paymentReference}
                          onChange={(e) => setPaymentReference(e.target.value)}
                          placeholder="e.g. T241206123456"
                          className="w-full min-h-[42px] px-3 rounded-xl border border-[#0E291D]/20 bg-[#FAF7F0] text-sm font-mono focus:outline-none focus:border-[#0E291D]"
                        />
                      </div>
                      <label className="flex items-center gap-2.5 text-xs font-medium text-[#12231B] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={paymentClaimed}
                          onChange={(e) => setPaymentClaimed(e.target.checked)}
                          className="w-4 h-4 accent-[#0E291D]"
                        />
                        <span>I have completed the PhonePe payment (owner will verify upon receipt)</span>
                      </label>
                    </div>
                  </div>
                ) : (
                  <div className="text-sm text-[#4A5D53] space-y-2">
                    <p className="font-semibold text-[#0E291D]">PhonePe Merchant QR not uploaded yet</p>
                    <p className="text-xs">
                      The store owner has not uploaded their PhonePe QR image yet. Please choose Cash on Delivery or tap WhatsApp to confirm payment details directly with Raja Anda Dukaan ({settings.whatsappNumber}).
                    </p>
                  </div>
                )}
              </div>
            )}
          </section>

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[52px] rounded-2xl bg-[#0E291D] text-[#F0B941] font-bold text-base flex items-center justify-center gap-2.5 hover:bg-[#163B2A] disabled:opacity-60 transition-colors shadow-xl"
          >
            {submitting ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>Placing Order...</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-5 h-5" />
                <span>PLACE ORDER · {formatINR(bill.finalTotal)}</span>
                <MessageCircle className="w-4 h-4 opacity-80" />
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
};
