import type { Api } from '../data/api';

/** People this user blocked: uid → name (shown in Profile → Blocked people). */
export type Blocked = Record<string, string>;

/**
 * The same api, leaving out what blocked people post or send. Admin lists are never filtered, and an order or
 * booking that was already accepted stays, so it can be finished or cancelled.
 */
export function withBlocks(api: Api, blocked: () => Blocked): Api {
  const ok = (uid?: string) => !uid || !(uid in blocked());
  return {
    ...api,
    listApprovedProviders: async (...a) => (await api.listApprovedProviders(...a)).filter((p) => ok(p.uid)),
    listListings: async (ids) => (await api.listListings(ids)).filter((l) => ids === null || ok(l.sellerUid)),
    listLiveAds: async (...a) => (await api.listLiveAds(...a)).filter((x) => ok(x.uid)),
    listDeliveryBoys: async (ids) => (await api.listDeliveryBoys(ids)).filter((b) => ids === null || ok(b.uid)),
    listDonors: async (...a) => (await api.listDonors(...a)).filter((d) => ok(d.uid)),
    listReviews: async (...a) => (await api.listReviews(...a)).filter((r) => ok(r.customerId)),
    listOrderReviews: async (...a) => (await api.listOrderReviews(...a)).filter((r) => ok(r.fromUid)),
    listEnquiriesTo: async (...a) => (await api.listEnquiriesTo(...a)).filter((e) => e.status === 'accepted' || ok(e.fromUid)),
    listEnquiriesFrom: async (...a) => (await api.listEnquiriesFrom(...a)).filter((e) => e.status === 'accepted' || ok(e.toUid)),
    listProviderBookings: async (...a) => (await api.listProviderBookings(...a)).filter((b) => b.status !== 'requested' || ok(b.customerId)),
    watchOpenBookings: (by, uid, cb) => api.watchOpenBookings(by, uid,
      (list) => cb(by === 'providerId' ? list.filter((b) => b.status !== 'requested' || ok(b.customerId)) : list)),
  };
}
