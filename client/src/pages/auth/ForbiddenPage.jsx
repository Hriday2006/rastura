import { Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth, ROLE_HOME } from '../../context/AuthContext';

export default function ForbiddenPage() {
  const { user } = useAuth();
  const home = user ? ROLE_HOME[user.role] || '/menu' : '/login';

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-[#FAF8F5]">
      <div className="max-w-md w-full bg-white rounded-2xl border border-stone-200 p-8 text-center">
        <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto mb-4">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h1 className="text-2xl font-bold text-stone-900 mb-2">403 — Access Denied</h1>
        <p className="text-sm text-stone-600 mb-6">
          Your account role does not have permission to open this dashboard.
        </p>
        <Link
          to={home}
          className="inline-block px-5 py-2.5 rounded-xl bg-stone-900 text-white text-sm font-semibold hover:bg-stone-800 transition"
        >
          Return to My Dashboard
        </Link>
      </div>
    </div>
  );
}

