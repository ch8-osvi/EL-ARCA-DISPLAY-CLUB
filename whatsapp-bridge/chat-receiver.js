"use strict";
// Serialize native events from the same chat, including media downloads.
// A slow audio download in one chat does not serialize other chats.
function chatReceiver() {
  const pending = new Map();
  return {
    enqueue(key, work) {
      const prior = pending.get(key) || Promise.resolve();
      const job = prior
        .catch(() => {})
        .then(work)
        .finally(() => {
          if (pending.get(key) === job) pending.delete(key);
        });
      pending.set(key, job);
      return job;
    },
    size: () => pending.size,
  };
}
module.exports = { chatReceiver };
