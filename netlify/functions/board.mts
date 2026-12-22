// Netlify's side of the friends board: storage and address. The rules are in src/server/board.ts.
import { getStore } from '@netlify/blobs';
import { board, type Store } from '../../src/server/board';

export default (req: Request): Promise<Response> => {
  const blobs = getStore({ name: 'friends', consistency: 'strong' });
  const store: Store = {
    async get(k) {
      const v = await blobs.getWithMetadata(k, { type: 'json' });
      return v ? { group: v.data, tag: v.etag ?? '' } : null;
    },
    async put(k, group, tag) {
      return (await blobs.setJSON(k, group, tag === null ? { onlyIfNew: true } : { onlyIfMatch: tag })).modified;
    },
  };
  return board(req, store);
};

export const config = {
  path: '/api/board',
  // a siege is played again for each score, so nobody may ask for that without end
  rateLimit: { windowLimit: 40, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
