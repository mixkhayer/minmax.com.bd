import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  KeyRound,
  ShieldCheck,
  UserPlus,
  UserX,
  UserCheck,
  Building2,
  Factory,
  Globe,
  X,
} from 'lucide-react';
import { ErpAccessRole, Language, OrgUnit } from '../core/types';
import {
  ACCESS_ROLE_META,
  ERP_ACCESS_ROLES,
  ORG_UNITS,
} from '../core/zeroTrustAuth';
import { ErpBootstrapPayload, storageService } from '../services/storageService';

interface UsersRbacViewProps {
  data: ErpBootstrapPayload;
  language?: Language;
}

interface AdminUserRow {
  id: string;
  employeeCode: string;
  nameEn: string;
  nameBn: string;
  email: string;
  accessRole: ErpAccessRole;
  unit: OrgUnit;
  status: 'active' | 'on_leave' | 'suspended' | 'exited';
  mustChangePassword: boolean;
  mfaEnabled: boolean;
  mfaMethod: 'PASSKEY' | 'TOTP' | null;
  lastLoginAt?: string | null;
}

export const UsersRbacView: React.FC<UsersRbacViewProps> = ({ data, language = 'en' }) => {
  const isBn = language === 'bn';
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [unitFilter, setUnitFilter] = useState<'ALL' | OrgUnit>('ALL');
  const [visibleCount, setVisibleCount] = useState(12);

  // Invite modal state
  const [showInvite, setShowInvite] = useState(false);
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<ErpAccessRole>('MARKETING');
  const [inviteUnit, setInviteUnit] = useState<OrgUnit>('HQ');
  const [inviting, setInviting] = useState(false);
  const [createdCreds, setCreatedCreds] = useState<{
    email: string;
    tempPassword: string;
    role: ErpAccessRole;
    unit: OrgUnit;
  } | null>(null);
  const [copiedPwd, setCopiedPwd] = useState(false);

  const loadUsers = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await storageService.fetchAdminUsers();
      setUsers(Array.isArray(res.users) ? res.users : []);
    } catch (err: any) {
      setError(err?.message || 'Unable to load users.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadUsers();
  }, []);

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviting(true);
    setError(null);
    try {
      const res = await storageService.inviteAdminUser({
        nameEn: inviteName.trim(),
        email: inviteEmail.trim(),
        accessRole: inviteRole,
        unit: inviteUnit,
      });
      setUsers((prev) => [...prev, res.user]);
      setCreatedCreds({
        email: res.user.email,
        tempPassword: res.temporaryPassword,
        role: res.user.accessRole,
        unit: res.user.unit,
      });
      setInviteName('');
      setInviteEmail('');
      setShowInvite(false);
    } catch (err: any) {
      setError(err?.message || 'Failed to invite user.');
    } finally {
      setInviting(false);
    }
  };

  const handleUpdateUser = async (
    userId: string,
    patch: { accessRole?: ErpAccessRole; unit?: OrgUnit; status?: 'active' | 'suspended' }
  ) => {
    setError(null);
    try {
      const res = await storageService.updateAdminUser(userId, patch);
      setUsers((prev) => prev.map((u) => (u.id === userId ? res.user : u)));
    } catch (err: any) {
      setError(err?.message || 'Update failed.');
    }
  };

  const filtered = users.filter((u) => (unitFilter === 'ALL' ? true : u.unit === unitFilter));
  const displayed = filtered.slice(0, visibleCount);
  const hqCount = users.filter((u) => u.unit === 'HQ' && u.status === 'active').length;
  const factoryCount = users.filter((u) => u.unit === 'FACTORY' && u.status === 'active').length;
  const externalCount = users.filter((u) => u.unit === 'EXTERNAL' && u.status === 'active').length;

  return (
    <div className="space-y-8 mm-view-enter">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-[var(--brand-bright)]">
            Zero Trust Identity · {isBn ? 'আমন্ত্রণভিত্তিক প্রবেশাধিকার' : 'Invite-Only Provisioning'}
          </p>
          <h1 className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-[var(--text-primary)]">
            {isBn ? 'ব্যবহারকারী ও আরবিএসি নিয়ন্ত্রণ' : 'Users & RBAC Control'}
          </h1>
          <p className="text-sm text-[var(--text-secondary)] max-w-2xl">
            {isBn
              ? 'MD, Accounts, Marketing, Design, Factory, QC ও Client ভূমিকা অনুযায়ী নিরাপদ অ্যাক্সেস এবং HQ বনাম Factory ইউনিট পরিচালনা করুন।'
              : 'Provision verified accounts across MD, Accounts, Marketing, Design, Factory, QC, and Client roles with enforced first-login password rotation.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowInvite(true)}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white transition hover:opacity-95 shrink-0 self-start sm:self-auto"
          style={{ backgroundColor: 'var(--brand-primary)' }}
        >
          <UserPlus className="w-4 h-4" />
          <span>{isBn ? 'নতুন সদস্য আমন্ত্রণ' : 'Invite User'}</span>
        </button>
      </div>

      {/* Bento Summary Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 space-y-2 transition-transform hover:-translate-y-0.5">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Dhaka HQ Team</span>
            <Building2 className="w-4 h-4 text-[var(--brand-bright)]" />
          </div>
          <div className="text-3xl font-display font-bold tabular-nums text-[var(--text-primary)]">
            {hqCount}
          </div>
          <div className="text-xs text-[var(--text-secondary)]">MD · Accounts · Marketing · Design</div>
        </div>
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 space-y-2 transition-transform hover:-translate-y-0.5">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Gazipur Factory</span>
            <Factory className="w-4 h-4 text-[var(--brand-bright)]" />
          </div>
          <div className="text-3xl font-display font-bold tabular-nums text-[var(--text-primary)]">
            {factoryCount}
          </div>
          <div className="text-xs text-[var(--text-secondary)]">Production Floor · Quality Control</div>
        </div>
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 space-y-2 transition-transform hover:-translate-y-0.5">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>External Clients</span>
            <Globe className="w-4 h-4 text-[var(--brand-bright)]" />
          </div>
          <div className="text-3xl font-display font-bold tabular-nums text-[var(--text-primary)]">
            {externalCount}
          </div>
          <div className="text-xs text-[var(--text-secondary)]">Redacted client-safe review portal</div>
        </div>
      </div>

      {/* One-time Invite Password Banner */}
      {createdCreds && (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-6 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-semibold text-sm">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>User Invited — Copy One-Time Temporary Password</span>
            </div>
            <button
              type="button"
              onClick={() => setCreatedCreds(null)}
              aria-label="Dismiss credentials banner"
              className="text-emerald-700 dark:text-emerald-300"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            Share this temporary password privately with <strong>{createdCreds.email}</strong> ({createdCreds.role} · {createdCreds.unit}). They will be forced to set a new password immediately on first login. It will not be shown again.
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <code className="px-4 py-2 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] font-mono text-sm font-bold text-[var(--text-primary)]">
              {createdCreds.tempPassword}
            </code>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(createdCreds.tempPassword).then(() => {
                  setCopiedPwd(true);
                  setTimeout(() => setCopiedPwd(false), 1800);
                });
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] text-xs font-semibold text-[var(--text-primary)]"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>{copiedPwd ? 'Copied' : 'Copy Password'}</span>
            </button>
          </div>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-700 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {/* Filter Segmented Control + User List (ZERO Nested Scrollbars — fluid document scroll) */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--surface-elevated)]">
            {(['ALL', 'HQ', 'FACTORY', 'EXTERNAL'] as const).map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => setUnitFilter(u)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  unitFilter === u
                    ? 'bg-[var(--surface-card)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {u === 'ALL' ? 'All Units' : u}
              </button>
            ))}
          </div>
          <span className="text-xs text-[var(--text-secondary)] tabular-nums">
            {filtered.length} member{filtered.length === 1 ? '' : 's'}
          </span>
        </div>

        {loading ? (
          <div className="py-12 text-center text-sm text-[var(--text-secondary)]">
            Loading provisioned accounts...
          </div>
        ) : displayed.length === 0 ? (
          <div className="py-14 text-center space-y-3">
            <ShieldCheck className="w-8 h-8 mx-auto text-[var(--brand-bright)] opacity-80" />
            <h3 className="text-base font-display font-semibold text-[var(--text-primary)]">
              Ready to grow your MinMax Family team
            </h3>
            <p className="text-sm text-[var(--text-secondary)] max-w-md mx-auto">
              No users match this unit filter yet. Invite real team members across HQ, Gazipur Factory, or external clients to begin collaborating securely.
            </p>
            <button
              type="button"
              onClick={() => setShowInvite(true)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold text-white mt-2"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              <UserPlus className="w-4 h-4" />
              <span>Invite First Team Member</span>
            </button>
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {displayed.map((u) => {
              const isSelf = u.id === data.viewer.id;
              return (
                <div
                  key={u.id}
                  className="py-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[var(--text-primary)]">
                        {u.nameEn}
                      </span>
                      <span className="text-xs font-mono text-[var(--text-secondary)]">
                        · {u.employeeCode}
                      </span>
                      {u.mfaEnabled && (
                        <span className="text-xs text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1">
                          · <KeyRound className="w-3 h-3" /> {u.mfaMethod || 'MFA'}
                        </span>
                      )}
                      {u.mustChangePassword && (
                        <span className="text-xs text-amber-600 dark:text-amber-400">
                          · Password reset pending
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-[var(--text-secondary)]">
                      {u.email} · {u.status === 'active' ? 'Active' : 'Deactivated'}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <select
                      aria-label={`Role for ${u.email}`}
                      value={u.accessRole}
                      onChange={(e) =>
                        handleUpdateUser(u.id, {
                          accessRole: e.target.value as ErpAccessRole,
                          unit: ACCESS_ROLE_META[e.target.value as ErpAccessRole].defaultUnit,
                        })
                      }
                      className="px-3 py-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-xs font-medium text-[var(--text-primary)]"
                    >
                      {ERP_ACCESS_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label={`Unit for ${u.email}`}
                      value={u.unit}
                      onChange={(e) => handleUpdateUser(u.id, { unit: e.target.value as OrgUnit })}
                      className="px-3 py-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-xs font-medium text-[var(--text-primary)]"
                    >
                      {ORG_UNITS.map((unitOpt) => (
                        <option key={unitOpt} value={unitOpt}>
                          {unitOpt}
                        </option>
                      ))}
                    </select>

                    {!isSelf && (
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateUser(u.id, {
                            status: u.status === 'active' ? 'suspended' : 'active',
                          })
                        }
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition ${
                          u.status === 'active'
                            ? 'border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-500/10'
                            : 'border-emerald-500/30 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10'
                        }`}
                      >
                        {u.status === 'active' ? (
                          <>
                            <UserX className="w-3.5 h-3.5" />
                            <span>Deactivate</span>
                          </>
                        ) : (
                          <>
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>Reactivate</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {filtered.length > visibleCount && (
          <div className="pt-4 text-center">
            <button
              type="button"
              onClick={() => setVisibleCount((n) => n + 12)}
              className="px-5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-canvas)]"
            >
              Show More ({filtered.length - visibleCount} remaining)
            </button>
          </div>
        )}
      </div>

      {/* Invite Modal */}
      {showInvite && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleInviteSubmit}
            className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-7 shadow-2xl space-y-5"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-display font-bold text-[var(--text-primary)]">
                  Invite Team Member
                </h2>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Generates a one-time temporary password with forced rotation on first login.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close invite modal"
                onClick={() => setShowInvite(false)}
                className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3.5 text-xs">
              <label className="block space-y-1.5">
                <span className="font-medium text-[var(--text-secondary)]">Full Name</span>
                <input
                  type="text"
                  required
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[var(--text-primary)]"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="font-medium text-[var(--text-secondary)]">Email Address</span>
                <input
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="member@minmaxrack.com"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[var(--text-primary)]"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1.5">
                  <span className="font-medium text-[var(--text-secondary)]">Role</span>
                  <select
                    value={inviteRole}
                    onChange={(e) => {
                      const next = e.target.value as ErpAccessRole;
                      setInviteRole(next);
                      setInviteUnit(ACCESS_ROLE_META[next].defaultUnit);
                    }}
                    className="w-full px-3 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[var(--text-primary)]"
                  >
                    {ERP_ACCESS_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="font-medium text-[var(--text-secondary)]">Unit</span>
                  <select
                    value={inviteUnit}
                    onChange={(e) => setInviteUnit(e.target.value as OrgUnit)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[var(--text-primary)]"
                  >
                    {ORG_UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                {ACCESS_ROLE_META[inviteRole].descriptionEn}
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={() => setShowInvite(false)}
                className="px-4 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-xs font-semibold text-[var(--text-primary)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={inviting}
                className="px-5 py-2 rounded-xl text-xs font-semibold text-white disabled:opacity-50"
                style={{ backgroundColor: 'var(--brand-primary)' }}
              >
                {inviting ? 'Inviting...' : 'Send Invite & Generate Password'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
