import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  Crown,
  Loader2,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { DashboardShell } from '../components/DashboardShell';
import { useApp } from '../components/AppContext';
import { useFeedback } from '../components/ToastAndConfirm';
import { ApiError, apiRequest } from '../lib/api';
import type { PaymentOrder, PlanCode, PlanDefinition, PlanTier } from '../types';

interface PlansResponse {
  plans: PlanDefinition[];
  paymentConfig: { upiId: string; merchantName: string };
  dispatchCapabilities: { emailApiReady: boolean; whatsappApiReady: boolean };
}

interface MySubResponse {
  plan: {
    code: PlanCode;
    tier: PlanTier;
    effectiveTier: PlanTier;
    expiresAt: string | null;
    definition: PlanDefinition;
  };
  orders: PaymentOrder[];
}

export function PlansPage() {
  const { user, navigate } = useApp();
  const { notify } = useFeedback();

  const [plans, setPlans] = useState<PlanDefinition[]>([]);
  const [paymentConfig, setPaymentConfig] = useState<{ upiId: string; merchantName: string }>({
    upiId: '',
    merchantName: 'HA DigitalWell',
  });
  const [myPlan, setMyPlan] = useState<MySubResponse['plan'] | null>(null);
  const [orders, setOrders] = useState<PaymentOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [creatingCode, setCreatingCode] = useState<string | null>(null);
  const [checkoutOrder, setCheckoutOrder] = useState<PaymentOrder | null>(null);
  const [utr, setUtr] = useState('');
  const [submittingUtr, setSubmittingUtr] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [plansRes, subRes] = await Promise.all([
        apiRequest<PlansResponse>('/api/plans'),
        apiRequest<MySubResponse>('/api/subscriptions/my'),
      ]);
      setPlans(plansRes.plans);
      setPaymentConfig(plansRes.paymentConfig);
      setMyPlan(subRes.plan);
      setOrders(subRes.orders);
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Unable to load membership offers.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleChoosePlan = async (planCode: PlanCode) => {
    if (planCode === 'free') return;
    setCreatingCode(planCode);
    try {
      const res = await apiRequest<{
        order: PaymentOrder;
        paymentConfig: { upiId: string; merchantName: string };
        message: string;
      }>('/api/subscriptions/orders', {
        method: 'POST',
        body: { plan_code: planCode },
      });
      setPaymentConfig(res.paymentConfig);
      setCheckoutOrder(res.order);
      setUtr('');
      notify(res.message, 'info');
      void loadData();
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Could not start plan order.', 'error');
    } finally {
      setCreatingCode(null);
    }
  };

  const handleSubmitUtr = async (e: FormEvent) => {
    e.preventDefault();
    if (!checkoutOrder) return;
    setSubmittingUtr(true);
    try {
      const res = await apiRequest<{ order: PaymentOrder; message: string }>(
        `/api/subscriptions/orders/${checkoutOrder.id}/submit`,
        {
          method: 'POST',
          body: { utr_reference: utr.trim() },
        }
      );
      setCheckoutOrder(null);
      setUtr('');
      notify(res.message, 'success');
      void loadData();
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Could not submit payment reference.', 'error');
    } finally {
      setSubmittingUtr(false);
    }
  };

  const copyText = async (val: string, label: string) => {
    try {
      await navigator.clipboard.writeText(val);
      notify(`${label} copied.`, 'success');
    } catch {
      notify(`Copy failed. Please select ${label} manually.`, 'error');
    }
  };

  const activeTier = myPlan?.effectiveTier ?? user?.effective_plan_tier ?? 'free';

  return (
    <DashboardShell
      sectionLabel="Membership"
      title="Premium & Gold Offers"
      headerAction={
        <button
          type="button"
          onClick={() => navigate('/focus')}
          className="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          Open Focus Studio
        </button>
      }
    >
      {loading ? (
        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-5">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-80 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="space-y-8">
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-indigo-600 dark:text-cyan-400">
                Current Membership
              </p>
              <h2 className="mt-1 text-xl font-bold text-slate-950 dark:text-white flex items-center gap-2">
                {activeTier === 'gold' && <Crown className="w-5 h-5 text-amber-500" />}
                {activeTier === 'premium' && <Sparkles className="w-5 h-5 text-indigo-600 dark:text-cyan-400" />}
                {myPlan?.definition?.name ?? 'Student Free'}
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {user?.role === 'admin'
                  ? 'Creator admin accounts include full Gold access for management and preview.'
                  : myPlan?.expiresAt
                  ? `Active until ${myPlan.expiresAt.slice(0, 10)}`
                  : 'Upgrade to unlock automated daily reports, custom safety limits, exam sprints, and Gold certificates.'}
              </p>
            </div>
            <div className="text-left sm:text-right shrink-0">
              <p className="text-xs text-slate-500 dark:text-slate-400">Special Student Offers</p>
              <p className="mt-0.5 font-[var(--font-mono)] text-sm font-semibold text-slate-900 dark:text-white tabular-nums">
                ₹99 / 1 mo · ₹299 / 3 mo · ₹999 / 1 yr Gold
              </p>
            </div>
          </section>

          <section className="grid md:grid-cols-2 xl:grid-cols-4 gap-5 items-stretch">
            {plans.map((plan) => {
              const isGold = plan.tier === 'gold';
              const isPremium = plan.tier === 'premium';
              const isCurrent = user?.plan_code === plan.code && activeTier === plan.tier;

              return (
                <div
                  key={plan.code}
                  className={`rounded-2xl p-6 flex flex-col justify-between border transition-colors ${
                    isGold
                      ? 'bg-slate-950 text-white border-amber-500/70'
                      : plan.highlighted
                      ? 'bg-white dark:bg-slate-900 border-indigo-600 dark:border-cyan-500'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs font-semibold ${
                          isGold
                            ? 'text-amber-400'
                            : isPremium
                            ? 'text-indigo-600 dark:text-cyan-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {plan.badge} · {plan.durationLabel}
                      </span>
                      {isGold && <Crown className="w-4 h-4 text-amber-400 shrink-0" />}
                      {isPremium && !isGold && <Sparkles className="w-4 h-4 text-indigo-600 dark:text-cyan-400 shrink-0" />}
                    </div>

                    <h3
                      className={`mt-2 text-lg font-bold ${
                        isGold ? 'text-white' : 'text-slate-950 dark:text-white'
                      }`}
                    >
                      {plan.name}
                    </h3>

                    <div className="mt-4 flex items-baseline gap-1.5">
                      <span
                        className={`font-[var(--font-mono)] text-3xl font-bold tabular-nums ${
                          isGold ? 'text-white' : 'text-slate-950 dark:text-white'
                        }`}
                      >
                        ₹{plan.priceInr}
                      </span>
                      <span
                        className={`text-xs ${
                          isGold ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        / {plan.durationLabel.toLowerCase()}
                      </span>
                    </div>

                    {plan.savingsLabel && (
                      <p
                        className={`mt-1 text-xs font-medium ${
                          isGold ? 'text-amber-300' : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {plan.savingsLabel}
                      </p>
                    )}

                    <p
                      className={`mt-3 text-xs leading-relaxed ${
                        isGold ? 'text-slate-300' : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {plan.tagline}
                    </p>

                    <ul className="mt-5 space-y-2.5 text-xs">
                      {plan.features.map((feat) => (
                        <li key={feat} className="flex items-start gap-2">
                          <Check
                            className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${
                              isGold
                                ? 'text-amber-400'
                                : isPremium
                                ? 'text-indigo-600 dark:text-cyan-400'
                                : 'text-slate-400'
                            }`}
                          />
                          <span className={isGold ? 'text-slate-200' : 'text-slate-700 dark:text-slate-300'}>
                            {feat}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-6 pt-4 border-t border-slate-200/60 dark:border-slate-800/80">
                    {plan.code === 'free' ? (
                      <button
                        type="button"
                        disabled
                        className="w-full py-2.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400"
                      >
                        {isCurrent ? 'Active Free Plan' : 'Included by Default'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={Boolean(creatingCode)}
                        onClick={() => void handleChoosePlan(plan.code)}
                        className={`w-full inline-flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap ${
                          isGold
                            ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                            : 'bg-indigo-600 text-white hover:bg-indigo-700'
                        }`}
                      >
                        {creatingCode === plan.code && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        {isCurrent ? `Extend ${plan.durationLabel}` : `Choose ${plan.name} · ₹${plan.priceInr}`}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </section>

          <p className="text-xs text-slate-500 dark:text-slate-400 flex items-start gap-2 max-w-3xl">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <span>
              *Automatic background Email & WhatsApp delivery activates when live messaging credentials are enabled on the server. Orders are verified safely via UPI reference before activation — no fake charges or stored card numbers.
            </span>
          </p>

          {orders.length > 0 && (
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
                <h2 className="text-sm font-semibold text-slate-950 dark:text-white">
                  Your Membership Orders
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-950/50 text-slate-500 dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-3 text-left font-medium">Order Ref</th>
                      <th className="px-4 py-3 text-left font-medium">Plan</th>
                      <th className="px-3 py-3 text-right font-medium">Amount</th>
                      <th className="px-4 py-3 text-left font-medium">UTR / Ref</th>
                      <th className="px-4 py-3 text-left font-medium">Status</th>
                      <th className="px-4 py-3 text-right font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-200">
                    {orders.map((order) => (
                      <tr key={order.id}>
                        <td className="px-4 py-3 font-mono font-medium whitespace-nowrap">{order.order_ref}</td>
                        <td className="px-4 py-3">{order.plan_name}</td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums font-semibold">
                          ₹{order.amount_inr}
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-500 dark:text-slate-400">
                          {order.utr_reference || '—'}
                        </td>
                        <td className="px-4 py-3 capitalize font-medium">
                          <span
                            className={
                              order.status === 'approved'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : order.status === 'rejected'
                                ? 'text-rose-600 dark:text-rose-400'
                                : order.status === 'submitted'
                                ? 'text-indigo-600 dark:text-cyan-400'
                                : 'text-amber-600 dark:text-amber-400'
                            }
                          >
                            {order.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          {order.status === 'pending' && (
                            <button
                              type="button"
                              onClick={() => {
                                setCheckoutOrder(order);
                                setUtr(order.utr_reference || '');
                              }}
                              className="text-xs font-semibold text-indigo-600 dark:text-cyan-400 hover:underline whitespace-nowrap"
                            >
                              Submit Payment Ref
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}

      {checkoutOrder && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Complete UPI membership payment"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCheckoutOrder(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-indigo-600 dark:text-cyan-400">
                  Order {checkoutOrder.order_ref}
                </p>
                <h3 className="text-lg font-bold text-slate-950 dark:text-white mt-0.5">
                  {checkoutOrder.plan_name} · ₹{checkoutOrder.amount_inr}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutOrder(null)}
                aria-label="Close checkout"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">Merchant</span>
                <span className="font-semibold text-slate-900 dark:text-white">
                  {paymentConfig.merchantName}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">Amount</span>
                <span className="font-mono font-bold text-slate-950 dark:text-white tabular-nums">
                  ₹{checkoutOrder.amount_inr} INR ({checkoutOrder.duration_days} days)
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">Order Note</span>
                <button
                  type="button"
                  onClick={() => void copyText(checkoutOrder.order_ref, 'Order reference')}
                  className="inline-flex items-center gap-1 font-mono font-semibold text-indigo-600 dark:text-cyan-400 hover:underline"
                >
                  {checkoutOrder.order_ref}
                  <Copy className="w-3 h-3" />
                </button>
              </div>
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">UPI ID</span>
                {paymentConfig.upiId ? (
                  <button
                    type="button"
                    onClick={() => void copyText(paymentConfig.upiId, 'UPI ID')}
                    className="inline-flex items-center gap-1 font-mono font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                  >
                    {paymentConfig.upiId}
                    <Copy className="w-3 h-3" />
                  </button>
                ) : (
                  <span className="text-amber-600 dark:text-amber-400 font-medium text-right">
                    {user?.role === 'admin'
                      ? 'Set in Creator Admin → Automation & UPI'
                      : 'UPI details are being updated. Please check back shortly.'}
                  </span>
                )}
              </div>
            </div>

            {paymentConfig.upiId && (
              <a
                href={`upi://pay?pa=${encodeURIComponent(paymentConfig.upiId)}&pn=${encodeURIComponent(paymentConfig.merchantName)}&am=${checkoutOrder.amount_inr}&cu=INR&tn=${encodeURIComponent(checkoutOrder.order_ref)}`}
                className="w-full inline-flex items-center justify-center py-2.5 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
              >
                Open UPI App to Pay ₹{checkoutOrder.amount_inr}
              </a>
            )}

            <form onSubmit={handleSubmitUtr} className="space-y-3">
              <div>
                <label htmlFor="utr-ref" className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                  UPI Transaction ID / UTR Reference
                </label>
                <input
                  id="utr-ref"
                  type="text"
                  required
                  minLength={4}
                  maxLength={64}
                  value={utr}
                  onChange={(e) => setUtr(e.target.value)}
                  placeholder="Example: 435678901234"
                  className="w-full px-3.5 py-2.5 font-mono text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <button
                type="submit"
                disabled={submittingUtr}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 text-sm font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                {submittingUtr && <Loader2 className="w-4 h-4 animate-spin" />}
                Submit for Verification
              </button>
            </form>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
