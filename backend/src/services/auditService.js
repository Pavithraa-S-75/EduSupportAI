const crypto = require('node:crypto');
const store = require('../storage/jsonStore');

function record(actor, action, targetId) {
  return store.update('audit-events', events => {
    events.push({ id: crypto.randomUUID(), actorId: actor.id, action, targetId, occurredAt: new Date().toISOString() });
    if (events.length > 10000) events.splice(0, events.length - 10000);
  });
}

module.exports = { record };
