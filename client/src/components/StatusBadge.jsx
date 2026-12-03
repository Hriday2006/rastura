const STATUS_STYLES = {
  PLACED: 'bg-amber-100 text-amber-800 border-amber-200',
  ACCEPTED: 'bg-sky-100 text-sky-800 border-sky-200',
  COOKING: 'bg-orange-100 text-orange-800 border-orange-200',
  READY: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  SERVED: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  PAID: 'bg-stone-200 text-stone-700 border-stone-300',
  CANCELLED: 'bg-rose-100 text-rose-800 border-rose-200',
  FREE: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  RESERVED: 'bg-sky-100 text-sky-800 border-sky-200',
  OCCUPIED: 'bg-rose-100 text-rose-800 border-rose-200',
  CLEANING: 'bg-amber-100 text-amber-800 border-amber-200',
  BOOKED: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  COMPLETED: 'bg-stone-200 text-stone-700 border-stone-300',
};

export default function StatusBadge({ status }) {
  const style = STATUS_STYLES[status] || 'bg-stone-100 text-stone-700 border-stone-200';
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${style}`}
    >
      {status}
    </span>
  );
}

