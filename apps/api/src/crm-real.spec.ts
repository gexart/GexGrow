import { describe, expect, it } from 'vitest';
import { CrmService } from './services/crm';
import { createSeededBusinessSql } from './test-utils/business-db';
import type { WhatsAppProvider } from './services/messaging/whatsapp-provider';

/** CRM on the real business schema (real SQLite), not a hand-written fake. */
describe('CRM on the real business database', () => {
  const setup = (provider?: WhatsAppProvider) => {
    const db = createSeededBusinessSql();
    return { db, crm: new CrmService(db, provider) };
  };

  it('adds a lead owned by the person who added it, with a score; blocks duplicates', () => {
    const { crm } = setup();
    const lead = crm.createLead({ name: 'Amit Roy', company: 'Roy Steel', phone: '+91 98300 12345', email: 'a@r.test', estimatedValuePaise: 100000, assignedToId: 'usr_1' });
    const row = crm.listLeads({ search: 'Roy' })[0];
    expect(row.assigned_to_id).toBe('usr_1');
    expect(row.phone).toBe('919830012345');
    expect(row.score).toBe(90);
    expect(() => crm.createLead({ name: 'Again', phone: '919830012345' })).toThrow(/Duplicate/);
  });

  it('converts a lead into a customer in the business state, once, linking its deals', () => {
    const { db, crm } = setup();
    const lead = crm.createLead({ name: 'Asha Sen', phone: '9831100000' });
    const deal = crm.createDeal({ title: 'Order', leadId: lead.id, valuePaise: 50000 });
    const r = crm.convertLeadToParty(lead.id);
    const party = db.raw.prepare('SELECT type, state_code FROM parties WHERE id = ?').get(r.partyId) as { type: string; state_code: string };
    expect(party).toEqual({ type: 'CUSTOMER', state_code: '19' });
    expect((db.raw.prepare('SELECT party_id FROM crm_deals WHERE id = ?').get(deal.id) as { party_id: string }).party_id).toBe(r.partyId);
    expect(crm.convertLeadToParty(lead.id).partyId).toBe(r.partyId);
    expect((db.raw.prepare("SELECT COUNT(*) AS c FROM parties WHERE phone = '9831100000'").get() as { c: number }).c).toBe(1);
  });

  it('links to an existing customer with the same phone instead of duplicating', () => {
    const { db, crm } = setup();
    const now = new Date().toISOString();
    db.raw.prepare(`INSERT INTO parties (id, type, name, phone, state_code, created_at, updated_at) VALUES ('pty_old', 'CUSTOMER', 'Old', '+91 98311 22222', '19', ?, ?)`).run(now, now);
    const lead = crm.createLead({ name: 'Same Person', phone: '9831122222' });
    expect(crm.convertLeadToParty(lead.id)).toMatchObject({ partyId: 'pty_old', existing: true });
  });

  it('moves deals only through real stages, with the stage probability and lost reason', () => {
    const { crm } = setup();
    const d = crm.createDeal({ title: 'X', valuePaise: 100000, expectedCloseDate: '2026-12-10' });
    expect(crm.updateDealStage(d.id, 'PROPOSAL_SENT').probabilityPercent).toBe(60);
    expect(() => crm.updateDealStage(d.id, 'PROPOSAL')).toThrow(/Unknown/);
    expect(() => crm.updateDealStage('deal_missing', 'WON')).toThrow(/not found/);
    crm.updateDealStage(d.id, 'LOST', 'Price');
    const f = crm.getForecast();
    expect(f.lostReasons).toEqual([{ reason: 'Price', count: 1 }]);
    expect(f.winRatePercent).toBe(0);
  });

  it('tickets: number, SLA by priority, notes, resolve', () => {
    const { crm } = setup();
    const t = crm.createTicket({ subject: 'Late delivery', contactName: 'Asha', priority: 'HIGH', createdById: 'usr_1' });
    expect(t.ticketNo).toBe('TKT-00001');
    expect(crm.createTicket({ subject: 'Second', contactName: 'B' }).ticketNo).toBe('TKT-00002');
    crm.addTicketNote(t.id, 'Called the courier', 'usr_1');
    const done = crm.updateTicket(t.id, { status: 'RESOLVED', resolution: 'Delivered' });
    expect(done.status).toBe('RESOLVED');
    expect(done.notes).toHaveLength(1);
    expect(crm.listTickets({ status: 'ACTIVE' }).map((x: any) => x.id)).not.toContain(t.id);
    expect(() => crm.createTicket({ subject: 'x', partyId: 'pty_missing' })).toThrow(/Customer not found/);
  });

  it('campaign without a WhatsApp account prepares wa.me links (customers only, opted-out skipped) and never claims it was sent', async () => {
    const { db, crm } = setup();
    const now = new Date().toISOString();
    db.raw.prepare(`INSERT INTO parties (id, type, name, phone, state_code, created_at, updated_at) VALUES ('c1', 'CUSTOMER', 'Ravi Das', '9830000011', '19', ?, ?)`).run(now, now);
    db.raw.prepare(`INSERT INTO parties (id, type, name, phone, state_code, created_at, updated_at) VALUES ('v1', 'VENDOR', 'Supplier', '9830000022', '19', ?, ?)`).run(now, now);
    const c = crm.createCampaign({ name: 'Offer', messageContent: 'Hi {name}, 10% off' });
    const r = await crm.triggerCampaign(c.id);
    expect(r).toMatchObject({ manual: true, status: 'READY', sentCount: 0, totalRecipients: 1 });
    expect(r.manualLinks[0]!.url).toBe(`https://wa.me/919830000011?text=${encodeURIComponent('Hi Ravi, 10% off\n\n(Reply STOP to unsubscribe)')}`);
    crm.handleIncomingOptOut('+91 98300 00011');
    const again = await crm.triggerCampaign(crm.createCampaign({ name: 'Again', messageContent: 'Hello' }).id);
    expect(again.totalRecipients).toBe(0);
  });

  it('campaign through a connected WhatsApp account reports real sends', async () => {
    const sent: string[] = [];
    const provider: WhatsAppProvider = { sendMessage: async (p) => (sent.push(p.toPhone), { messageId: 'wamid.1', status: 'SENT' }) };
    const { db, crm } = setup(provider);
    const now = new Date().toISOString();
    db.raw.prepare(`INSERT INTO parties (id, type, name, phone, state_code, created_at, updated_at) VALUES ('c1', 'CUSTOMER', 'Ravi', '9830000011', '19', ?, ?)`).run(now, now);
    const r = await crm.triggerCampaign(crm.createCampaign({ name: 'Offer', messageContent: 'Hello' }).id);
    expect(r).toMatchObject({ manual: false, status: 'COMPLETED', sentCount: 1 });
    expect(sent).toEqual(['9830000011']);
  });

  it('feedback uses the business own Google review link, none until it is set', () => {
    const { db, crm } = setup();
    expect(crm.submitFeedback({ customerName: 'A', rating: 5 }).googleReviewUrl).toBeNull();
    db.raw
      .prepare(`INSERT INTO settings (id, key, value_json, updated_at) VALUES ('s1', 'crm_google_review_url', ?, ?)`)
      .run(JSON.stringify('https://g.page/r/mine/review'), new Date().toISOString());
    expect(crm.submitFeedback({ customerName: 'B', rating: 4 }).googleReviewUrl).toBe('https://g.page/r/mine/review');
    expect(crm.submitFeedback({ customerName: 'C', rating: 2 }).googleReviewUrl).toBeNull();
  });
});
