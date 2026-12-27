import { NextApiResponse } from "next";

export type PlanItem = {
  id: string;
  title: string;
  duration: string;
};

export type SyncState = {
  studyPlan: PlanItem[];
  theme: string;
  updatedAt: string;
};

type UserBucket = {
  state: SyncState;
  clients: Set<NextApiResponse>;
};

const globalStore = globalThis as typeof globalThis & {
  __tracexUserBuckets?: Map<string, UserBucket>;
};

const buckets: Map<string, UserBucket> =
  globalStore.__tracexUserBuckets ?? new Map<string, UserBucket>();
globalStore.__tracexUserBuckets = buckets;

function getBucket(uid: string): UserBucket {
  let bucket = buckets.get(uid);
  if (!bucket) {
    bucket = {
      state: {
        studyPlan: [],
        theme: "amoled",
        updatedAt: new Date().toISOString(),
      },
      clients: new Set(),
    };
    buckets.set(uid, bucket);
  }
  return bucket;
}

export const getState = (uid: string): SyncState => getBucket(uid).state;

export const updateState = (uid: string, next: Partial<SyncState>): SyncState => {
  const bucket = getBucket(uid);
  bucket.state = {
    ...bucket.state,
    ...next,
    updatedAt: new Date().toISOString(),
  };
  broadcast(bucket);
  return bucket.state;
};

export const addClient = (uid: string, res: NextApiResponse): void => {
  getBucket(uid).clients.add(res);
};

export const removeClient = (uid: string, res: NextApiResponse): void => {
  buckets.get(uid)?.clients.delete(res);
};

const broadcast = (bucket: UserBucket): void => {
  const data = `data: ${JSON.stringify(bucket.state)}\n\n`;
  bucket.clients.forEach((client) => {
    try {
      client.write(data);
    } catch {
      bucket.clients.delete(client);
    }
  });
};
