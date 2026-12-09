import React, { useEffect, useState } from 'react';
import { ArrowLeft, KeyRound, Shield, UserCheck } from 'lucide-react';
import { Language } from '../core/types';
import { t } from '../core/i18n';
import { DemoAccountHint, ErpBootstrapPayload, storageService } from '../services/storageService';
import { BrandLogo } from './BrandLogo';

interface ErpLoginProps {
  language: Language;
  environment: string;
  onAuthenticated: (payload: ErpBootstrapPayload) => void;
  onBackToWebsite: () => void;
}

export const ErpLogin: React.FC<ErpLoginProps> = ({
  language,
  environment,
  onAuthenticated,
  onBackToWebsite,
}) => {
  const copy = t(language);
  const [email, setEmail] = useState('md@minmaxbd.net');
  const [password, setPassword] = useState('ApexDemo@2026');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [demoAccounts, setDemoAccounts] = useState<DemoAccountHint[]>([]);

  useEffect(() => {
    storageService
      .getDemoAccounts()
      .then((res) => setDemoAccounts(Array.isArray(res?.accounts) ? res.accounts : []))
      .catch(() => {
        setDemoAccounts([]);
      });
  }, []);

  const safeDemoAccounts = Array.isArray(demoAccounts) ? demoAccounts : [];

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const payload = await storageService.login(email, password);
      onAuthenticated(payload);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function handleQuickSwitch(empId: string) {
    setError(null);
    setLoading(true);
    try {
      const payload = await storageService.switchDemoRole(empId);
      onAuthenticated(payload);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[var(--surface-canvas)] text-[var(--text-primary)] flex flex-col">
      {environment === 'trial' && (
        <div
          className="text-white text-xs font-medium py-1.5 px-4 text-center"
          style={{ backgroundColor: 'var(--brand-secondary)' }}
        >
          {copy.trialBanner}
        </div>
      )}

      <div className="max-w-6xl w-full mx-auto px-4 py-8 flex-1 flex flex-col justify-center">
        <div className="mb-6">
          <button
            type="button"
            onClick={onBackToWebsite}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{language === 'en' ? 'Back to Public Website' : 'পাবলিক ওয়েবসাইটে ফিরুন'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Login Card: logo-matched surface so MinMax oval logo stands out cleanly */}
          <div className="lg:col-span-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 sm:p-8">
            <div className="flex flex-col items-start gap-3 mb-5">
              <div className="flex items-center justify-between w-full gap-2 py-1">
                <BrandLogo
                  variant="auto"
                  alt="MinMax Rack Industry Ltd."
                  imgClassName="h-12 w-auto"
                />
                <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[var(--brand-interactive)]">
                  <Shield className="w-3.5 h-3.5" aria-hidden="true" />
                  MINMAX ONE ERP
                </span>
              </div>
            </div>
            <h1 className="text-2xl font-display font-bold">
              {copy.common.signIn}
            </h1>
            <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
              {language === 'en'
                ? 'Authenticate to access your hierarchy-scoped workspace, approvals, and department tools.'
                : 'আপনার পদক্রম ভিত্তিক ওয়ার্কস্পেস ও অনুমোদন ব্যবস্থায় প্রবেশ করতে লগ ইন করুন।'}
            </p>

            {error && (
              <div role="alert" className="mt-4 p-3 rounded-md border border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-400 text-xs">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label htmlFor="erp-email" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                  {language === 'en' ? 'Corporate Email' : 'অফিশিয়াল ইমেইল'}
                </label>
                <input
                  id="erp-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[var(--text-primary)]"
                />
              </div>

              <div>
                <label htmlFor="erp-password" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                  {language === 'en' ? 'Password' : 'পাসওয়ার্ড'}
                </label>
                <input
                  id="erp-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[var(--text-primary)]"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-md disabled:opacity-60 text-white transition-colors hover:opacity-95"
                style={{ backgroundColor: 'var(--brand-primary)' }}
              >
                <KeyRound className="w-4 h-4" aria-hidden="true" />
                <span>{loading ? (language === 'en' ? 'Signing in...' : 'প্রবেশ হচ্ছে...') : copy.common.signIn}</span>
              </button>
            </form>

            {environment === 'trial' && (
              <div className="mt-5 pt-4 border-t border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
                Trial demo password: <span className="font-mono font-semibold text-[var(--text-primary)]">ApexDemo@2026</span>
              </div>
            )}
          </div>

          {/* 1-Click Trial Role Switcher */}
          <div className="lg:col-span-7 rounded-lg border border-[var(--border-subtle)] bg-white dark:bg-[#12151C] p-6 sm:p-8">
            <div className="flex items-center justify-between gap-4 mb-4">
              <div>
                <h2 className="text-lg font-display font-semibold">
                  {language === 'en' ? 'Trial Persona Quick Sign-In' : 'ট্রায়াল ভূমিকা দ্রুত লগইন'}
                </h2>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  {language === 'en'
                    ? 'Test Chain-of-Command RBAC, compensation masking, delegation, and Segregation of Duties across roles.'
                    : 'বিভিন্ন পদবীর অধীনে আরবিএসি, বেতন গোপনীয়তা এবং অনুমোদন পরীক্ষা করুন।'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {safeDemoAccounts.length > 0 ? (
                safeDemoAccounts.map((acc) => (
                  <button
                    key={acc.id}
                    type="button"
                    disabled={loading}
                    onClick={() => handleQuickSwitch(acc.id)}
                    className="text-left p-3.5 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)] hover:border-[var(--brand-primary)] transition-colors flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold truncate">
                        {language === 'bn' ? acc.nameBn : acc.nameEn}
                      </div>
                      <div className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
                        {acc.positionTitleEn}
                      </div>
                      <div className="text-xs font-mono text-[var(--brand-interactive)] truncate mt-1">
                        {copy.roles[acc.role] ?? acc.role}
                      </div>
                    </div>
                    <UserCheck className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" aria-hidden="true" />
                  </button>
                ))
              ) : (
                <div className="sm:col-span-2 p-4 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-xs text-[var(--text-secondary)]">
                  {language === 'en'
                    ? 'Quick persona sign-in list is currently unavailable. Please sign in using Corporate Email and Password on the left.'
                    : 'দ্রুত লগইন তালিকা এই মুহূর্তে পাওয়া যাচ্ছে না। অনুগ্রহ করে বাম পাশের ইমেইল ও পাসওয়ার্ড দিয়ে লগ ইন করুন।'}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
