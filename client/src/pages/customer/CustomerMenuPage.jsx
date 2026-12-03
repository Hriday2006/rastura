import { useState, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ShoppingBag, Plus, Minus, Calendar, Receipt, XCircle } from 'lucide-react';
import Layout from '../../components/Layout';
import StatusBadge from '../../components/StatusBadge';
import { apiFetch } from '../../api/client';
import { useSocket } from '../../hooks/useSocket';

export default function CustomerMenuPage() {
  const [searchParams] = useSearchParams();
  const initialTableNo = searchParams.get('table') || '';
  const queryClient = useQueryClient();

  const [tab, setTab] = useState('menu');
  const [category, setCategory] = useState('All');
  const [cart, setCart] = useState({});
  const [selectedTableId, setSelectedTableId] = useState('');
  const [orderMessage, setOrderMessage] = useState('');
  const [activeBillOrderId, setActiveBillOrderId] = useState(null);

  // Reservation form state
  const [resTableId, setResTableId] = useState('');
  const [resStart, setResStart] = useState('');
  const [resEnd, setResEnd] = useState('');
  const [resFeedback, setResFeedback] = useState('');

  const menuQuery = useQuery({
    queryKey: ['menu'],
    queryFn: () => apiFetch('/api/menu').then((d) => d.items),
  });

  const tablesQuery = useQuery({
    queryKey: ['bookable-tables'],
    queryFn: () => apiFetch('/api/reservations/tables').then((d) => d.tables),
  });

  const ordersQuery = useQuery({
    queryKey: ['orders', 'customer'],
    queryFn: () => apiFetch('/api/orders').then((d) => d.orders),
  });

  const reservationsQuery = useQuery({
    queryKey: ['reservations'],
    queryFn: () => apiFetch('/api/reservations').then((d) => d.reservations),
  });

  const billQuery = useQuery({
    queryKey: ['bill', activeBillOrderId],
    queryFn: () => apiFetch(`/api/orders/${activeBillOrderId}/bill`).then((d) => d.bill),
    enabled: Boolean(activeBillOrderId),
  });

  useSocket({
    'menu:availability': () => queryClient.invalidateQueries({ queryKey: ['menu'] }),
    'order:status': () => {
      queryClient.invalidateQueries({ queryKey: ['orders', 'customer'] });
      if (activeBillOrderId) {
        queryClient.invalidateQueries({ queryKey: ['bill', activeBillOrderId] });
      }
    },
  });

  const tables = tablesQuery.data || [];
  const effectiveTableId = useMemo(() => {
    if (selectedTableId) return Number(selectedTableId);
    if (initialTableNo && tables.length) {
      const found = tables.find((t) => String(t.table_no) === initialTableNo);
      if (found) return found.id;
    }
    return tables[0]?.id || '';
  }, [selectedTableId, initialTableNo, tables]);

  const placeOrderMutation = useMutation({
    mutationFn: (payload) => apiFetch('/api/orders', { method: 'POST', body: payload }),
    onSuccess: (data) => {
      setCart({});
      setOrderMessage(`Order #${data.order.id} placed for Table ${data.order.table_no}.`);
      queryClient.invalidateQueries({ queryKey: ['orders', 'customer'] });
      setTab('orders');
    },
    onError: (err) => setOrderMessage(err.message),
  });

  const cancelOrderMutation = useMutation({
    mutationFn: (orderId) =>
      apiFetch(`/api/orders/${orderId}/status`, {
        method: 'PATCH',
        body: { status: 'CANCELLED' },
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['orders', 'customer'] }),
  });

  const createReservationMutation = useMutation({
    mutationFn: (payload) =>
      apiFetch('/api/reservations', { method: 'POST', body: payload }),
    onSuccess: () => {
      setResFeedback('Table reserved successfully.');
      queryClient.invalidateQueries({ queryKey: ['reservations'] });
    },
    onError: (err) => setResFeedback(err.message),
  });

  const cancelReservationMutation = useMutation({
    mutationFn: (id) =>
      apiFetch(`/api/reservations/${id}/cancel`, { method: 'PATCH' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['reservations'] }),
  });

  const menuItems = menuQuery.data || [];
  const categories = ['All', ...Array.from(new Set(menuItems.map((i) => i.category)))];
  const filteredMenu =
    category === 'All' ? menuItems : menuItems.filter((i) => i.category === category);

  const cartEntries = Object.entries(cart)
    .map(([id, qty]) => {
      const item = menuItems.find((m) => m.id === Number(id));
      return item && qty > 0 ? { item, qty } : null;
    })
    .filter(Boolean);

  const cartTotal = cartEntries.reduce((sum, e) => sum + e.item.price * e.qty, 0);

  function updateCart(itemId, delta) {
    setCart((prev) => {
      const nextQty = Math.max(0, (prev[itemId] || 0) + delta);
      return { ...prev, [itemId]: nextQty };
    });
  }

  return (
    <Layout
      title="Guest Dining & Menu"
      subtitle={
        initialTableNo
          ? `Scanned QR for Table #${initialTableNo}`
          : 'Browse menu, track live orders & reserve tables'
      }
    >
      <div className="flex flex-wrap gap-2 mb-6">
        {[
          { id: 'menu', label: 'Menu & Order' },
          { id: 'orders', label: `My Orders (${(ordersQuery.data || []).length})` },
          { id: 'reservations', label: 'Reservations' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 rounded-xl text-sm font-semibold transition ${
              tab === t.id
                ? 'bg-stone-900 text-white'
                : 'bg-white text-stone-700 border border-stone-200 hover:bg-stone-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {orderMessage && (
        <div className="mb-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900 flex justify-between items-center">
          <span>{orderMessage}</span>
          <button onClick={() => setOrderMessage('')} className="text-xs underline">
            Dismiss
          </button>
        </div>
      )}

      {tab === 'menu' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-4">
            <div className="flex flex-wrap gap-2">
              {categories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setCategory(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                    category === cat
                      ? 'bg-amber-600 text-white'
                      : 'bg-white border border-stone-200 text-stone-700 hover:bg-stone-50'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {filteredMenu.map((item) => {
                const qty = cart[item.id] || 0;
                return (
                  <div
                    key={item.id}
                    className={`bg-white rounded-2xl border border-stone-200 p-4 flex flex-col justify-between transition ${
                      !item.is_available ? 'opacity-55 grayscale' : ''
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-700">
                            {item.category}
                          </span>
                          <h3 className="font-semibold text-stone-900">{item.name}</h3>
                        </div>
                        <span className="font-bold text-stone-900">
                          ${item.price.toFixed(2)}
                        </span>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between">
                      {!item.is_available ? (
                        <span className="text-xs font-semibold text-rose-600">
                          Out of stock
                        </span>
                      ) : (
                        <span className="text-xs font-medium text-emerald-700">
                          Available
                        </span>
                      )}

                      {item.is_available && (
                        <div className="flex items-center gap-2">
                          {qty > 0 && (
                            <>
                              <button
                                onClick={() => updateCart(item.id, -1)}
                                className="w-7 h-7 rounded-lg border border-stone-300 flex items-center justify-center hover:bg-stone-100"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="text-sm font-semibold w-5 text-center">
                                {qty}
                              </span>
                            </>
                          )}
                          <button
                            onClick={() => updateCart(item.id, 1)}
                            className="px-2.5 py-1.5 rounded-lg bg-stone-900 text-white text-xs font-semibold hover:bg-stone-800 inline-flex items-center gap-1"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Add
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-stone-200 p-5 h-fit sticky top-24">
            <div className="flex items-center gap-2 mb-4">
              <ShoppingBag className="w-5 h-5 text-amber-600" />
              <h2 className="font-bold text-stone-900">Your Order</h2>
            </div>

            <div className="mb-4">
              <label className="block text-xs font-semibold text-stone-600 mb-1">
                Dining Table
              </label>
              <select
                value={effectiveTableId}
                onChange={(e) => setSelectedTableId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white"
              >
                {tables.map((t) => (
                  <option key={t.id} value={t.id}>
                    Table #{t.table_no} ({t.capacity} seats)
                  </option>
                ))}
              </select>
            </div>

            {cartEntries.length === 0 ? (
              <p className="text-sm text-stone-500 py-6 text-center">
                Add dishes from the menu to place an order.
              </p>
            ) : (
              <div className="space-y-3 mb-4">
                {cartEntries.map(({ item, qty }) => (
                  <div key={item.id} className="flex justify-between text-sm">
                    <span>
                      {qty}x {item.name}
                    </span>
                    <span className="font-medium">
                      ${(item.price * qty).toFixed(2)}
                    </span>
                  </div>
                ))}
                <div className="pt-3 border-t border-stone-200 flex justify-between font-bold">
                  <span>Subtotal</span>
                  <span>${cartTotal.toFixed(2)}</span>
                </div>
              </div>
            )}

            <button
              disabled={cartEntries.length === 0 || !effectiveTableId || placeOrderMutation.isPending}
              onClick={() =>
                placeOrderMutation.mutate({
                  table_id: Number(effectiveTableId),
                  items: cartEntries.map(({ item, qty }) => ({
                    menu_item_id: item.id,
                    quantity: qty,
                  })),
                })
              }
              className="w-full py-2.5 rounded-xl bg-amber-600 text-white text-sm font-semibold hover:bg-amber-700 disabled:opacity-40 transition"
            >
              {placeOrderMutation.isPending ? 'Sending to Kitchen...' : 'Place Order'}
            </button>
          </div>
        </div>
      )}

      {tab === 'orders' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-4">
            {(ordersQuery.data || []).length === 0 ? (
              <div className="bg-white rounded-2xl border border-stone-200 p-8 text-center text-stone-500 text-sm">
                You have not placed any orders yet.
              </div>
            ) : (
              (ordersQuery.data || []).map((order) => (
                <div
                  key={order.id}
                  className="bg-white rounded-2xl border border-stone-200 p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div>
                      <span className="font-bold text-stone-900">Order #{order.id}</span>
                      <span className="ml-2 text-xs text-stone-500">
                        Table #{order.table_no}
                      </span>
                    </div>
                    <StatusBadge status={order.status} />
                  </div>

                  <ul className="space-y-1 text-sm text-stone-700 mb-4">
                    {order.items.map((it) => (
                      <li key={it.id} className="flex justify-between">
                        <span>
                          {it.quantity}x {it.item_name}
                        </span>
                        <span>${(it.unit_price * it.quantity).toFixed(2)}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => setActiveBillOrderId(order.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-200 text-xs font-semibold hover:bg-stone-50"
                    >
                      <Receipt className="w-3.5 h-3.5" />
                      View Bill
                    </button>
                    {['PLACED', 'ACCEPTED'].includes(order.status) && (
                      <button
                        onClick={() => cancelOrderMutation.mutate(order.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 text-rose-700 text-xs font-semibold hover:bg-rose-50"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Cancel Order
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="bg-white rounded-2xl border border-stone-200 p-5 h-fit">
            <h3 className="font-bold text-stone-900 mb-3">Bill Details</h3>
            {!activeBillOrderId ? (
              <p className="text-sm text-stone-500">
                Select an order to inspect your itemized bill and payments.
              </p>
            ) : billQuery.isLoading ? (
              <p className="text-sm text-stone-500">Loading bill...</p>
            ) : billQuery.data ? (
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-stone-600">Order #{billQuery.data.orderId}</span>
                  <StatusBadge status={billQuery.data.status} />
                </div>
                <div className="flex justify-between pt-2">
                  <span>Subtotal</span>
                  <span>${billQuery.data.subtotal.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-stone-600">
                  <span>Tax ({(billQuery.data.taxRate * 100).toFixed(0)}%)</span>
                  <span>${billQuery.data.taxAmount.toFixed(2)}</span>
                </div>
                <div className="flex justify-between font-bold pt-2 border-t border-stone-200">
                  <span>Total</span>
                  <span>${billQuery.data.total.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-emerald-700">
                  <span>Paid</span>
                  <span>${billQuery.data.paidAmount.toFixed(2)}</span>
                </div>
                <div className="flex justify-between font-semibold text-amber-700">
                  <span>Balance Due</span>
                  <span>${billQuery.data.balanceDue.toFixed(2)}</span>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}

      {tab === 'reservations' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setResFeedback('');
              createReservationMutation.mutate({
                table_id: Number(resTableId || tables[0]?.id),
                starts_at: new Date(resStart).toISOString(),
                ends_at: new Date(resEnd).toISOString(),
              });
            }}
            className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4 h-fit"
          >
            <div className="flex items-center gap-2">
              <Calendar className="w-5 h-5 text-amber-600" />
              <h2 className="font-bold text-stone-900">Book a Table</h2>
            </div>

            {resFeedback && (
              <div className="p-3 rounded-xl bg-stone-100 text-xs text-stone-800">
                {resFeedback}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">
                Table
              </label>
              <select
                value={resTableId || tables[0]?.id || ''}
                onChange={(e) => setResTableId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white"
              >
                {tables.map((t) => (
                  <option key={t.id} value={t.id}>
                    Table #{t.table_no} ({t.capacity} seats)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">
                Starts At
              </label>
              <input
                type="datetime-local"
                required
                value={resStart}
                onChange={(e) => setResStart(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">
                Ends At
              </label>
              <input
                type="datetime-local"
                required
                value={resEnd}
                onChange={(e) => setResEnd(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={createReservationMutation.isPending}
              className="w-full py-2.5 rounded-xl bg-stone-900 text-white text-sm font-semibold hover:bg-stone-800"
            >
              Reserve Table
            </button>
          </form>

          <div className="lg:col-span-2 space-y-3">
            {(reservationsQuery.data || []).map((r) => (
              <div
                key={r.id}
                className="bg-white rounded-2xl border border-stone-200 p-4 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <div className="font-semibold text-stone-900">
                    Table #{r.table_no} ({r.capacity} seats)
                  </div>
                  <div className="text-xs text-stone-500">
                    {new Date(r.starts_at).toLocaleString()} —{' '}
                    {new Date(r.ends_at).toLocaleString()}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={r.status} />
                  {r.status === 'BOOKED' && (
                    <button
                      onClick={() => cancelReservationMutation.mutate(r.id)}
                      className="px-3 py-1 rounded-lg border border-rose-200 text-rose-700 text-xs font-semibold hover:bg-rose-50"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </Layout>
  );
}

