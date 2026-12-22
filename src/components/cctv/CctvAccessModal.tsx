import React, { useEffect, useState } from 'react';
import { Shield, X } from 'lucide-react';
import { CctvCamera, Department, Language, RoleLevel } from '../../core/types';
import { ErpBootstrapPayload, storageService } from '../../services/storageService';

interface CctvAccessModalProps {
  open: boolean;
  camera: CctvCamera | null;
  departments: Department[];
  language: Language;
  onClose: () => void;
  onSaved: (camera: CctvCamera, bootstrap?: ErpBootstrapPayload) => void;
}

const ROLE_OPTIONS: Array<{ role: RoleLevel; label: string; locked?: boolean }> = [
  { role: 'MD', label: 'Managing Director (Always Allowed)', locked: true },
  { role: 'IT_ADMIN', label: 'IT Admin (Always Allowed)', locked: true },
  { role: 'DIRECTOR', label: 'Director / GM' },
  { role: 'INTERNAL_AUDIT', label: 'Internal Audit' },
  { role: 'DEPT_HEAD', label: 'Authorized Dept Heads (HR/Admin/Prod/QC)' },
];

export const CctvAccessModal: React.FC<CctvAccessModalProps> = ({
  open,
  camera,
  departments,
  language,
  onClose,
  onSaved,
}) => {
  const isBn = language === 'bn';
  const [roles, setRoles] = useState<RoleLevel[]>([]);
  const [deptIds, setDeptIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !camera) return;
    setRoles(Array.from(new Set<RoleLevel>(['MD', 'IT_ADMIN', ...(camera.allowedRoles || [])])));
    setDeptIds([...(camera.allowedDepartmentIds || [])]);
    setErrorMsg(null);
  }, [open, camera]);

  if (!open || !camera) return null;

  const toggleRole = (role: RoleLevel, locked?: boolean) => {
    if (locked) return;
    setRoles((prev) => (prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role]));
  };

  const toggleDept = (id: string) => {
    setDeptIds((prev) => (prev.includes(id) ? prev.filter((d) => d !== id) : [...prev, id]));
  };

  const handleSave = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await storageService.updateCctvCameraAccess(camera.id, {
        allowedRoles: roles,
        allowedDepartmentIds: deptIds,
      });
      onSaved(res.camera, res.bootstrap);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update camera permissions.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Camera Authorization Settings"
    >
      <div className="w-full max-w-lg rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                {isBn ? 'ক্যামেরা অ্যাক্সেস অনুমতি' : 'Camera Access Permissions'}
              </h2>
              <p className="text-[11px] text-[var(--text-secondary)]">
                {camera.code} · {camera.name}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg hover:bg-[var(--surface-elevated)] text-[var(--text-secondary)]"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs max-h-[70vh] overflow-y-auto">
          {errorMsg && (
            <div className="p-2.5 rounded-lg border border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300">
              {errorMsg}
            </div>
          )}

          <div>
            <div className="font-semibold text-[var(--text-primary)] mb-2">
              {isBn ? 'অনুমোদিত রোলসমূহ' : 'Authorized Roles'}
            </div>
            <div className="space-y-2">
              {ROLE_OPTIONS.map((opt) => (
                <label
                  key={opt.role}
                  className={`flex items-center justify-between gap-2 p-2.5 rounded-lg border border-[var(--border-subtle)] ${
                    opt.locked ? 'opacity-75 bg-[var(--surface-canvas)]' : 'cursor-pointer hover:bg-[var(--surface-elevated)]'
                  }`}
                >
                  <span className="font-medium text-[var(--text-primary)]">{opt.label}</span>
                  <input
                    type="checkbox"
                    checked={roles.includes(opt.role)}
                    disabled={opt.locked}
                    onChange={() => toggleRole(opt.role, opt.locked)}
                  />
                </label>
              ))}
            </div>
          </div>

          <div>
            <div className="font-semibold text-[var(--text-primary)] mb-2">
              {isBn ? 'নির্দিষ্ট বিভাগ (Department Head-দের জন্য)' : 'Authorized Departments (for Dept Heads)'}
            </div>
            <div className="grid sm:grid-cols-2 gap-2">
              {departments.map((dept) => (
                <label
                  key={dept.id}
                  className="flex items-center justify-between gap-2 p-2 rounded-lg border border-[var(--border-subtle)] cursor-pointer hover:bg-[var(--surface-elevated)]"
                >
                  <span className="truncate text-[var(--text-primary)]">{dept.nameEn}</span>
                  <input
                    type="checkbox"
                    checked={deptIds.includes(dept.id)}
                    onChange={() => toggleDept(dept.id)}
                  />
                </label>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-[var(--border-subtle)] bg-[var(--surface-canvas)]">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--surface-elevated)] text-xs font-medium"
          >
            {isBn ? 'বাতিল' : 'Cancel'}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleSave}
            className="px-4 py-1.5 rounded-lg text-white text-xs font-semibold disabled:opacity-50"
            style={{ backgroundColor: 'var(--brand-primary)' }}
          >
            {busy ? 'Saving...' : isBn ? 'অনুমতি সংরক্ষণ করুন' : 'Save Permissions'}
          </button>
        </div>
      </div>
    </div>
  );
};
