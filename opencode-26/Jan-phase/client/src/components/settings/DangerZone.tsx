'use client';

import { useState } from 'react';
import { toApiError } from '../../lib/api';

type Props = {
  apiBase: string;
  getToken: () => Promise<string | null>;
  onDeleted: () => void;
};

export default function DangerZone({ apiBase, getToken, onDeleted }: Props) {
  const [open, setOpen] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const close = () => {
    setOpen(false);
    setConfirmText('');
  };

  const deleteData = async () => {
    setDeleting(true);
    setMessage(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Sign in to delete your data.');

      const res = await fetch(`${apiBase}/api/account/data`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm: confirmText }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw toApiError(res, data, 'Failed to delete your data.');

      close();
      setMessage({ ok: true, text: 'All your SubSentry data has been deleted.' });
      onDeleted();
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : 'Failed to delete your data.' });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="rounded-2xl border border-red-500/30 bg-red-500/5 p-5">
      <h2 className="text-lg font-semibold text-red-200">Danger Zone</h2>
      <p className="text-sm text-gray-400 mt-1">
        Permanently delete your subscriptions, Gmail connection, scan results, alert rules and
        notifications. This cannot be undone.
      </p>

      {!open ? (
        <button
          type="button"
          onClick={() => {
            setOpen(true);
            setMessage(null);
          }}
          className="mt-4 px-4 py-2 rounded-lg border border-red-500/40 text-red-200 text-sm font-semibold"
        >
          Delete all my data
        </button>
      ) : (
        <div className="mt-4 space-y-3">
          <label htmlFor="confirm-delete" className="block text-sm text-gray-300">
            Type DELETE to confirm
          </label>
          <input
            id="confirm-delete"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            disabled={deleting}
            autoComplete="off"
            className="px-3 py-2 rounded-lg border border-white/15 bg-[#0f1319] text-sm text-white"
          />
          <div className="flex gap-3">
            <button
              type="button"
              onClick={deleteData}
              disabled={deleting || confirmText !== 'DELETE'}
              className="px-4 py-2 rounded-lg bg-red-500 text-white text-sm font-semibold disabled:opacity-50"
            >
              {deleting ? 'Deleting...' : 'Permanently delete'}
            </button>
            <button
              type="button"
              onClick={close}
              disabled={deleting}
              className="px-4 py-2 rounded-lg border border-white/20 text-white text-sm disabled:opacity-50"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {message && (
        <p role="status" className={`mt-3 text-sm ${message.ok ? 'text-emerald-300' : 'text-red-300'}`}>
          {message.text}
        </p>
      )}
    </div>
  );
}
