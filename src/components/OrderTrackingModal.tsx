import React, { useEffect, useState } from 'react';
import { BellRing, CheckCircle2, Clock, MessageCircle, PackageCheck, Truck, X } from 'lucide-react';
import { formatINR } from '../lib/pricing.ts';
import { subscribeOrderTracking } from '../lib/storeService.ts';
import type { OrderStatus, OrderTrackingRecord } from '../types.ts';

interface TrackedOrderMeta {
  orderCode: string;
  trackingId: string;
  whatsappUrl?: string;
}

interface OrderTrackingModalProps {
  isOpen: boolean;
  onClose: () => void;
  recentOrders: TrackedOrderMeta[];
  activeTrackingId: string | null;
  onSelectTrackingId: (trackingId: string) => void;
}

const STEPS: OrderStatus[] = [
  'Pending',
  'Accepted',
  'Preparing',
  'Ready',
  'Out for Delivery',
  'Delivered',
];

export const OrderTrackingModal: React.FC<OrderTrackingModalProps> = ({
  isOpen,
  onClose,
  recentOrders,
  activeTrackingId,
  onSelectTrackingId,
}) => {
  const [liveData, setLiveData] = useState<OrderTrackingRecord | null>(null);
  const [statusBanner, setStatusBanner] = useState<string>('');
  const [lastSeenStatus, setLastSeenStatus] = useState<string>('');

  const currentMeta = recentOrders.find((o) => o.trackingId === activeTrackingId) || recentOrders[0] || null;
  const trackingId = currentMeta?.trackingId || null;

  useEffect(() => {
    if (!trackingId) {
      setLiveData(null);
      return;
    }
    const unsub = subscribeOrderTracking(trackingId, (record) => {
      setLiveData(record);
      if (record && lastSeenStatus && record.orderStatus !== lastSeenStatus) {
        setStatusBanner(`Order ${record.orderCode} is now ${record.orderStatus}!`);
      }
      if (record) {
        setLastSeenStatus(record.orderStatus);
      }
    });
    return () => unsub();
  }, [trackingId, lastSeenStatus]);

  if (!isOpen) return null;

  const activeStepIdx = liveData ? STEPS.indexOf(liveData.orderStatus) : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4" role="dialog" aria-modal="true" aria-label="Track Order">
      <div className="w-full max-w-lg rounded-3xl bg-[#FAF7F0] text-[#12231B] border border-[#E5A93C]/40 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 bg-[#0E291D] text-[#FAF7F0]">
          <div className="flex items-center gap-2.5">
            <Truck className="w-5 h-5 text-[#F0B941]" />
            <h2 className="font-display text-lg font-bold">Live Order Status</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close order tracking"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[#FAF7F0]/80 hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          {statusBanner && (
            <div className="flex items-center gap-2.5 rounded-xl bg-emerald-700 text-white px-4 py-3 text-sm font-medium">
              <BellRing className="w-4 h-4 shrink-0" />
              <span>{statusBanner}</span>
            </div>
          )}

          {recentOrders.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <Clock className="w-10 h-10 mx-auto text-[#4A5D53]" />
              <p className="font-display text-lg font-semibold text-[#0E291D]">No recent orders on this device</p>
              <p className="text-sm text-[#4A5D53]">
                Once you place an order, you can follow live preparation and delivery updates right here.
              </p>
            </div>
          ) : (
            <>
              {recentOrders.length > 1 && (
                <div className="flex flex-wrap gap-2">
                  {recentOrders.map((o) => (
                    <button
                      key={o.trackingId}
                      type="button"
                      onClick={() => {
                        setStatusBanner('');
                        setLastSeenStatus('');
                        onSelectTrackingId(o.trackingId);
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-mono font-semibold border transition-colors ${
                        o.trackingId === trackingId
                          ? 'bg-[#0E291D] text-[#F0B941] border-[#0E291D]'
                          : 'bg-white text-[#12231B] border-[#0E291D]/20'
                      }`}
                    >
                      {o.orderCode}
                    </button>
                  ))}
                </div>
              )}

              {liveData && (
                <div className="space-y-5">
                  <div className="rounded-2xl bg-white border border-[#0E291D]/12 p-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <span className="text-xs text-[#4A5D53] block">Order ID</span>
                      <span className="font-mono font-bold text-base text-[#0E291D]">{liveData.orderCode}</span>
                    </div>
                    <div className="text-right">
                      <span className="text-xs text-[#4A5D53] block">Total</span>
                      <span className="font-mono font-bold text-base tabular-nums text-[#0E291D]">
                        {formatINR(liveData.finalTotal)}
                      </span>
                    </div>
                  </div>

                  <div className="rounded-2xl bg-white border border-[#0E291D]/12 p-4 space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-[#4A5D53]">Order Status</span>
                      <span
                        className={`font-semibold ${
                          liveData.orderStatus === 'Cancelled' ? 'text-[#B91C1C]' : 'text-[#0E291D]'
                        }`}
                      >
                        {liveData.orderStatus}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#4A5D53]">Payment Verification</span>
                      <span className="font-semibold capitalize text-[#12231B]">
                        {liveData.paymentStatus === 'customer_claimed'
                          ? 'Pending Owner Verification'
                          : liveData.paymentStatus}
                      </span>
                    </div>
                    {liveData.estimatedDeliveryTime && (
                      <div className="flex justify-between">
                        <span className="text-[#4A5D53]">Estimated Time</span>
                        <span className="font-medium text-[#0E291D]">{liveData.estimatedDeliveryTime}</span>
                      </div>
                    )}
                  </div>

                  {liveData.orderStatus !== 'Cancelled' ? (
                    <div className="space-y-2.5">
                      {STEPS.map((step, idx) => {
                        const completed = idx <= activeStepIdx;
                        const current = idx === activeStepIdx;
                        return (
                          <div
                            key={step}
                            className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 border ${
                              current
                                ? 'bg-[#0E291D] text-[#FAF7F0] border-[#0E291D]'
                                : completed
                                  ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                                  : 'bg-white text-[#4A5D53] border-[#0E291D]/10'
                            }`}
                          >
                            {completed ? (
                              <CheckCircle2 className={`w-4 h-4 shrink-0 ${current ? 'text-[#F0B941]' : 'text-emerald-700'}`} />
                            ) : (
                              <PackageCheck className="w-4 h-4 shrink-0 opacity-40" />
                            )}
                            <span className="text-sm font-medium">{step}</span>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="rounded-xl bg-[#B91C1C]/10 border border-[#B91C1C]/30 p-4 text-sm text-[#B91C1C] font-medium">
                      This order was cancelled. Please contact Raja Anda Dukaan on WhatsApp if you need assistance.
                    </div>
                  )}

                  {currentMeta?.whatsappUrl && (
                    <a
                      href={currentMeta.whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full min-h-[46px] rounded-xl bg-emerald-700 text-white font-semibold text-sm flex items-center justify-center gap-2 hover:bg-emerald-800 transition-colors"
                    >
                      <MessageCircle className="w-4 h-4" />
                      Send / View Order on WhatsApp
                    </a>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
