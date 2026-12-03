import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { BarChart3, Users, Utensils, Grid3X3, CalendarClock, QrCode } from 'lucide-react';
import Layout from '../../components/Layout';
import StatusBadge from '../../components/StatusBadge';
import { apiFetch } from '../../api/client';
import { useSocket } from '../../hooks/useSocket';

export default function AdminDashboardPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState('reports');
  const [qrTable, setQrTable] = useState(null);

  // Forms
  const [menuForm, setMenuForm] = useState({ name: '', category: 'Mains', price: '' });
  const [tableForm, setTableForm] = useState({ table_no: '', capacity: 4, waiter_id: '' });
  const [staffForm, setStaffForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'WAITER',
    speciality: '',
  });
  const [shiftForm, setShiftForm] = useState({ user_id: '', starts_at: '', ends_at: '' });
  const [feedback, setFeedback] = useState('');

  const reportsQuery = useQuery({
    queryKey: ['reports', 'sales'],
    queryFn: () => apiFetch('/api/reports/sales'),
  });
  const menuQuery = useQuery({
    queryKey: ['menu'],
    queryFn: () => apiFetch('/api/menu').then((d) => d.items),
  });
  const tablesQuery = useQuery({
    queryKey: ['tables'],
    queryFn: () => apiFetch('/api/tables').then((d) => d.tables),
  });
  const usersQuery = useQuery({
    queryKey: ['users'],
    queryFn: () => apiFetch('/api/users').then((d) => d.users),
  });
  const shiftsQuery = useQuery({
    queryKey: ['shifts'],
    queryFn: () => apiFetch('/api/shifts').then((d) => d.shifts),
  });
  const ordersQuery = useQuery({
    queryKey: ['orders', 'admin'],
    queryFn: () => apiFetch('/api/orders').then((d) => d.orders),
  });

  useSocket({
    'table:status': () => queryClient.invalidateQueries({ queryKey: ['tables'] }),
    'order:status': () => {
      queryClient.invalidateQueries({ queryKey: ['orders', 'admin'] });
      queryClient.invalidateQueries({ queryKey: ['reports', 'sales'] });
    },
    'menu:availability': () => queryClient.invalidateQueries({ queryKey: ['menu'] }),
  });

  const addMenuMutation = useMutation({
    mutationFn: (payload) => apiFetch('/api/menu', { method: 'POST', body: payload }),
    onSuccess: () => {
      setMenuForm({ name: '', category: 'Mains', price: '' });
      setFeedback('Menu item added.');
      queryClient.invalidateQueries({ queryKey: ['menu'] });
    },
    onError: (e) => setFeedback(e.message),
  });

  const deleteMenuMutation = useMutation({
    mutationFn: (id) => apiFetch(`/api/menu/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['menu'] }),
  });

  const toggleMenuMutation = useMutation({
    mutationFn: ({ id, is_available }) =>
      apiFetch(`/api/menu/${id}/availability`, {
        method: 'PATCH',
        body: { is_available },
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['menu'] }),
  });

  const addTableMutation = useMutation({
    mutationFn: (payload) => apiFetch('/api/tables', { method: 'POST', body: payload }),
    onSuccess: () => {
      setTableForm({ table_no: '', capacity: 4, waiter_id: '' });
      setFeedback('Table created.');
      queryClient.invalidateQueries({ queryKey: ['tables'] });
    },
    onError: (e) => setFeedback(e.message),
  });

  const assignWaiterMutation = useMutation({
    mutationFn: ({ id, waiter_id }) =>
      apiFetch(`/api/tables/${id}`, {
        method: 'PATCH',
        body: { waiter_id: waiter_id ? Number(waiter_id) : null },
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['tables'] }),
  });

  const addStaffMutation = useMutation({
    mutationFn: (payload) => apiFetch('/api/users', { method: 'POST', body: payload }),
    onSuccess: () => {
      setStaffForm({ name: '', email: '', password: '', role: 'WAITER', speciality: '' });
      setFeedback('Staff account created.');
      queryClient.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (e) => setFeedback(e.message),
  });

  const toggleUserActiveMutation = useMutation({
    mutationFn: ({ id, is_active }) =>
      apiFetch(`/api/users/${id}`, { method: 'PATCH', body: { is_active } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['users'] }),
  });

  const addShiftMutation = useMutation({
    mutationFn: (payload) => apiFetch('/api/shifts', { method: 'POST', body: payload }),
    onSuccess: () => {
      setShiftForm({ user_id: '', starts_at: '', ends_at: '' });
      setFeedback('Shift scheduled.');
      queryClient.invalidateQueries({ queryKey: ['shifts'] });
    },
    onError: (e) => setFeedback(e.message),
  });

  const waiters = (usersQuery.data || []).filter((u) => u.role === 'WAITER' && u.is_active);
  const staff = (usersQuery.data || []).filter((u) => u.role !== 'CUSTOMER');
  const report = reportsQuery.data;

  const tabs = [
    { id: 'reports', label: 'Sales & Reports', icon: BarChart3 },
    { id: 'menu', label: 'Menu', icon: Utensils },
    { id: 'tables', label: 'Tables & QR', icon: Grid3X3 },
    { id: 'staff', label: 'Staff & Shifts', icon: Users },
    { id: 'orders', label: 'All Orders', icon: CalendarClock },
  ];

  return (
    <Layout
      title="Admin Control Center"
      subtitle="Staff, menu, floor tables, shifts & daily sales analytics"
    >
      <div className="flex flex-wrap gap-2 mb-6">
        {tabs.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => {
                setTab(t.id);
                setFeedback('');
              }}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition ${
                tab === t.id
                  ? 'bg-stone-900 text-white'
                  : 'bg-white text-stone-700 border border-stone-200 hover:bg-stone-50'
              }`}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {feedback && (
        <div className="mb-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900">
          {feedback}
        </div>
      )}

      {tab === 'reports' && report && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            {[
              { label: "Today's Revenue", val: `$${report.summary.today_revenue.toFixed(2)}` },
              { label: 'Total Revenue', val: `$${report.summary.total_revenue.toFixed(2)}` },
              { label: 'Active / Total Orders', val: report.summary.total_orders },
              { label: 'Paid Orders', val: report.summary.paid_orders },
            ].map((card) => (
              <div key={card.label} className="bg-white rounded-2xl border border-stone-200 p-5">
                <div className="text-xs font-semibold text-stone-500">{card.label}</div>
                <div className="text-2xl font-bold text-stone-900 mt-1">{card.val}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl border border-stone-200 p-5">
              <h3 className="font-bold text-stone-900 mb-3">Top Menu Items</h3>
              {report.topItems.length === 0 ? (
                <p className="text-sm text-stone-500">No orders recorded yet.</p>
              ) : (
                <div className="space-y-2 text-sm">
                  {report.topItems.map((item) => (
                    <div key={item.id} className="flex justify-between py-1.5 border-b border-stone-100 last:border-0">
                      <span>
                        {item.name} <span className="text-xs text-stone-400">({item.category})</span>
                      </span>
                      <span className="font-semibold">
                        {item.units_sold} sold • ${item.gross_sales.toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white rounded-2xl border border-stone-200 p-5">
              <h3 className="font-bold text-stone-900 mb-3">Daily Revenue</h3>
              {report.dailySales.length === 0 ? (
                <p className="text-sm text-stone-500">No payments recorded yet.</p>
              ) : (
                <div className="space-y-2 text-sm">
                  {report.dailySales.map((d) => (
                    <div key={d.day} className="flex justify-between py-1.5 border-b border-stone-100 last:border-0">
                      <span>{d.day}</span>
                      <span className="font-semibold">
                        {d.orders_paid} orders • ${d.revenue.toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'menu' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              addMenuMutation.mutate({
                name: menuForm.name,
                category: menuForm.category,
                price: Number(menuForm.price),
              });
            }}
            className="bg-white rounded-2xl border border-stone-200 p-5 space-y-3 h-fit"
          >
            <h3 className="font-bold text-stone-900">Add Menu Item</h3>
            <input
              required
              placeholder="Dish name"
              value={menuForm.name}
              onChange={(e) => setMenuForm((f) => ({ ...f, name: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
            />
            <input
              required
              placeholder="Category (e.g. Starters, Mains)"
              value={menuForm.category}
              onChange={(e) => setMenuForm((f) => ({ ...f, category: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
            />
            <input
              required
              type="number"
              step="0.01"
              min="0"
              placeholder="Price"
              value={menuForm.price}
              onChange={(e) => setMenuForm((f) => ({ ...f, price: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
            />
            <button
              type="submit"
              className="w-full py-2 rounded-xl bg-stone-900 text-white text-sm font-semibold hover:bg-stone-800"
            >
              Add Item
            </button>
          </form>

          <div className="lg:col-span-2 bg-white rounded-2xl border border-stone-200 p-5 space-y-2">
            {(menuQuery.data || []).map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5 border-b border-stone-100 last:border-0"
              >
                <div>
                  <div className="font-semibold text-stone-900">{item.name}</div>
                  <div className="text-xs text-stone-500">
                    {item.category} • ${item.price.toFixed(2)}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() =>
                      toggleMenuMutation.mutate({
                        id: item.id,
                        is_available: !item.is_available,
                      })
                    }
                    className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                      item.is_available
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {item.is_available ? 'Available' : 'Out of Stock'}
                  </button>
                  <button
                    onClick={() => deleteMenuMutation.mutate(item.id)}
                    className="px-3 py-1 rounded-lg border border-stone-200 text-xs font-semibold text-stone-600 hover:bg-stone-100"
                  >
                    Hide
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'tables' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              addTableMutation.mutate({
                table_no: Number(tableForm.table_no),
                capacity: Number(tableForm.capacity),
                waiter_id: tableForm.waiter_id ? Number(tableForm.waiter_id) : null,
              });
            }}
            className="bg-white rounded-2xl border border-stone-200 p-5 space-y-3 h-fit"
          >
            <h3 className="font-bold text-stone-900">Add Dining Table</h3>
            <input
              required
              type="number"
              min="1"
              placeholder="Table number"
              value={tableForm.table_no}
              onChange={(e) => setTableForm((f) => ({ ...f, table_no: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
            />
            <input
              required
              type="number"
              min="1"
              placeholder="Capacity"
              value={tableForm.capacity}
              onChange={(e) => setTableForm((f) => ({ ...f, capacity: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
            />
            <select
              value={tableForm.waiter_id}
              onChange={(e) => setTableForm((f) => ({ ...f, waiter_id: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white"
            >
              <option value="">Unassigned</option>
              {waiters.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="w-full py-2 rounded-xl bg-stone-900 text-white text-sm font-semibold hover:bg-stone-800"
            >
              Create Table
            </button>
          </form>

          <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {(tablesQuery.data || []).map((t) => (
              <div key={t.id} className="bg-white rounded-2xl border border-stone-200 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-stone-900">
                    Table #{t.table_no} ({t.capacity} seats)
                  </span>
                  <StatusBadge status={t.status} />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-stone-500 mb-1">
                    Assigned Waiter
                  </label>
                  <select
                    value={t.waiter_id || ''}
                    onChange={(e) =>
                      assignWaiterMutation.mutate({ id: t.id, waiter_id: e.target.value })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 text-xs bg-white"
                  >
                    <option value="">Unassigned</option>
                    {waiters.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  onClick={() => setQrTable(t)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 hover:underline"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  View Table QR Code
                </button>
              </div>
            ))}
          </div>

          {qrTable && (
            <div
              onClick={() => setQrTable(null)}
              className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="bg-white rounded-2xl p-6 max-w-xs w-full text-center space-y-3"
              >
                <h4 className="font-bold text-stone-900">Table #{qrTable.table_no} QR</h4>
                <img
                  src={qrTable.qr_code_data_url}
                  alt={`Table ${qrTable.table_no} QR`}
                  className="mx-auto w-44 h-44 border rounded-xl"
                />
                <p className="text-xs text-stone-500 break-all">{qrTable.qr_url}</p>
                <button
                  onClick={() => setQrTable(null)}
                  className="w-full py-2 rounded-xl bg-stone-900 text-white text-sm font-semibold"
                >
                  Close
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'staff' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="space-y-6">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                addStaffMutation.mutate({
                  ...staffForm,
                  speciality: staffForm.role === 'CHEF' ? staffForm.speciality : undefined,
                });
              }}
              className="bg-white rounded-2xl border border-stone-200 p-5 space-y-3"
            >
              <h3 className="font-bold text-stone-900">Create Staff Account</h3>
              <input
                required
                placeholder="Full name"
                value={staffForm.name}
                onChange={(e) => setStaffForm((f) => ({ ...f, name: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
              />
              <input
                required
                type="email"
                placeholder="Email"
                value={staffForm.email}
                onChange={(e) => setStaffForm((f) => ({ ...f, email: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
              />
              <input
                required
                type="password"
                minLength={6}
                placeholder="Password"
                value={staffForm.password}
                onChange={(e) => setStaffForm((f) => ({ ...f, password: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
              />
              <select
                value={staffForm.role}
                onChange={(e) => setStaffForm((f) => ({ ...f, role: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white"
              >
                <option value="WAITER">WAITER</option>
                <option value="CHEF">CHEF</option>
                <option value="ADMIN">ADMIN</option>
              </select>
              {staffForm.role === 'CHEF' && (
                <input
                  placeholder="Chef speciality (e.g. Pasta, Grill)"
                  value={staffForm.speciality}
                  onChange={(e) => setStaffForm((f) => ({ ...f, speciality: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
                />
              )}
              <button
                type="submit"
                className="w-full py-2 rounded-xl bg-stone-900 text-white text-sm font-semibold"
              >
                Create Staff
              </button>
            </form>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                addShiftMutation.mutate({
                  user_id: Number(shiftForm.user_id || staff[0]?.id),
                  starts_at: new Date(shiftForm.starts_at).toISOString(),
                  ends_at: new Date(shiftForm.ends_at).toISOString(),
                });
              }}
              className="bg-white rounded-2xl border border-stone-200 p-5 space-y-3"
            >
              <h3 className="font-bold text-stone-900">Assign Shift</h3>
              <select
                value={shiftForm.user_id || staff[0]?.id || ''}
                onChange={(e) => setShiftForm((f) => ({ ...f, user_id: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white"
              >
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.role})
                  </option>
                ))}
              </select>
              <input
                required
                type="datetime-local"
                value={shiftForm.starts_at}
                onChange={(e) => setShiftForm((f) => ({ ...f, starts_at: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
              />
              <input
                required
                type="datetime-local"
                value={shiftForm.ends_at}
                onChange={(e) => setShiftForm((f) => ({ ...f, ends_at: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
              />
              <button
                type="submit"
                className="w-full py-2 rounded-xl bg-amber-600 text-white text-sm font-semibold"
              >
                Schedule Shift
              </button>
            </form>
          </div>

          <div className="lg:col-span-2 space-y-6">
            <div className="bg-white rounded-2xl border border-stone-200 p-5">
              <h3 className="font-bold text-stone-900 mb-3">Staff Directory</h3>
              <div className="space-y-2">
                {staff.map((u) => (
                  <div
                    key={u.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2 border-b border-stone-100 last:border-0"
                  >
                    <div>
                      <div className="font-semibold text-stone-900">
                        {u.name}{' '}
                        <span className="text-xs px-2 py-0.5 rounded bg-stone-100 text-stone-700">
                          {u.role}
                        </span>
                      </div>
                      <div className="text-xs text-stone-500">
                        {u.email} {u.speciality ? `• ${u.speciality}` : ''}
                      </div>
                    </div>
                    <button
                      onClick={() =>
                        toggleUserActiveMutation.mutate({ id: u.id, is_active: !u.is_active })
                      }
                      className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                        u.is_active
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {u.is_active ? 'Active' : 'Deactivated'}
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-stone-200 p-5">
              <h3 className="font-bold text-stone-900 mb-3">Upcoming Shifts</h3>
              <div className="space-y-2 text-sm">
                {(shiftsQuery.data || []).map((s) => (
                  <div key={s.id} className="flex justify-between py-1.5 border-b border-stone-100 last:border-0">
                    <span className="font-medium">
                      {s.user_name} ({s.user_role})
                    </span>
                    <span className="text-xs text-stone-500">
                      {new Date(s.starts_at).toLocaleString()} — {new Date(s.ends_at).toLocaleTimeString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'orders' && (
        <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-3">
          <h3 className="font-bold text-stone-900">All Restaurant Orders</h3>
          {(ordersQuery.data || []).map((o) => (
            <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 border-b border-stone-100 last:border-0">
              <div>
                <span className="font-semibold">Order #{o.id}</span>
                <span className="ml-2 text-xs text-stone-500">
                  Table #{o.table_no} • {o.customer_name || 'Walk-in'}
                </span>
                <div className="text-xs text-stone-600">
                  {o.items.map((i) => `${i.quantity}× ${i.item_name}`).join(', ')}
                </div>
              </div>
              <StatusBadge status={o.status} />
            </div>
          ))}
        </div>
      )}
    </Layout>
  );
}

