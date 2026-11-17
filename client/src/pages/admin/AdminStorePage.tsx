import React, { useState, useEffect } from 'react';
import {
  ShoppingBag,
  Search,
  CheckCircle2,
  XCircle,
  Archive,
  Loader2,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Coffee,
} from 'lucide-react';
import { storeService } from '@/services/storeService';
import { ProductStatus } from '@/types/store';
import toast from 'react-hot-toast';

export const AdminStorePage: React.FC = () => {
  const [products, setProducts] = useState<
    Array<{
      id: string;
      name: string;
      cafeName: string;
      categoryName: string;
      price: number;
      stockQuantity: number;
      status: ProductStatus;
      coverImage: string | null;
      createdAt: string;
    }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<ProductStatus | ''>('');
  const [searchInput, setSearchInput] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  useEffect(() => {
    loadProducts();
  }, [statusFilter, page]);

  const loadProducts = async () => {
    setLoading(true);
    try {
      const res = await storeService.getAdminProducts({
        status: statusFilter || undefined,
        search: searchInput.trim() || undefined,
        page,
        limit: 15,
      });
      if (res.success && res.data) {
        setProducts(res.data.products);
        setTotal(res.data.total);
        setTotalPages(res.data.totalPages || 1);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load store products');
    } finally {
      setLoading(false);
    }
  };

  const handleModerate = async (productId: string, status: ProductStatus) => {
    setUpdatingId(productId);
    try {
      await storeService.adminUpdateProductStatus(productId, status);
      toast.success(`Product marked as ${status}`);
      await loadProducts();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update product status');
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-200 dark:border-stone-800 pb-5">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold text-amber-600 uppercase tracking-wider">
            <ShoppingBag className="w-4 h-4" />
            <span>Commerce Moderation</span>
          </div>
          <h1 className="text-2xl font-black text-stone-900 dark:text-white mt-1">
            Cafe Store &amp; Merchandise Catalog
          </h1>
          <p className="text-xs text-stone-500">
            Review, approve, reject, or archive retail products listed across participating cafes ({total} total).
          </p>
        </div>

        <button
          type="button"
          onClick={loadProducts}
          className="px-3.5 py-2 rounded-xl border border-stone-300 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-300 text-xs font-bold transition flex items-center gap-2 self-start cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" /> Refresh
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 justify-between bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4">
        <div className="flex flex-1 gap-2 max-w-md">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  setPage(1);
                  loadProducts();
                }
              }}
              placeholder="Search product or cafe name..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-transparent text-xs text-stone-900 dark:text-white"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              setPage(1);
              loadProducts();
            }}
            className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer"
          >
            Search
          </button>
        </div>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as any);
            setPage(1);
          }}
          aria-label="Filter by product status"
          className="px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 text-xs font-bold text-stone-800 dark:text-stone-200"
        >
          <option value="">All Product Statuses</option>
          <option value="PUBLISHED">PUBLISHED</option>
          <option value="PENDING_REVIEW">PENDING_REVIEW</option>
          <option value="DRAFT">DRAFT</option>
          <option value="OUT_OF_STOCK">OUT_OF_STOCK</option>
          <option value="REJECTED">REJECTED</option>
          <option value="ARCHIVED">ARCHIVED</option>
        </select>
      </div>

      {/* Product Moderation Table */}
      <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl overflow-hidden shadow-xs">
        {loading ? (
          <div className="py-16 flex justify-center">
            <Loader2 className="w-7 h-7 animate-spin text-amber-600" />
          </div>
        ) : products.length === 0 ? (
          <div className="p-12 text-center text-sm text-stone-500">
            No cafe store products matched your filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-stone-50 dark:bg-stone-800/70 border-b border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-300 font-bold uppercase">
                <tr>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Cafe</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3 text-right">Price</th>
                  <th className="px-4 py-3 text-right">Stock</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Moderation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200 dark:divide-stone-800">
                {products.map((p) => {
                  const busy = updatingId === p.id;
                  return (
                    <tr key={p.id} className="hover:bg-stone-50 dark:hover:bg-stone-800/40">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-lg bg-stone-100 dark:bg-stone-800 overflow-hidden shrink-0">
                            {p.coverImage ? (
                              <img src={p.coverImage} alt={p.name} className="w-full h-full object-cover" />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-stone-400">
                                <Coffee className="w-4 h-4" />
                              </div>
                            )}
                          </div>
                          <span className="font-bold text-stone-900 dark:text-white">{p.name}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-medium text-stone-700 dark:text-stone-300">{p.cafeName}</td>
                      <td className="px-4 py-3 text-stone-500">{p.categoryName}</td>
                      <td className="px-4 py-3 text-right font-bold text-stone-900 dark:text-white">
                        ₱{p.price.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-stone-700 dark:text-stone-300">
                        {p.stockQuantity}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            p.status === 'PUBLISHED'
                              ? 'bg-emerald-500/15 text-emerald-600'
                              : p.status === 'REJECTED'
                              ? 'bg-rose-500/15 text-rose-500'
                              : 'bg-stone-500/15 text-stone-500 dark:text-stone-300'
                          }`}
                        >
                          {p.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {p.status !== 'PUBLISHED' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleModerate(p.id, 'PUBLISHED')}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" /> Publish
                            </button>
                          )}
                          {p.status !== 'REJECTED' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleModerate(p.id, 'REJECTED')}
                              className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" /> Reject
                            </button>
                          )}
                          {p.status !== 'ARCHIVED' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleModerate(p.id, 'ARCHIVED')}
                              className="px-2.5 py-1 rounded-lg border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-300 font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Archive className="w-3.5 h-3.5" /> Archive
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="p-2 rounded-xl border border-stone-300 dark:border-stone-700 disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-xs font-bold text-stone-700 dark:text-stone-300">
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="p-2 rounded-xl border border-stone-300 dark:border-stone-700 disabled:opacity-40 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
};

export default AdminStorePage;
