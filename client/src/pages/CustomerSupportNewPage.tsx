import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  LifeBuoy,
  Loader2,
  Upload,
  X,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { MainLayout } from '@/components/layout/MainLayout';
import { PageContainer } from '@/components/layout/PageContainer';
import { supportService } from '@/services/supportService';
import {
  CustomerLinkableRecords,
  SUPPORT_CATEGORY_OPTIONS,
  SupportCategory,
  SupportPriority,
} from '@/types/support';
import toast from 'react-hot-toast';

const VALID_CATEGORIES = new Set<string>(SUPPORT_CATEGORY_OPTIONS.map((c) => c.value));

export default function CustomerSupportNewPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const qpCategory = searchParams.get('category');
  const qpCafeId = searchParams.get('cafeId') || '';
  const qpOrderId = searchParams.get('orderId') || '';
  const qpReturnId = searchParams.get('returnRequestId') || '';
  const qpRefundId = searchParams.get('refundId') || '';
  const qpInquiryId = searchParams.get('inquiryId') || '';
  const qpRefType = searchParams.get('referenceType') || '';
  const qpRefId = searchParams.get('referenceId') || '';
  const qpSubject = searchParams.get('subject') || '';

  const [records, setRecords] = useState<CustomerLinkableRecords | null>(null);
  const [loadingRecords, setLoadingRecords] = useState(true);

  const [category, setCategory] = useState<SupportCategory>(
    qpCategory && VALID_CATEGORIES.has(qpCategory)
      ? (qpCategory as SupportCategory)
      : 'ORDER_ISSUE'
  );
  const [priority, setPriority] = useState<SupportPriority>('NORMAL');
  const [cafeId, setCafeId] = useState(qpCafeId);
  const [orderId, setOrderId] = useState(qpOrderId);
  const [returnRequestId, setReturnRequestId] = useState(qpReturnId);
  const [refundId, setRefundId] = useState(qpRefundId);
  const [inquiryId, setInquiryId] = useState(qpInquiryId);
  const [referenceType] = useState(qpRefType);
  const [referenceId] = useState(qpRefId);

  const [subject, setSubject] = useState(qpSubject);
  const [description, setDescription] = useState('');
  const [queuedFiles, setQueuedFiles] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    supportService
      .getLinkableRecords()
      .then((res) => {
        if (res.success && res.data) {
          setRecords(res.data);
          // Auto-fill cafeId from linked order/return/refund/inquiry if missing
          if (!qpCafeId && qpOrderId) {
            const ord = res.data.orders.find((o) => o.id === qpOrderId);
            if (ord?.cafeId) setCafeId(ord.cafeId);
          }
          if (!qpCafeId && qpReturnId) {
            const ret = res.data.returns.find((r) => r.id === qpReturnId);
            if (ret?.cafeId) setCafeId(ret.cafeId);
            if (ret?.orderId && !qpOrderId) setOrderId(ret.orderId);
          }
          if (!qpCafeId && qpRefundId) {
            const rf = res.data.refunds.find((r) => r.id === qpRefundId);
            if (rf?.cafeId) setCafeId(rf.cafeId);
            if (rf?.orderId && !qpOrderId) setOrderId(rf.orderId);
          }
          if (!qpCafeId && qpInquiryId) {
            const inq = res.data.inquiries.find((i) => i.id === qpInquiryId);
            if (inq?.cafeId) setCafeId(inq.cafeId);
          }
        }
      })
      .catch(() => {
        // user can still submit case cleanly without preloaded records
      })
      .finally(() => setLoadingRecords(false));
  }, []);

  const handleOrderChange = (nextOrderId: string) => {
    setOrderId(nextOrderId);
    if (nextOrderId && records) {
      const ord = records.orders.find((o) => o.id === nextOrderId);
      if (ord?.cafeId) setCafeId(ord.cafeId);
    }
  };

  const handleReturnChange = (nextReturnId: string) => {
    setReturnRequestId(nextReturnId);
    if (nextReturnId && records) {
      const ret = records.returns.find((r) => r.id === nextReturnId);
      if (ret) {
        if (ret.orderId) setOrderId(ret.orderId);
        if (ret.cafeId) setCafeId(ret.cafeId);
      }
    }
  };

  const handleRefundChange = (nextRefundId: string) => {
    setRefundId(nextRefundId);
    if (nextRefundId && records) {
      const rf = records.refunds.find((r) => r.id === nextRefundId);
      if (rf) {
        if (rf.orderId) setOrderId(rf.orderId);
        if (rf.cafeId) setCafeId(rf.cafeId);
        if (rf.returnRequestId) setReturnRequestId(rf.returnRequestId);
      }
    }
  };

  const handleAddFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    const valid = files.filter((f) => ['image/jpeg', 'image/png', 'image/webp'].includes(f.type));
    if (valid.length < files.length) {
      toast.error('Only JPEG, PNG, and WebP images are supported');
    }
    setQueuedFiles((prev) => [...prev, ...valid].slice(0, 5));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (subject.trim().length < 4) {
      toast.error('Please enter a subject (at least 4 characters)');
      return;
    }
    if (description.trim().length < 10) {
      toast.error('Please describe the issue in detail (at least 10 characters)');
      return;
    }

    setSubmitting(true);
    try {
      const res = await supportService.createCustomerCase({
        category,
        priority,
        subject: subject.trim(),
        description: description.trim(),
        cafeId: cafeId || null,
        orderId: orderId || null,
        returnRequestId: returnRequestId || null,
        refundId: refundId || null,
        inquiryId: inquiryId || null,
        referenceType: referenceType || null,
        referenceId: referenceId || null,
      });

      const createdCase = res.data;
      if (queuedFiles.length > 0 && createdCase?.id) {
        let uploadFailed = 0;
        for (const file of queuedFiles) {
          try {
            await supportService.uploadAttachment(createdCase.id, file);
          } catch {
            uploadFailed += 1;
          }
        }
        if (uploadFailed > 0) {
          toast.error(`Case opened, but ${uploadFailed} attachment(s) failed to upload.`);
        }
      }

      toast.success(`Support case ${createdCase.caseNumber} submitted`);
      navigate(`/dashboard/support/${createdCase.id}`);
    } catch (err: any) {
      toast.error(err?.message || 'Unable to submit support case');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <MainLayout>
      <PageContainer className="py-8 sm:py-12 max-w-4xl mx-auto">
        <div className="space-y-6">
          <Link
            to="/dashboard/support"
            className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-brand-coffee hover:underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to My Support Cases
          </Link>

          <div className="bg-white border border-brand-border rounded-3xl p-6 sm:p-8 shadow-xs space-y-6">
            <div className="space-y-1.5 border-b border-brand-border pb-5">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-brand-coffee">
                <LifeBuoy className="w-4 h-4" />
                <span>Open a Support Case or Dispute</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-serif font-bold text-brand-charcoal">
                How can we help?
              </h1>
              <p className="text-sm text-brand-muted">
                Provide clear details and link any relevant order, return, refund, or cafe record so our support team and the cafe owner can investigate promptly.
              </p>
            </div>

            {referenceType && referenceId && (
              <div className="p-3.5 rounded-xl bg-brand-cream/60 border border-brand-border text-xs text-brand-charcoal">
                Contextual Reference Attached:{' '}
                <strong className="font-mono">
                  {referenceType} ({referenceId})
                </strong>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-brand-charcoal mb-1.5">
                    Issue Category *
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as SupportCategory)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-brand-border bg-white text-sm text-brand-charcoal"
                  >
                    {SUPPORT_CATEGORY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-brand-charcoal mb-1.5">
                    Urgency / Priority
                  </label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as SupportPriority)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-brand-border bg-white text-sm text-brand-charcoal"
                  >
                    <option value="LOW">Low — General Question</option>
                    <option value="NORMAL">Normal — Standard Issue</option>
                    <option value="HIGH">High — Active Order / Payment Issue</option>
                    <option value="URGENT">Urgent — Time-Sensitive Delivery / Billing Dispute</option>
                  </select>
                </div>
              </div>

              {/* Linkable Records */}
              <div className="p-4 rounded-2xl bg-brand-cream/30 border border-brand-border space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-brand-charcoal">
                    Link Related Record (Optional)
                  </span>
                  {loadingRecords && (
                    <span className="text-[11px] text-brand-muted flex items-center gap-1">
                      <Loader2 className="w-3 h-3 animate-spin" /> Loading your records...
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-brand-muted mb-1">
                      Related Order
                    </label>
                    <select
                      value={orderId}
                      onChange={(e) => handleOrderChange(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-brand-border bg-white text-xs text-brand-charcoal"
                    >
                      <option value="">None selected</option>
                      {(records?.orders || []).map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.orderNumber} — {o.cafe?.name || 'Cafe'} (₱{o.totalAmount.toFixed(2)})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-brand-muted mb-1">
                      Related Cafe
                    </label>
                    <select
                      value={cafeId}
                      onChange={(e) => setCafeId(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-brand-border bg-white text-xs text-brand-charcoal"
                    >
                      <option value="">Not cafe-specific / Platform issue</option>
                      {(records?.cafes || []).map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.city})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-brand-muted mb-1">
                      Related Return Request
                    </label>
                    <select
                      value={returnRequestId}
                      onChange={(e) => handleReturnChange(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-brand-border bg-white text-xs text-brand-charcoal"
                    >
                      <option value="">None selected</option>
                      {(records?.returns || []).map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.returnNumber} — {r.status.replace(/_/g, ' ')}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-brand-muted mb-1">
                      Related Refund Record
                    </label>
                    <select
                      value={refundId}
                      onChange={(e) => handleRefundChange(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-brand-border bg-white text-xs text-brand-charcoal"
                    >
                      <option value="">None selected</option>
                      {(records?.refunds || []).map((rf) => (
                        <option key={rf.id} value={rf.id}>
                          {rf.refundNumber} — ₱{rf.amount.toFixed(2)} ({rf.status.replace(/_/g, ' ')})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {inquiryId && records?.inquiries && (
                  <div className="text-xs text-brand-charcoal">
                    Linked Inquiry:{' '}
                    <strong>
                      {records.inquiries.find((i) => i.id === inquiryId)?.subject || inquiryId}
                    </strong>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-brand-charcoal mb-1.5">
                  Subject * (4–200 characters)
                </label>
                <input
                  type="text"
                  required
                  minLength={4}
                  maxLength={200}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Brief summary of the issue (e.g., Missing coffee bag in delivery)"
                  className="w-full px-4 py-2.5 rounded-xl border border-brand-border text-sm text-brand-charcoal"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-brand-charcoal mb-1.5">
                  Detailed Description * (10–5000 characters)
                </label>
                <textarea
                  rows={5}
                  required
                  minLength={10}
                  maxLength={5000}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Include dates, amounts, item names, and what outcome you are requesting..."
                  className="w-full px-4 py-3 rounded-xl border border-brand-border text-sm text-brand-charcoal"
                />
                <div className="text-[11px] text-brand-muted text-right mt-1 tabular-nums">
                  {description.length}/5000
                </div>
              </div>

              {/* Optional Evidence Upload */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-brand-charcoal">
                    Supporting Images (Optional, up to 5 photos)
                  </label>
                  <span className="text-[11px] text-brand-muted inline-flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" /> Stored privately for case staff only
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {queuedFiles.map((file, idx) => (
                    <div
                      key={`${file.name}-${idx}`}
                      className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-brand-border bg-brand-cream/40 text-xs text-brand-charcoal"
                    >
                      <span className="truncate max-w-[160px]">{file.name}</span>
                      <button
                        type="button"
                        onClick={() => setQueuedFiles((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-rose-600 hover:text-rose-800 cursor-pointer"
                        aria-label="Remove file"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}

                  {queuedFiles.length < 5 && (
                    <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-dashed border-brand-coffee/50 text-xs font-semibold text-brand-coffee hover:bg-brand-cream/40 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Choose Image(s)</span>
                      <input
                        type="file"
                        multiple
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleAddFiles}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>
              </div>

              <div className="pt-3 flex items-center justify-end gap-3 border-t border-brand-border">
                <Link
                  to="/dashboard/support"
                  className="px-4 py-2.5 rounded-xl border border-brand-border text-sm font-semibold text-brand-charcoal hover:bg-stone-50 transition"
                >
                  Cancel
                </Link>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-brand-coffee hover:bg-brand-coffee-dark text-white text-sm font-bold transition shadow-xs disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  <span>{submitting ? 'Submitting Case...' : 'Submit Support Case'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      </PageContainer>
    </MainLayout>
  );
}
