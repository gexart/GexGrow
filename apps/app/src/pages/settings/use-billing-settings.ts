import * as React from 'react';
import { normalizeBillingSettings, type BillingSettings } from '@gexpro/shared';
import { api, ApiError } from '../../lib/api';

/** Load and save the business's billing settings (one record, saved section by section). */
export function useBillingSettings() {
  const [settings, setSettings] = React.useState<BillingSettings | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let alive = true;
    api<{ billing: unknown }>('/api/settings/billing')
      .then((r) => alive && setSettings(normalizeBillingSettings(r.billing)))
      .catch((e) => {
        if (!alive) return;
        setError(e instanceof ApiError ? e.message : 'Could not load settings.');
        setSettings(normalizeBillingSettings({}));
      });
    return () => {
      alive = false;
    };
  }, []);

  const save = React.useCallback(async <K extends keyof BillingSettings>(section: K, value: Partial<BillingSettings[K]>) => {
    const r = await api<{ billing: unknown }>('/api/settings/billing', { method: 'PUT', body: { [section]: value } });
    const next = normalizeBillingSettings(r.billing);
    setSettings(next);
    return next;
  }, []);

  return { settings, error, save };
}

/** Read an image file the user picked as a data URL, refusing anything over ~200 KB. */
export function readImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return reject(new Error('Use a PNG, JPG or WEBP image'));
    if (file.size > 200 * 1024) return reject(new Error('Image is too large — use one under 200 KB'));
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error('Could not read the image'));
    r.readAsDataURL(file);
  });
}
