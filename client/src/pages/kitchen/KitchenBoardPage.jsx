import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Flame, CheckCircle2, ChefHat } from 'lucide-react';
import Layout from '../../components/Layout';
import StatusBadge from '../../components/StatusBadge';
import { apiFetch } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../hooks/useSocket';

const NEXT_ACTION = {
  PLACED: { status: 'ACCEPTED', label: 'Accept Ticket', style: 'bg-sky-600 hover:bg-sky-700' },
  ACCEPTED: { status: 'COOKING', label: 'Start Cooking', style: 'bg-amber-600 hover:bg-amber-700' },
  COOKING: { status: 'READY', label: 'Mark Ready', style: 'bg-emerald-600 hover:bg-emerald-700' },
};

export default function KitchenBoardPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const ordersQuery = useQuery({
    queryKey: ['orders', 'kitchen'],
    queryFn: () => apiFetch('/api/orders').then((d) => d.orders),
  });

  const menuQuery = useQuery({
    queryKey: ['menu'],
    queryFn: () => apiFetch('/api/menu').then((d) => d.items),
  });

  useSocket({
    'order:new': () => queryClient.invalidateQueries({ queryKey: ['orders', 'kitchen'] }),
    'order:status': () => queryClient.invalidateQueries({ queryKey: ['orders', 'kitchen'] }),
    'menu:availability': () => queryClient.invalidateQueries({ queryKey: ['menu'] }),
  });

  const transitionMutation = useMutation({
    mutationFn: ({ orderId, status }) =>
      apiFetch(`/api/orders/${orderId}/status`, {
        method: 'PATCH',
        body: { status },
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['orders', 'kitchen'] }),
  });

  const availabilityMutation = useMutation({
    mutationFn: ({ id, is_available }) =>
      apiFetch(`/api/menu/${id}/availability`, {
        method: 'PATCH',
        body: { is_available },
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['menu'] }),
  });

  const activeOrders = (ordersQuery.data || []).filter((o) =>
    ['PLACED', 'ACCEPTED', 'COOKING', 'READY'].includes(o.status)
  );

  return (
    <Layout
      title="Kitchen Display Board"
      subtitle={
        user?.speciality
          ? `Speciality: ${user.speciality} • Live ticket queue`
          : 'Live kitchen queue & item availability'
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center gap-2">
            <Flame className="w-5 h-5 text-amber-600" />
            <h2 className="font-bold text-stone-900">
              Active Kitchen Tickets ({activeOrders.length})
            </h2>
          </div>

          {activeOrders.length === 0 ? (
            <div className="bg-white rounded-2xl border border-stone-200 p-8 text-center text-stone-500 text-sm">
              No active kitchen tickets right now.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {activeOrders.map((order) => {
                const action = NEXT_ACTION[order.status];
                return (
                  <div
                    key={order.id}
                    className="bg-white rounded-2xl border border-stone-200 p-5 flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <div>
                          <span className="font-bold text-stone-900">
                            Order #{order.id}
                          </span>
                          <span className="ml-2 text-xs font-medium text-stone-500">
                            Table #{order.table_no}
                          </span>
                        </div>
                        <StatusBadge status={order.status} />
                      </div>

                      <ul className="space-y-1.5 text-sm text-stone-800 mb-4">
                        {order.items.map((it) => (
                          <li key={it.id} className="flex justify-between">
                            <span className="font-medium">
                              {it.quantity}× {it.item_name}
                            </span>
                            <span className="text-xs text-stone-500">
                              {it.item_category}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {action ? (
                      <button
                        disabled={transitionMutation.isPending}
                        onClick={() =>
                          transitionMutation.mutate({
                            orderId: order.id,
                            status: action.status,
                          })
                        }
                        className={`w-full py-2 rounded-xl text-white text-sm font-semibold transition ${action.style}`}
                      >
                        {action.label}
                      </button>
                    ) : (
                      <div className="flex items-center justify-center gap-1.5 text-xs font-semibold text-emerald-700 py-2 bg-emerald-50 rounded-xl">
                        <CheckCircle2 className="w-4 h-4" />
                        Ready for waiter pickup
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-stone-200 p-5 h-fit">
          <div className="flex items-center gap-2 mb-4">
            <ChefHat className="w-5 h-5 text-stone-700" />
            <h2 className="font-bold text-stone-900">Menu Availability</h2>
          </div>

          <div className="space-y-2.5">
            {(menuQuery.data || []).map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 py-2 border-b border-stone-100 last:border-0"
              >
                <div>
                  <div className="text-sm font-medium text-stone-900">
                    {item.name}
                  </div>
                  <div className="text-xs text-stone-500">{item.category}</div>
                </div>
                <button
                  onClick={() =>
                    availabilityMutation.mutate({
                      id: item.id,
                      is_available: !item.is_available,
                    })
                  }
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition ${
                    item.is_available
                      ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                      : 'bg-rose-100 text-rose-800 hover:bg-rose-200'
                  }`}
                >
                  {item.is_available ? 'In Stock' : 'Out of Stock'}
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Layout>
  );
}

