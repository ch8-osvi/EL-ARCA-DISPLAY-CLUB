type RankingRow = { _id: string; totalSold: number };

/** Cache only popularity, never stock, prices, visibility or the product list. */
export function createCatalogRankingCache(ttlMs = 30_000) {
  let cached: RankingRow[] | undefined;
  let expiresAt = 0;
  let pending: Promise<RankingRow[]> | undefined;
  return async (load: () => Promise<RankingRow[]>): Promise<RankingRow[]> => {
    if (cached && Date.now() < expiresAt) return cached;
    if (pending) return pending;
    pending = Promise.resolve()
      .then(load)
      .then((rows) => {
        cached = rows;
        expiresAt = Date.now() + ttlMs;
        return rows;
      })
      .finally(() => {
        pending = undefined;
      });
    return pending;
  };
}

export const recentCatalogRanking = createCatalogRankingCache();
