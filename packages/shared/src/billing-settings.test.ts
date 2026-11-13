import { describe, expect, it } from 'vitest';
import { fillReminder, normalizeBillingSettings } from './billing-settings';
import { DEFAULT_TEMPLATE_ID, INVOICE_TEMPLATES, templateById } from './invoice-templates';

describe('billing settings and invoice templates', () => {
  it('fills defaults and rejects bad stored values', () => {
    const s = normalizeBillingSettings({});
    expect(s.preferences.defaultCreditDays).toBe(15);
    expect(s.template.id).toBe('classic-black');
    expect(s.reminders.daysAfter).toEqual([1, 7, 15]);
    expect(normalizeBillingSettings({ preferences: { defaultCreditDays: -4 } }).preferences.defaultCreditDays).toBe(15);
    expect(normalizeBillingSettings({ branding: { logo: 'javascript:alert(1)' } }).branding.logo).toBe('');
    expect(normalizeBillingSettings({ branding: { logo: 'data:image/png;base64,iVBORw0KGgo=' } }).branding.logo).toBe('data:image/png;base64,iVBORw0KGgo=');
  });

  it('has 60 unique templates with Classic · Black as the default', () => {
    expect(INVOICE_TEMPLATES.length).toBe(60);
    expect(new Set(INVOICE_TEMPLATES.map((t) => t.id)).size).toBe(60);
    expect(templateById(undefined).id).toBe(DEFAULT_TEMPLATE_ID);
    expect(templateById('nope').name).toBe('Classic · Black');
    expect(templateById('stripe-teal').layout.rows).toBe('zebra');
  });

  it('fills reminder placeholders', () => {
    expect(fillReminder('Hi {customer}, {invoice} {amount} due {due} {link}', { customer: 'A', invoice: 'GX/1', amount: '₹10', due: '01-12-2026', link: 'L' })).toBe(
      'Hi A, GX/1 ₹10 due 01-12-2026 L',
    );
  });
});
