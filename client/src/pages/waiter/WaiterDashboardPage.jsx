import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Bell, Plus, Receipt, CreditCard } from 'lucide-react';
import Layout from '../../components/Layout';
import StatusBadge from '../../components/StatusBadge';
import { apiFetch } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../hooks/useSocket';

export default function WaiterDashboardPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [alerts, setAlerts] = useState([]);
  const [selectedOrderId, setSelectedOrderId] = useState(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('CASH');
  const [payError, setPayError] = useState('');

  // Quick walk-in order state
  const [orderTableId, setOrderTableId] = useState('');
  const [orderItemId, setOrderItemId] = useState('');
  const [orderQty, setOrderQty] = useState(1);
  const [orderFeedback, setOrderFeedback] = useState('');

  const tablesQuery = useQuery({
    queryKey: ['tables'],
    queryFn: () => apiFetch('/api/tables').then((d) => d.tables),
  });

  const ordersQuery = useQuery({
    queryKey: ['orders', 'waiter'],
    queryFn: () => apiFetch('/api/orders').then((d) => d.orders),
  });

  const menuQuery = useQuery({
    queryKey: ['menu'],
    queryFn: () => apiFetch('/api/menu').then((d) => d.items),
  });

  const billQuery = useQuery({
    queryKey: ['bill', selectedOrderId],
    queryFn: () => apiFetch(`/api/orders/${selectedOrderId}/bill`).then((d) => d.bill),
    enabled: Boolean(selectedOrderId),
  });

  useSocket({
    'table:status': () => queryClient.invalidateQueries({ queryKey: ['tables'] }),
    'order:status': () => {
      queryClient.invalidateQueries({ queryKey: ['orders', 'waiter'] });
      if (selectedOrderId) {
        queryClient.invalidateQueries({ queryKey: ['bill', selectedOrderId] });
      }
    },
    'order:ready': (payload) => {
      setAlerts((prev) => [
        {
          id: `${payload.orderId}-${Date.now()}`,
          text: `Order #${payload.orderId} for Table #${payload.table_no} is READY to serve!`,
        },
        ...prev.slice(0, 4),
      ]);
      queryClient.invalidateQueries({ queryKey: ['orders', 'waiter'] });
    },
  });

  const tableStatusMutation = useMutation({
    mutationFn: ({ id, status }) =>
      apiFetch(`/api/tables/${id}/status`, { method: 'PATCH', body: { status } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['tables'] }),
  });

  const serveMutation = useMutation({
    mutationFn: ({ orderId, status }) =>
      apiFetch(`/api/orders/${orderId}/status`, { method: 'PATCH', body: { status } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['orders', 'waiter'] }),
  });

  const placeOrderMutation = useMutation({
    mutationFn: (payload) => apiFetch('/api/orders', { method: 'POST', body: payload }),
    onSuccess: (data) => {
      setOrderFeedback(`Order #${data.order.id} sent to kitchen.`);
      queryClient.invalidateQueries({ queryKey: ['orders', 'waiter'] });
      queryClient.invalidateQueries({ queryKey: ['tables'] });
    },
    onError: (err) => setOrderFeedback(err.message),
  });

  const paymentMutation = useMutation({
    mutationFn: ({ orderId, amount, method }) =>
      apiFetch(`/api/orders/${orderId}/payments`, {
        method: 'POST',
        body: { amount: Number(amount), method },
      }),
    onSuccess: () => {
      setPayAmount('');
      setPayError('');
      queryClient.invalidateQueries({ queryKey: ['bill', selectedOrderId] });
      queryClient.invalidateQueries({ queryKey: ['orders', 'waiter'] });
    },
    onError: (err) => setPayError(err.message),
  });

  const tables = tablesQuery.data || [];
  const myTables = tables.filter((t) => t.waiter_id === user?.id);
  const availableMenu = (menuQuery.data || []).filter((m) => m.is_available);

  return (
    <Layout
      title="Waiter Floor & Service"
      subtitle="Assigned tables, food-ready alerts, serving & split billing"
    >
      {alerts.length > 0 && (
        <div className="mb-6 space-y-2">
          {alerts.map((a) => (
            <div
              key={a.id}
              className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 flex items-center justify-between text-sm font-medium"
            >
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-emerald-600" />
                <span>{a.text}</span>
              </div>
              <button
                onClick={() => setAlerts((prev) => prev.filter((x) => x.id !== a.id))}
                className="text-xs underline"
              >
                Dismiss
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <section>
            <h2 className="font-bold text-stone-900 mb-3">
              Floor View ({myTables.length} assigned to you)
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {tables.map((t) => {
                const isMine = t.waiter_id === user?.id;
                return (
                  <div
                    key={t.id}
                    className={`rounded-2xl border p-3.5 bg-white ${
                      isMine ? 'border-amber-400 ring-1 ring-amber-200' : 'border-stone-200 opacity-75'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-bold text-stone-900">T{t.table_no}</span>
                      <StatusBadge status={t.status} />
                    </div>
                    <p className="text-xs text-stone-500 mb-2">
                      {t.capacity} seats • {isMine ? 'Yours' : t.waiter_name || 'Unassigned'}
                    </p>
                    {isMine && (
                      <select
                        value={t.status}
                        onChange={(e) =>
                          tableStatusMutation.mutate({ id: t.id, status: e.target.value })
                        }
                        className="w-full text-xs px-2 py-1 rounded-lg border border-stone-300 bg-white"
                      >
                        {['FREE', 'RESERVED', 'OCCUPIED', 'CLEANING'].map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          <section>
            <h2 className="font-bold text-stone-900 mb-3">Assigned Orders</h2>
            <div className="space-y-3">
              {(ordersQuery.data || []).map((order) => (
                <div
                  key={order.id}
                  className="bg-white rounded-2xl border border-stone-200 p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-stone-900">Order #{order.id}</span>
                      <span className="text-xs text-stone-500">Table #{order.table_no}</span>
                      <StatusBadge status={order.status} />
                    </div>
                    <div className="text-xs text-stone-600 mt-1">
                      {order.items.map((i) => `${i.quantity}× ${i.item_name}`).join(', ')}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {order.status === 'READY' && (
                      <button
                        onClick={() =>
                          serveMutation.mutate({ orderId: order.id, status: 'SERVED' })
                        }
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                      >
                        Mark Served
                      </button>
                    )}
                    {['PLACED', 'ACCEPTED'].includes(order.status) && (
                      <button
                        onClick={() =>
                          serveMutation.mutate({ orderId: order.id, status: 'CANCELLED' })
                        }
                        className="px-3 py-1.5 rounded-lg border border-rose-200 text-rose-700 text-xs font-semibold hover:bg-rose-50"
                      >
                        Cancel
                      </button>
                    )}
                    <button
                      onClick={() => setSelectedOrderId(order.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-stone-200 text-xs font-semibold hover:bg-stone-50"
                    >
                      <Receipt className="w-3.5 h-3.5" />
                      Bill / Pay
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        <div className="space-y-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setOrderFeedback('');
              const tableId = Number(orderTableId || myTables[0]?.id);
              const itemId = Number(orderItemId || availableMenu[0]?.id);
              if (!tableId || !itemId) return;
              placeOrderMutation.mutate({
                table_id: tableId,
                items: [{ menu_item_id: itemId, quantity: Number(orderQty) }],
              });
            }}
            className="bg-white rounded-2xl border border-stone-200 p-5 space-y-3"
          >
            <div className="flex items-center gap-2">
              <Plus className="w-4 h-4 text-amber-600" />
              <h3 className="font-bold text-stone-900">Take Walk-in Order</h3>
            </div>

            {orderFeedback && (
              <p className="text-xs p-2.5 rounded-lg bg-stone-100 text-stone-800">
                {orderFeedback}
              </p>
            )}

            <select
              value={orderTableId || myTables[0]?.id || ''}
              onChange={(e) => setOrderTableId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white"
            >
              {myTables.map((t) => (
                <option key={t.id} value={t.id}>
                  Table #{t.table_no}
                </option>
              ))}
            </select>

            <select
              value={orderItemId || availableMenu[0]?.id || ''}
              onChange={(e) => setOrderItemId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white"
            >
              {availableMenu.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} (${m.price.toFixed(2)})
                </option>
              ))}
            </select>

            <input
              type="number"
              min={1}
              max={20}
              value={orderQty}
              onChange={(e) => setOrderQty(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
            />

            <button
              type="submit"
              disabled={myTables.length === 0 || placeOrderMutation.isPending}
              className="w-full py-2 rounded-xl bg-stone-900 text-white text-sm font-semibold hover:bg-stone-800 disabled:opacity-40"
            >
              Send Order to Kitchen
            </button>
          </form>

          <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-3">
            <div className="flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-amber-600" />
              <h3 className="font-bold text-stone-900">Bill & Split Payment</h3>
            </div>

            {!selectedOrderId ? (
              <p className="text-xs text-stone-500">
                Click "Bill / Pay" on an order to generate the bill and record payments.
              </p>
            ) : billQuery.data ? (
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span>Order #{billQuery.data.orderId}</span>
                  <StatusBadge status={billQuery.data.status} />
                </div>
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span>${billQuery.data.subtotal.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-stone-500">
                  <span>Tax</span>
                  <span>${billQuery.data.taxAmount.toFixed(2)}</span>
                </div>
                <div className="flex justify-between font-bold border-t pt-2">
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

                {billQuery.data.status === 'SERVED' && billQuery.data.balanceDue > 0 && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      setPayError('');
                      paymentMutation.mutate({
                        orderId: selectedOrderId,
                        amount: payAmount || billQuery.data.balanceDue,
                        method: payMethod,
                      });
                    }}
                    className="pt-3 border-t space-y-2"
                  >
                    {payError && (
                      <p className="text-xs text-rose-600">{payError}</p>
                    )}
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      max={billQuery.data.balanceDue}
                      placeholder={`Amount (max $${billQuery.data.balanceDue.toFixed(2)})`}
                      value={payAmount}
                      onChange={(e) => setPayAmount(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
                    />
                    <select
                      value={payMethod}
                      onChange={(e) => setPayMethod(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white"
                    >
                      <option value="CASH">CASH</option>
                      <option value="CARD">CARD (Test Mode)</option>
                      <option value="UPI">UPI (Test Mode)</option>
                    </select>
                    <button
                      type="submit"
                      disabled={paymentMutation.isPending}
                      className="w-full py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700"
                    >
                      Record Payment
                    </button>
                  </form>
                )}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </Layout>
  );
}

