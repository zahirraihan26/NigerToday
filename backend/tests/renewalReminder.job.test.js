const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const databaseModulePath = require.resolve("../src/config/database");
const modelsModulePath = require.resolve("../src/models");
const emailServicePath = require.resolve("../src/services/email.service");
const notificationServicePath = require.resolve("../src/services/notification.service");
const jobModulePath = require.resolve("../src/jobs/renewalReminder.job");

function loadJobWithMocks({
  customers = [],
  settingsDoc = null,
  claimImpl,
  sendReminderImpl,
  notifyImpl,
} = {}) {
  delete require.cache[jobModulePath];

  const state = {
    connectCalls: 0,
    customerQuery: null,
    sentEmails: [],
    createdLogs: [],
    updatedLogs: [],
    notifications: [],
  };

  require.cache[databaseModulePath] = {
    id: databaseModulePath,
    filename: databaseModulePath,
    loaded: true,
    exports: async () => {
      state.connectCalls += 1;
      return {};
    },
  };

  require.cache[modelsModulePath] = {
    id: modelsModulePath,
    filename: modelsModulePath,
    loaded: true,
    exports: {
      Customer: {
        find(query) {
          state.customerQuery = query;
          return {
            select: async () => customers,
          };
        },
      },
      Settings: {
        findOne() {
          return {
            sort() {
              return {
                lean: async () => settingsDoc,
              };
            },
          };
        },
      },
      ReminderLog: {
        async create(doc) {
          if (claimImpl) return claimImpl("create", doc);
          const created = { _id: `log-${state.createdLogs.length + 1}`, ...doc };
          state.createdLogs.push(created);
          return created;
        },
        async findOneAndUpdate(filter, update) {
          if (claimImpl) return claimImpl("findOneAndUpdate", { filter, update });
          return null;
        },
        async findByIdAndUpdate(id, update) {
          state.updatedLogs.push({ id, update });
          return { _id: id, ...update.$set };
        },
      },
    },
  };

  require.cache[emailServicePath] = {
    id: emailServicePath,
    filename: emailServicePath,
    loaded: true,
    exports: {
      async sendReminderEmail(to, message) {
        state.sentEmails.push({ to, message });
        if (sendReminderImpl) return sendReminderImpl(to, message);
        return { accepted: [to], rejected: [], messageId: `<msg-${state.sentEmails.length}@test>` };
      },
    },
  };

  require.cache[notificationServicePath] = {
    id: notificationServicePath,
    filename: notificationServicePath,
    loaded: true,
    exports: {
      async createAdminNotifications(payload) {
        state.notifications.push(payload);
        if (notifyImpl) return notifyImpl(payload);
        return [payload];
      },
    },
  };

  const job = require(path.resolve(jobModulePath));
  return { job, state };
}

test("getDateKey and getDaysUntilExpiry respect Asia/Dhaka calendar days", () => {
  const { job } = loadJobWithMocks();

  // 2026-12-07T03:00:00Z is 2026-12-07 09:00:00 in Asia/Dhaka (UTC+6)
  const now = new Date("2026-12-07T03:00:00Z");
  // 2026-12-09T20:00:00Z is 2026-12-10 02:00:00 in Asia/Dhaka (3 days later!)
  const expiresAt = new Date("2026-12-09T20:00:00Z");

  assert.equal(job.getDateKey(now), "2026-12-07");
  assert.equal(job.getDateKey(expiresAt), "2026-12-10");
  assert.equal(job.getDaysUntilExpiry(expiresAt, now), 3);
});

test("startRenewalReminderJob schedules 0 9 * * * in Asia/Dhaka and cleans up", async () => {
  const { job } = loadJobWithMocks();
  const task = job.startRenewalReminderJob();

  try {
    assert.equal(task.getPattern(), "0 9 * * *");
    const nextRun = task.getNextRun();
    assert.ok(nextRun instanceof Date);
    // 09:00 Asia/Dhaka is 03:00 UTC
    assert.equal(nextRun.getUTCHours(), 3);
    assert.equal(nextRun.getUTCMinutes(), 0);
  } finally {
    await job.stopRenewalReminderJob();
  }
});

