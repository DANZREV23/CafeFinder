import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, AlertCircle, Loader2, MailCheck } from 'lucide-react';
import { MainLayout } from '@/components/layout/MainLayout';
import { PageContainer } from '@/components/layout/PageContainer';
import { promotionMarketingService } from '@/services/promotionMarketingService';

export default function MarketingUnsubscribePage() {
  const { token } = useParams<{ token: string }>();
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!token) {
      setError('Missing unsubscribe token.');
      setLoading(false);
      return;
    }

    promotionMarketingService
      .unsubscribeByToken(token)
      .then((res) => {
        if (res.success && res.data) {
          setEmail(res.data.email);
          setMessage(res.data.message);
        } else {
          setError('Unable to process unsubscribe request.');
        }
      })
      .catch((err) => {
        setError(err?.message || 'This unsubscribe link is invalid or has already expired.');
      })
      .finally(() => setLoading(false));
  }, [token]);

  return (
    <MainLayout>
      <PageContainer className="py-16">
        <div className="max-w-lg mx-auto bg-white border border-brand-border rounded-3xl p-8 sm:p-10 text-center space-y-5">
          {loading ? (
            <>
              <Loader2 className="w-10 h-10 animate-spin text-brand-coffee mx-auto" />
              <h1 className="text-xl font-serif font-bold text-brand-charcoal">
                Updating Communication Preferences...
              </h1>
            </>
          ) : error ? (
            <>
              <AlertCircle className="w-10 h-10 text-rose-600 mx-auto" />
              <h1 className="text-2xl font-serif font-bold text-brand-charcoal">
                Unsubscribe Link Invalid
              </h1>
              <p className="text-sm text-brand-muted">{error}</p>
              <Link
                to="/profile"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-coffee text-white text-xs font-bold"
              >
                Manage Preferences in Profile
              </Link>
            </>
          ) : (
            <>
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto">
                <MailCheck className="w-6 h-6" />
              </div>
              <h1 className="text-2xl font-serif font-bold text-brand-charcoal">
                Promotional Emails Disabled
              </h1>
              {email && (
                <p className="text-xs font-mono text-brand-muted">{email}</p>
              )}
              <p className="text-sm text-brand-charcoal leading-relaxed">{message}</p>
              <div className="pt-2 flex flex-wrap justify-center gap-3">
                <Link
                  to="/profile"
                  className="px-4 py-2.5 rounded-xl border border-brand-border text-xs font-bold text-brand-charcoal hover:border-brand-coffee"
                >
                  Review Account Settings
                </Link>
                <Link
                  to="/"
                  className="px-5 py-2.5 rounded-xl bg-brand-coffee text-white text-xs font-bold"
                >
                  Return to CafeFinder
                </Link>
              </div>
              <div className="pt-2 flex items-center justify-center gap-1.5 text-xs text-emerald-700 font-medium">
                <CheckCircle2 className="w-4 h-4" />
                <span>Saved immediately</span>
              </div>
            </>
          )}
        </div>
      </PageContainer>
    </MainLayout>
  );
}
