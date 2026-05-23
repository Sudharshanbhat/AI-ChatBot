const path = require('path');
const {
  normalizeClientId,
  readJsonFile,
  writeJsonFile
} = require('../utils/jsonStore');

const USERS_FILE = path.join(__dirname, '..', 'data', 'users.json');

async function upsertUser({ clientId, displayName = 'Student' }) {
  const normalizedClientId = normalizeClientId(clientId);
  const now = new Date().toISOString();
  const users = await readJsonFile(USERS_FILE, []);
  let user = users.find((item) => item.clientId === normalizedClientId);

  if (!user) {
    user = {
      clientId: normalizedClientId,
      displayName: displayName.trim() || 'Student',
      createdAt: now,
      lastSeen: now,
      chatCount: 0
    };
    users.push(user);
  } else {
    user.displayName = displayName.trim() || user.displayName || 'Student';
    user.lastSeen = now;
  }

  await writeJsonFile(USERS_FILE, users);
  return user;
}

async function touchUserActivity(clientId) {
  const normalizedClientId = normalizeClientId(clientId);
  const users = await readJsonFile(USERS_FILE, []);
  const user = users.find((item) => item.clientId === normalizedClientId);

  if (user) {
    user.lastSeen = new Date().toISOString();
    user.chatCount = (user.chatCount || 0) + 1;
    await writeJsonFile(USERS_FILE, users);
  }
}

module.exports = {
  touchUserActivity,
  upsertUser
};