test("runRenewalReminderJob sends reminders for 7, 3, 1, and -1 days and creates notification", async () => {
  const now = new Date("2026-12-07T03:00:00Z");
  const customers = [
    { _id: "c1", fullName: "Alice Rahman", email: " alice@example.com ", expiresAt: new Date("2026-12-14T03:00:00Z") },
    { _id: "c2", fullName: "Bob Karim", email: "bob@example.com", expiresAt: new Date("2026-12-10T03:00:00Z") },
    { _id: "c3", fullName: "Carol Begum", email: "carol@example.com", expiresAt: new Date("2026-12-08T03:00:00Z") },
    { _id: "c4", fullName: "Danial Islam", email: "dan@example.com", expiresAt: new Date("2026-12-06T03:00:00Z") },
    { _id: "c5", fullName: "Eve Chowdhury", email: "eve@example.com", expiresAt: new Date("2026-12-12T03:00:00Z") }, // 5 days: skip
  ];

  const { job, state } = loadJobWithMocks({ customers });
  const result = await job.runRenewalReminderJob(now);

  assert.equal(state.connectCalls, 1);
  assert.ok(state.customerQuery.expiresAt.$gte instanceof Date);
  assert.ok(state.customerQuery.expiresAt.$lte instanceof Date);
  assert.deepEqual(result, {
    eligibleCount: 4,
    duplicateSkipCount: 0,
    sentCount: 4,
    failedCount: 0,
    skippedBecauseDisabled: false,
  });
  assert.equal(state.sentEmails.length, 4);
  assert.equal(state.sentEmails[0].to, "alice@example.com");
  assert.equal(state.updatedLogs.filter((u) => u.update.$set?.status === "sent").length, 4);
  assert.equal(state.notifications.length, 1);
  assert.equal(state.notifications[0].type, "auto-reminder");
});

test("runRenewalReminderJob respects Settings toggles", async () => {
  const now = new Date("2026-12-07T03:00:00Z");
  const customers = [
    { _id: "c1", fullName: "Alice Rahman", email: "alice@example.com", expiresAt: new Date("2026-12-14T03:00:00Z") },
    { _id: "c2", fullName: "Bob Karim", email: "bob@example.com", expiresAt: new Date("2026-12-10T03:00:00Z") },
  ];

  const disabledMaster = loadJobWithMocks({
    customers,
    settingsDoc: { reminders: { autoReminderEnabled: false } },
  });
  const resDisabled = await disabledMaster.job.runRenewalReminderJob(now);
  assert.equal(resDisabled.skippedBecauseDisabled, true);
  assert.equal(disabledMaster.state.sentEmails.length, 0);

  const partial = loadJobWithMocks({
    customers,
    settingsDoc: {
      reminders: {
        autoReminderEnabled: true,
        remind7Days: false,
        remind3Days: true,
        remind1Day: false,
        remindExpired: false,
      },
    },
  });
  const resPartial = await partial.job.runRenewalReminderJob(now);
  assert.equal(resPartial.sentCount, 1);
  assert.equal(partial.state.sentEmails[0].to, "bob@example.com");
});

test("runRenewalReminderJob skips duplicate ReminderLog and isolates SMTP failures", async () => {
  const now = new Date("2026-12-07T03:00:00Z");
  const customers = [
    { _id: "c1", fullName: "Already Sent", email: "dup@example.com", expiresAt: new Date("2026-12-10T03:00:00Z") },
    { _id: "c2", fullName: "Failing User", email: "fail@example.com", expiresAt: new Date("2026-12-08T03:00:00Z") },
    { _id: "c3", fullName: "Working User", email: "ok@example.com", expiresAt: new Date("2026-12-14T03:00:00Z") },
  ];

  const { job, state } = loadJobWithMocks({
    customers,
    claimImpl(op, payload) {
      if (op === "create" && payload.customerId === "c1") {
        const dupError = new Error("duplicate key");
        dupError.code = 11000;
        throw dupError;
      }
      if (op === "create") {
        return { _id: `log-${payload.customerId}`, ...payload };
      }
      return null; // c1 already sent, not eligible for retry
    },
    sendReminderImpl(to) {
      if (to === "fail@example.com") {
        throw new Error("SMTP 550 Mailbox unavailable");
      }
      return { accepted: [to], rejected: [], messageId: "<ok@test>" };
    },
  });

  const result = await job.runRenewalReminderJob(now);

  assert.deepEqual(result, {
    eligibleCount: 3,
    duplicateSkipCount: 1,
    sentCount: 1,
    failedCount: 1,
    skippedBecauseDisabled: false,
  });
  assert.equal(state.updatedLogs.some((u) => u.id === "log-c2" && u.update.$set?.status === "failed"), true);
  assert.equal(state.updatedLogs.some((u) => u.id === "log-c3" && u.update.$set?.status === "sent"), true);
  assert.equal(state.notifications[0].priority, "high");
});
