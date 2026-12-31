import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Eye, Heart, Plus, ShoppingCart, Trash2 } from 'lucide-react';
import { api } from '../services/api';
import { useApp } from '../context/AppContext';

export default function Favorites() {
  const { user } = useApp();
  const [favorites, setFavorites] = useState([]);
  const [watchlist, setWatchlist] = useState([]);
  const [shopping, setShopping] = useState([]);

  const [watchInput, setWatchInput] = useState('');
  const [shopInput, setShopInput] = useState('');

  const loadAll = () => {
    if (!user) return;
    api.get('/favorites').then((r) => setFavorites(r.data || [])).catch(() => {});
    api.get('/watchlist').then((r) => setWatchlist(r.data || [])).catch(() => {});
    api.get('/shopping-list').then((r) => setShopping(r.data || [])).catch(() => {});
  };

  useEffect(() => {
    loadAll();
  }, [user]);

  if (!user) {
    return (
      <div className="max-w-lg mx-auto px-4 py-14 text-center">
        <div className="card-surface rounded-3xl p-8 space-y-4">
          <Heart className="w-10 h-10 text-[#FF5A64] mx-auto" />
          <h1 className="text-xl font-extrabold text-[#F3F3F5]">Saved Foods, Watchlist &amp; Shopping List</h1>
          <p className="text-xs text-[#B4B6C0]">
            Sign in with your email to save favorite products, maintain an ingredient watchlist, and manage your shopping list.
          </p>
          <Link
            to="/auth"
            className="min-h-[44px] inline-flex items-center px-6 py-2.5 rounded-xl bg-[#E11D2E] hover:bg-[#c81828] text-white text-xs font-bold"
          >
            Sign In / Create Account
          </Link>
        </div>
      </div>
    );
  }

  const addWatch = async (e) => {
    e.preventDefault();
    if (!watchInput.trim()) return;
    await api.post('/watchlist', { keyword: watchInput.trim() });
    setWatchInput('');
    loadAll();
  };

  const addShop = async (e) => {
    e.preventDefault();
    if (!shopInput.trim()) return;
    await api.post('/shopping-list', { item_name: shopInput.trim() });
    setShopInput('');
    loadAll();
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <h1 className="text-2xl sm:text-3xl font-extrabold">Saved Products & Lists</h1>

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Favorites */}
        <section className="card-surface rounded-2xl p-5 space-y-3">
          <h2 className="font-extrabold text-sm flex items-center gap-2">
            <Heart className="w-4 h-4 text-red-500" /> Favorite Products
          </h2>
          {favorites.length === 0 ? (
            <p className="text-xs text-[#3F4E48] dark:text-[#B7C7C0]">No saved products yet.</p>
          ) : (
            <ul className="space-y-2 text-xs">
              {favorites.map((f) => (
                <li key={f.id} className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-black/[0.03] dark:bg-white/[0.04]">
                  <Link
                    to={f.product.barcode ? `/product/${f.product.barcode}` : `/product/id/${f.product.id}`}
                    className="font-bold hover:underline truncate"
                  >
                    {f.product.name}
                  </Link>
                  <button
                    onClick={async () => {
                      await api.delete(`/favorites/${f.product.id}`);
                      loadAll();
                    }}
                    aria-label="Remove favorite"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Personal Ingredient Watchlist */}
        <section className="card-surface rounded-2xl p-5 space-y-3">
          <h2 className="font-extrabold text-sm flex items-center gap-2">
            <Eye className="w-4 h-4 text-[#E88B2E]" /> Ingredient Watchlist
          </h2>
          <form onSubmit={addWatch} className="flex gap-2 text-xs">
            <input
              value={watchInput}
              onChange={(e) => setWatchInput(e.target.value)}
              placeholder="e.g. Palm Oil, INS 102"
              className="flex-1 min-h-[42px] px-3 py-2 rounded-xl bg-[#0D0D10] border border-[#3A3A44] text-[#F3F3F5]"
            />
            <button type="submit" aria-label="Add to watchlist" className="min-w-[42px] min-h-[42px] p-2 rounded-xl bg-[#E11D2E] text-white flex items-center justify-center">
              <Plus className="w-4 h-4" />
            </button>
          </form>
          <ul className="space-y-2 text-xs">
            {watchlist.map((w) => (
              <li key={w.id} className="flex items-center justify-between p-2.5 rounded-xl bg-[#1F1F26] border border-[#2C2C34]">
                <span className="font-semibold text-[#F3F3F5]">{w.keyword}</span>
                <button
                  onClick={async () => {
                    await api.delete(`/watchlist/${w.id}`);
                    loadAll();
                  }}
                  aria-label="Remove watchlist item"
                  className="text-[#B4B6C0] hover:text-[#FF5A64]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </li>
            ))}
          </ul>
        </section>

        {/* Shopping List */}
        <section className="card-surface rounded-2xl p-5 space-y-3">
          <h2 className="font-extrabold text-sm flex items-center gap-2 text-[#F3F3F5]">
            <ShoppingCart className="w-4 h-4 text-[#2FBF71]" /> Smart Shopping List
          </h2>
          <form onSubmit={addShop} className="flex gap-2 text-xs">
            <input
              value={shopInput}
              onChange={(e) => setShopInput(e.target.value)}
              placeholder="e.g. Unsweetened Peanut Butter"
              className="flex-1 min-h-[42px] px-3 py-2 rounded-xl bg-[#0D0D10] border border-[#3A3A44] text-[#F3F3F5]"
            />
            <button type="submit" aria-label="Add shopping item" className="min-w-[42px] min-h-[42px] p-2 rounded-xl bg-[#E11D2E] text-white flex items-center justify-center">
              <Plus className="w-4 h-4" />
            </button>
          </form>
          <ul className="space-y-2 text-xs">
            {shopping.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#1F1F26] border border-[#2C2C34]">
                <button
                  onClick={async () => {
                    await api.patch(`/shopping-list/${s.id}`);
                    loadAll();
                  }}
                  className={`flex items-center gap-2 text-left flex-1 text-[#F3F3F5] ${s.is_checked ? 'line-through opacity-60' : 'font-semibold'}`}
                >
                  <Check className={`w-3.5 h-3.5 ${s.is_checked ? 'text-[#2FBF71]' : 'opacity-30'}`} />
                  <span>{s.item_name}</span>
                </button>
                <button
                  onClick={async () => {
                    await api.delete(`/shopping-list/${s.id}`);
                    loadAll();
                  }}
                  aria-label="Delete shopping item"
                  className="text-[#B4B6C0] hover:text-[#FF5A64]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
