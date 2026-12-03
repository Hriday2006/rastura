import { LogOut, UtensilsCrossed } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Layout({ title, subtitle, children }) {
  const { user, logout } = useAuth();

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5]">
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur border-b border-stone-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-600 text-white flex items-center justify-center shadow-sm">
              <UtensilsCrossed className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-bold text-stone-900 text-base sm:text-lg leading-tight">
                  {title || 'Atelier Bistro'}
                </h1>
                {user && (
                  <span className="px-2 py-0.5 text-[11px] font-semibold rounded-md bg-stone-900 text-white tracking-wide">
                    {user.role}
                  </span>
                )}
              </div>
              {subtitle && (
                <p className="text-xs text-stone-500 hidden sm:block">{subtitle}</p>
              )}
            </div>
          </div>

          {user && (
            <div className="flex items-center gap-3">
              <div className="text-right hidden sm:block">
                <p className="text-sm font-medium text-stone-800">{user.name}</p>
                <p className="text-xs text-stone-500">{user.email}</p>
              </div>
              <button
                onClick={logout}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-200 text-sm font-medium text-stone-700 hover:bg-stone-100 transition"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign out</span>
              </button>
            </div>
          )}
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {children}
      </main>
    </div>
  );
}

