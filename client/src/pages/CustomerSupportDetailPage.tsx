import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Send,
  RotateCcw,
  XCircle,
  Loader2,
  AlertCircle,
  Package,
  Store,
  ShieldCheck,
  FileText,
} from 'lucide-react';
import { MainLayout } from '@/components/layout/MainLayout';
import { PageContainer } from '@/components/layout/PageContainer';
import { supportService } from '@/services/supportService';
import { SupportCase, SUPPORT_CATEGORY_OPTIONS } from '@/types/support';
import { SupportAttachmentGallery } from '@/components/support/SupportAttachmentGallery';
import { useAuth } from '@/contexts/AuthContext';
import toast from 'react-hot-toast';

export default function CustomerSupportDetailPage() {
  const { caseId } = useParams<{ caseId: string }>();
  const { user } = useAuth();

  const [supportCase, setSupportCase] = useState<SupportCase | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [replyBody, setReplyBody] = useState('');
  const [sendingReply, setSendingReply] = useState(false);

  const [transitionMode, setTransitionMode] = useState<'REOPEN' | 'CLOSE' | 'CANCEL' | null>(null);
  const [transitionReason, setTransitionReason] = useState('');
  const [submittingTransition, setSubmittingTransition] = useState(false);

  const loadCase = async () => {
    if (!caseId) return;
    setLoading(true);
    setError('');
    try {
      const res = await supportService.getMyCaseById(caseId);
      if (res.success && res.data) {
        setSupportCase(res.data);
      } else {
        setError('Support case not found');
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load support case');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCase();
  }, [caseId]);

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!caseId || replyBody.trim().length < 2) return;
    setSendingReply(true);
    try {
      await supportService.addCustomerMessage(caseId, replyBody.trim());
      toast.success('Reply added to your case');
      setReplyBody('');
      await loadCase();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to send reply');
    } finally {
      setSendingReply(false);
    }
  };

  const handleTransition = async () => {
    if (!caseId || !transitionMode) return;
    setSubmittingTransition(true);
    try {
      await supportService.transitionMyCase(
        caseId,
        transitionMode,
        transitionReason.trim() || undefined
      );
      toast.success(`Case ${transitionMode.toLowerCase()}ed`);
      setTransitionMode(null);
      setTransitionReason('');
      await loadCase();
    } catch (err: any) {
      toast.error(err?.message || 'Unable to update case status');
    } finally {
      setSubmittingTransition(false);
    }
  };

  if (loading) {
    return (
      <MainLayout>
        <PageContainer className="py-20 flex flex-col items-center justify-center gap-3">
          <Loader2 className="w-8 h-8 animate-spin text-brand-coffee" />
          <p className="text-sm text-brand-muted">Loading support case...</p>
        </PageContainer>
      </MainLayout>
    );
  }

  if (error || !supportCase) {
    return (
      <MainLayout>
        <PageContainer className="py-16">
          <div className="max-w-lg mx-auto bg-white border border-brand-border rounded-3xl p-10 text-center space-y-4">
            <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
            <h1 className="text-2xl font-serif font-bold text-brand-charcoal">
              Support Case Unavailable
            </h1>
            <p className="text-sm text-brand-muted">{error || 'Unable to retrieve this case.'}</p>
            <Link
              to="/dashboard/support"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-coffee text-white text-sm font-bold"
            >
              <ArrowLeft className="w-4 h-4" /> Back to My Support Cases
            </Link>
          </div>
        </PageContainer>
      </MainLayout>
    );
  }

  const categoryLabel =
    SUPPORT_CATEGORY_OPTIONS.find((c) => c.value === supportCase.category)?.label ||
    supportCase.category.replace(/_/g, ' ');
  const isFinalClosed = supportCase.status === 'CLOSED' || supportCase.status === 'CANCELLED';

  return (
    <MainLayout>
      <PageContainer className="py-8 sm:py-12">
        <div className="space-y-6">
          {/* Header */}
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1.5">
              <Link
                to="/dashboard/support"
                className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-brand-coffee hover:underline"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back to My Support Cases
              </Link>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl sm:text-3xl font-serif font-bold text-brand-charcoal">
                  <span className="font-mono">{supportCase.caseNumber}</span>
                </h1>
                <span className="px-3 py-1 rounded-lg bg-brand-cream border border-brand-border text-xs font-bold text-brand-charcoal">
                  {supportCase.status.replace(/_/g, ' ')}
                </span>
                <span className="px-3 py-1 rounded-lg bg-white border border-brand-border text-xs font-semibold text-brand-muted">
                  {supportCase.priority} Priority
                </span>
              </div>
              <h2 className="text-lg font-bold text-brand-charcoal">{supportCase.subject}</h2>
              <p className="text-xs text-brand-muted tabular-nums">
                Category: <strong className="text-brand-charcoal">{categoryLabel}</strong> • Opened{' '}
                {new Date(supportCase.createdAt).toLocaleString('en-PH', {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
                {supportCase.assignedSupportLabel && (
                  <> • {supportCase.assignedSupportLabel}</>
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {supportCase.canCustomerClose && (
                <button
                  type="button"
                  onClick={() => setTransitionMode('CLOSE')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  <CheckCircle2 className="w-4 h-4" /> Mark Closed
                </button>
              )}
              {supportCase.canCustomerReopen && (
                <button
                  type="button"
                  onClick={() => setTransitionMode('REOPEN')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-brand-coffee bg-white hover:bg-brand-cream text-brand-coffee text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-4 h-4" /> Reopen Case
                </button>
              )}
              {supportCase.canCustomerCancel && (
                <button
                  type="button"
                  onClick={() => setTransitionMode('CANCEL')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  <XCircle className="w-4 h-4" /> Cancel Case
                </button>
              )}
            </div>
          </div>

          {/* Inline Transition Confirmation */}
          {transitionMode && (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 space-y-3">
              <div className="text-sm font-bold text-amber-950">
                Confirm:{' '}
                {transitionMode === 'REOPEN'
                  ? 'Reopen this support case?'
                  : transitionMode === 'CLOSE'
                  ? 'Close this resolved case?'
                  : 'Cancel this support case?'}
              </div>
              <input
                type="text"
                value={transitionReason}
                onChange={(e) => setTransitionReason(e.target.value)}
                placeholder="Optional note or reason..."
                className="w-full px-3.5 py-2 rounded-xl border border-amber-200 bg-white text-sm text-brand-charcoal"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={submittingTransition}
                  onClick={handleTransition}
                  className="px-4 py-2 rounded-xl bg-brand-coffee text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  {submittingTransition && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTransitionMode(null);
                    setTransitionReason('');
                  }}
                  className="px-4 py-2 rounded-xl bg-white border border-amber-200 text-xs font-semibold text-brand-charcoal cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Main Thread & Resolution */}
            <div className="lg:col-span-8 space-y-6">
              {/* Resolution Banner when resolved */}
              {supportCase.resolution && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-3xl p-6 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-2 text-emerald-900 font-bold text-sm">
                      <ShieldCheck className="w-5 h-5" />
                      Official Resolution:{' '}
                      {supportCase.resolution.outcome.replace(/_/g, ' ')}
                    </div>
                    <span className="text-xs text-emerald-800 tabular-nums">
                      {new Date(supportCase.resolution.resolvedAt).toLocaleString('en-PH')}
                    </span>
                  </div>
                  <p className="text-sm text-emerald-950 leading-relaxed">
                    {supportCase.resolution.summary}
                  </p>
                  {supportCase.resolution.customerVisibleNotes && (
                    <div className="p-3 rounded-xl bg-white/80 border border-emerald-200 text-xs text-emerald-950">
                      <strong className="block mb-0.5">Additional Resolution Notes</strong>
                      {supportCase.resolution.customerVisibleNotes}
                    </div>
                  )}
                  {(supportCase.resolution.approvedRefundAmount ?? 0) > 0 && (
                    <div className="text-xs font-bold text-emerald-900 tabular-nums">
                      Approved Refund Reference: ₱
                      {Number(supportCase.resolution.approvedRefundAmount).toLocaleString('en-PH', {
                        minimumFractionDigits: 2,
                      })}{' '}
                      (Processed separately through order refunds ledger)
                    </div>
                  )}
                </div>
              )}

              {/* Evidence Attachments */}
              <div className="bg-white border border-brand-border rounded-3xl p-6">
                <SupportAttachmentGallery
                  caseId={supportCase.id}
                  attachments={supportCase.attachments || []}
                  canUpload={!isFinalClosed}
                  currentUserId={user?.id}
                  onChanged={loadCase}
                />
              </div>

              {/* Conversation Thread */}
              <div className="bg-white border border-brand-border rounded-3xl p-6 space-y-4">
                <h3 className="font-serif font-bold text-lg text-brand-charcoal">
                  Conversation History
                </h3>

                <div className="space-y-3">
                  {supportCase.messages.map((msg) => {
                    if (msg.messageType === 'SYSTEM_EVENT') {
                      return (
                        <div
                          key={msg.id}
                          className="p-3 rounded-xl bg-stone-50 border border-brand-border text-xs text-brand-muted flex flex-wrap items-center justify-between gap-2"
                        >
                          <span>{msg.body}</span>
                          <span className="tabular-nums text-[11px]">
                            {new Date(msg.createdAt).toLocaleString('en-PH')}
                          </span>
                        </div>
                      );
                    }

                    const isCustomer = msg.messageType === 'CUSTOMER_MESSAGE';
                    return (
                      <div
                        key={msg.id}
                        className={`p-4 rounded-2xl border ${
                          isCustomer
                            ? 'bg-white border-brand-border ml-0 sm:ml-8'
                            : 'bg-brand-cream/40 border-brand-coffee/25 mr-0 sm:mr-8'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                          <span className="text-xs font-bold text-brand-charcoal">
                            {msg.authorName}{' '}
                            <span className="text-brand-muted font-medium">
                              ({msg.authorRole.replace(/_/g, ' ')})
                            </span>
                          </span>
                          <span className="text-[11px] text-brand-muted tabular-nums">
                            {new Date(msg.createdAt).toLocaleString('en-PH')}
                          </span>
                        </div>
                        <p className="text-sm text-brand-charcoal whitespace-pre-wrap leading-relaxed">
                          {msg.body}
                        </p>
                      </div>
                    );
                  })}
                </div>

                {!isFinalClosed ? (
                  <form onSubmit={handleSendReply} className="pt-4 border-t border-brand-border space-y-3">
                    <label
                      htmlFor="support-customer-reply"
                      className="block text-xs font-bold uppercase tracking-wider text-brand-charcoal"
                    >
                      Add Information or Reply
                    </label>
                    <textarea
                      id="support-customer-reply"
                      rows={3}
                      maxLength={5000}
                      required
                      value={replyBody}
                      onChange={(e) => setReplyBody(e.target.value)}
                      placeholder="Write a message to support or the cafe team..."
                      className="w-full px-4 py-3 rounded-xl border border-brand-border text-sm text-brand-charcoal"
                    />
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={sendingReply || replyBody.trim().length < 2}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-coffee hover:bg-brand-coffee-dark text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                      >
                        {sendingReply ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Send className="w-3.5 h-3.5" />
                        )}
                        <span>{sendingReply ? 'Sending...' : 'Send Message'}</span>
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="pt-3 border-t border-brand-border text-xs text-brand-muted">
                    This support case is {supportCase.status.toLowerCase()}. Open a new case if you need additional assistance.
                  </div>
                )}
              </div>
            </div>

            {/* Right Sidebar: Linked Records & SLA */}
            <div className="lg:col-span-4 space-y-6">
              <div className="bg-white border border-brand-border rounded-3xl p-6 space-y-4">
                <h3 className="font-serif font-bold text-lg text-brand-charcoal">Case Details</h3>
                <div className="space-y-3 text-xs">
                  {supportCase.cafe && (
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-brand-muted flex items-center gap-1">
                        <Store className="w-3.5 h-3.5 text-brand-coffee" /> Cafe
                      </span>
                      <Link
                        to={`/cafes/${supportCase.cafe.slug}`}
                        className="font-bold text-brand-coffee hover:underline text-right"
                      >
                        {supportCase.cafe.name}
                      </Link>
                    </div>
                  )}

                  {supportCase.order && (
                    <div className="p-3 rounded-xl bg-brand-cream/40 border border-brand-border space-y-1">
                      <div className="flex items-center justify-between font-bold text-brand-charcoal">
                        <span className="flex items-center gap-1">
                          <Package className="w-3.5 h-3.5 text-brand-coffee" /> Order
                        </span>
                        <Link
                          to={`/dashboard/orders/${supportCase.order.id}`}
                          className="font-mono text-brand-coffee hover:underline"
                        >
                          {supportCase.order.orderNumber}
                        </Link>
                      </div>
                      <div className="text-brand-muted tabular-nums">
                        ₱{supportCase.order.totalAmount.toFixed(2)} •{' '}
                        {supportCase.order.status.replace(/_/g, ' ')}
                      </div>
                    </div>
                  )}

                  {supportCase.returnRequest && (
                    <div className="p-3 rounded-xl bg-brand-cream/40 border border-brand-border space-y-1">
                      <div className="font-bold text-brand-charcoal font-mono">
                        Return {supportCase.returnRequest.returnNumber}
                      </div>
                      <div className="text-brand-muted">
                        Status: {supportCase.returnRequest.status.replace(/_/g, ' ')}
                      </div>
                    </div>
                  )}

                  {supportCase.refund && (
                    <div className="p-3 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-1">
                      <div className="font-bold text-emerald-900 font-mono">
                        Refund {supportCase.refund.refundNumber}
                      </div>
                      <div className="text-emerald-800 tabular-nums">
                        ₱{supportCase.refund.amount.toFixed(2)} •{' '}
                        {supportCase.refund.status.replace(/_/g, ' ')}
                      </div>
                    </div>
                  )}

                  {supportCase.inquiry && (
                    <div className="p-3 rounded-xl bg-brand-cream/40 border border-brand-border space-y-1">
                      <div className="font-bold text-brand-charcoal flex items-center gap-1">
                        <FileText className="w-3.5 h-3.5 text-brand-coffee" /> Linked Inquiry
                      </div>
                      <Link
                        to={`/dashboard/inquiries/${supportCase.inquiry.id}`}
                        className="text-brand-coffee hover:underline block truncate"
                      >
                        {supportCase.inquiry.subject}
                      </Link>
                    </div>
                  )}

                  {supportCase.referenceType && supportCase.referenceId && (
                    <div className="text-brand-muted">
                      Reference:{' '}
                      <span className="font-mono text-brand-charcoal">
                        {supportCase.referenceType} / {supportCase.referenceId}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div className="bg-white border border-brand-border rounded-3xl p-6 space-y-3">
                <h3 className="font-serif font-bold text-lg text-brand-charcoal flex items-center gap-2">
                  <Clock className="w-4 h-4 text-brand-coffee" /> Response &amp; Resolution Targets
                </h3>
                <div className="space-y-2 text-xs text-brand-muted tabular-nums">
                  {supportCase.firstResponseAt ? (
                    <div className="text-emerald-700 font-semibold">
                      First response received{' '}
                      {new Date(supportCase.firstResponseAt).toLocaleString('en-PH')}
                    </div>
                  ) : supportCase.firstResponseDueAt ? (
                    <div>
                      Target first response:{' '}
                      <strong className="text-brand-charcoal">
                        {new Date(supportCase.firstResponseDueAt).toLocaleString('en-PH')}
                      </strong>
                    </div>
                  ) : null}

                  {supportCase.resolvedAt ? (
                    <div className="text-emerald-700 font-semibold">
                      Resolved {new Date(supportCase.resolvedAt).toLocaleString('en-PH')}
                    </div>
                  ) : supportCase.resolutionDueAt ? (
                    <div>
                      Target resolution:{' '}
                      <strong className="text-brand-charcoal">
                        {new Date(supportCase.resolutionDueAt).toLocaleString('en-PH')}
                      </strong>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          </div>
        </div>
      </PageContainer>
    </MainLayout>
  );
}
