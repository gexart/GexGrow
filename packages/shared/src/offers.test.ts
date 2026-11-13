import { describe, expect, it } from 'vitest';
import { bestOffer, isOfferLive, isUnknownCoupon, offerDiscount, offersListSchema, type Offer } from './offers';

// Friday 13 Nov 2026, 18:30 IST
const now = new Date('2026-11-13T18:30:00+05:30');
const cart = [
  { itemId: 'soap', quantityThousandths: 5000, unitPricePaise: 4000 },
  { itemId: 'rice', quantityThousandths: 2500, unitPricePaise: 6000 },
];
// bill = 5 × 40 + 2.5 × 60 = 350.00

const o = (x: Partial<Offer> & Pick<Offer, 'kind'>): Offer => offersListSchema.parse([{ id: 'o', name: 'Offer', ...x }])[0]!;

describe('POS offers', () => {
  it('computes each kind of discount', () => {
    expect(offerDiscount(o({ kind: 'PERCENT_BILL', percentBp: 1000 }), cart)).toBe(3500);
    expect(offerDiscount(o({ kind: 'PERCENT_BILL', percentBp: 1000, maxDiscountPaise: 2000 }), cart)).toBe(2000);
    expect(offerDiscount(o({ kind: 'FLAT_BILL', amountPaise: 5000, minBillPaise: 30000 }), cart)).toBe(5000);
    expect(offerDiscount(o({ kind: 'FLAT_BILL', amountPaise: 5000, minBillPaise: 50000 }), cart)).toBe(0);
    // buy 2 get 1 on 5 soaps → one group of 3 (+2 left) → 1 free soap
    expect(offerDiscount(o({ kind: 'BUY_X_GET_Y', itemId: 'soap', buyQty: 2, freeQty: 1 }), cart)).toBe(4000);
    expect(offerDiscount(o({ kind: 'ITEM_PERCENT', itemIds: ['rice'], percentBp: 2000 }), cart)).toBe(3000);
    expect(offerDiscount(o({ kind: 'FLAT_BILL', amountPaise: 99999999 }), cart)).toBe(35000);
  });

  it('respects dates, days, happy hour and coupon codes', () => {
    expect(isOfferLive(o({ kind: 'FLAT_BILL', amountPaise: 1, endDate: '2026-11-12' }), now)).toBe(false);
    expect(isOfferLive(o({ kind: 'FLAT_BILL', amountPaise: 1, days: [5] }), now)).toBe(true);
    expect(isOfferLive(o({ kind: 'FLAT_BILL', amountPaise: 1, days: [0, 6] }), now)).toBe(false);
    expect(isOfferLive(o({ kind: 'FLAT_BILL', amountPaise: 1, fromMinute: 17 * 60, toMinute: 19 * 60 }), now)).toBe(true);
    expect(isOfferLive(o({ kind: 'FLAT_BILL', amountPaise: 1, fromMinute: 22 * 60, toMinute: 2 * 60 }), now)).toBe(false);
    const coupon = o({ kind: 'FLAT_BILL', amountPaise: 1, couponCode: 'diwali-50' });
    expect(coupon.couponCode).toBe('DIWALI-50');
    expect(isOfferLive(coupon, now)).toBe(false);
    expect(isOfferLive(coupon, now, ' diwali-50 ')).toBe(true);
    expect(isUnknownCoupon([coupon], 'NOPE', now)).toBe(true);
    expect(isUnknownCoupon([coupon], 'DIWALI-50', now)).toBe(false);
  });

  it('applies only the single best offer', () => {
    const offers = [
      o({ kind: 'PERCENT_BILL', percentBp: 500 }),
      { ...o({ kind: 'FLAT_BILL', amountPaise: 4500 }), id: 'flat', name: 'Flat 45' },
    ];
    expect(bestOffer(offers, cart, now)).toEqual({ offerId: 'flat', name: 'Flat 45', discountPaise: 4500 });
    expect(bestOffer([], cart, now)).toBeNull();
  });

  it('rejects invalid offers', () => {
    expect(offersListSchema.safeParse([{ id: 'x', name: 'Bad', kind: 'PERCENT_BILL', percentBp: 20000 }]).success).toBe(false);
    expect(offersListSchema.safeParse([{ id: 'x', name: 'Bad', kind: 'FLAT_BILL', amountPaise: 100, couponCode: 'a b' }]).success).toBe(false);
  });
});
