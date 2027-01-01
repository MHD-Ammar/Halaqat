import { isReminderTime, REMINDER, reminderTimes } from "@halaqat/types";

import { isPushEndpoint, reminderFor, type ReminderState } from "../../src/reminders/reminder-rules";
import { timeInTimeZone } from "../../src/common/utils/mosque-day";
import { inLanguage } from "../../src/notifications/push-language";

const base: ReminderState = {
  now: "16:15",
  today: "2027-01-10",
  reminderTime: "16:00",
  remindedOn: null,
  setAt: null,
  doneToday: false,
  restToday: false,
  lastAbsence: null,
};

describe("reminder times", () => {
  it("are quarter hours from 07:00 to 20:45", () => {
    expect(isReminderTime("07:00")).toBe(true);
    expect(isReminderTime("20:45")).toBe(true);
    expect(isReminderTime("21:00")).toBe(false);
    expect(isReminderTime("06:45")).toBe(false);
    expect(isReminderTime("16:10")).toBe(false);
    expect(isReminderTime("7:00")).toBe(false);
    expect(isReminderTime(null)).toBe(false);
    expect(reminderTimes()).toHaveLength(56);
    expect(reminderTimes()[0]).toBe(REMINDER.earliest);
    expect(reminderTimes().at(-1)).toBe(REMINDER.latest);
  });

  it("reads the clock in the mosque's time zone", () => {
    expect(timeInTimeZone("Asia/Damascus", new Date("2027-01-10T13:05:00Z"))).toBe("16:05");
    expect(timeInTimeZone("Nowhere/Bad", new Date("2027-01-10T13:05:00Z"))).toBe("13:05");
    expect(timeInTimeZone("Asia/Damascus", new Date("2027-01-10T21:30:00Z"))).toBe("00:30");
  });
});

describe("which reminder goes now", () => {
  it("the daily one within half an hour after the student's time", () => {
    expect(reminderFor(base)).toBe("daily");
    expect(reminderFor({ ...base, now: "16:00" })).toBe("daily");
    expect(reminderFor({ ...base, now: "15:45" })).toBeNull();
    expect(reminderFor({ ...base, now: "16:45" })).toBeNull();
    expect(reminderFor({ ...base, reminderTime: null })).toBeNull();
  });

  it("a time saved later in the day waits for tomorrow", () => {
    expect(reminderFor({ ...base, now: "20:45", reminderTime: "07:00" })).toBeNull();
    expect(reminderFor({ ...base, setAt: "2027-01-10 16:10" })).toBeNull();
    expect(reminderFor({ ...base, setAt: "2027-01-10 15:50" })).toBe("daily");
    expect(reminderFor({ ...base, setAt: "2027-01-09 16:10" })).toBe("daily");
  });

  it("a time saved after it passed doesn't take the come-back one from the next day", () => {
    expect(reminderFor({ ...base, today: "2027-01-11", setAt: "2027-01-10 17:00", lastAbsence: "2027-01-09" })).toBe("comeBack");
  });

  it("one a day at most, and none at night", () => {
    expect(reminderFor({ ...base, remindedOn: base.today })).toBeNull();
    expect(reminderFor({ ...base, now: "21:00", reminderTime: "20:45" })).toBeNull();
    expect(reminderFor({ ...base, now: "06:59", reminderTime: "07:00" })).toBeNull();
  });

  it("nothing on a day already done or a rest day", () => {
    expect(reminderFor({ ...base, doneToday: true })).toBeNull();
    expect(reminderFor({ ...base, restToday: true })).toBeNull();
    expect(reminderFor({ ...base, restToday: true, lastAbsence: "2027-01-09" })).toBeNull();
  });

  it("after an absence, once: the circle waits for them", () => {
    const absent = { ...base, lastAbsence: "2027-01-09" };
    expect(reminderFor(absent)).toBe("comeBack");
    expect(reminderFor({ ...absent, remindedOn: "2027-01-09" })).toBe("comeBack");
    // A reminder came since the absence: the next day is the daily one
    expect(reminderFor({ ...absent, today: "2027-01-11", remindedOn: "2027-01-10" })).toBe("daily");
  });

  it("the come-back one only within a week of the absence", () => {
    expect(reminderFor({ ...base, lastAbsence: "2027-01-03" })).toBe("comeBack");
    expect(reminderFor({ ...base, lastAbsence: "2027-01-02" })).toBe("daily");
  });

  it("nothing at all with reminders off, even after an absence", () => {
    expect(reminderFor({ ...base, reminderTime: null, lastAbsence: "2027-01-09" })).toBeNull();
  });
});

describe("push endpoints", () => {
  it("only the browsers' push services, over https", () => {
    expect(isPushEndpoint("https://fcm.googleapis.com/fcm/send/abc")).toBe(true);
    expect(isPushEndpoint("https://updates.push.services.mozilla.com/wpush/v2/abc")).toBe(true);
    expect(isPushEndpoint("https://web.push.apple.com/abc")).toBe(true);
    expect(isPushEndpoint("https://wns2-par02p.notify.windows.com/w/?token=abc")).toBe(true);
    expect(isPushEndpoint("http://fcm.googleapis.com/fcm/send/abc")).toBe(false);
    expect(isPushEndpoint("https://fcm.googleapis.com:8443/x")).toBe(false);
    expect(isPushEndpoint("https://10.0.0.5/admin")).toBe(false);
    expect(isPushEndpoint("https://fcm.googleapis.com.evil.test/x")).toBe(false);
    expect(isPushEndpoint("https://evilpush.apple.com/x")).toBe(false);
    expect(isPushEndpoint("not a url")).toBe(false);
  });
});

describe("a push in its phone's language", () => {
  const push = { title: "وردك اليوم", body: "راجع", titleEn: "Your wird today", bodyEn: "Review", data: { url: "/student-portal" } };

  it("English words and an English page for a phone turned on in English", () => {
    expect(inLanguage(push, "en")).toMatchObject({ title: "Your wird today", body: "Review", lang: "en", data: { url: "/en/student-portal" } });
  });

  it("Arabic otherwise, and Arabic when the push has no English words", () => {
    expect(inLanguage(push, "ar")).toMatchObject({ title: "وردك اليوم", lang: "ar", data: { url: "/ar/student-portal" } });
    expect(inLanguage({ title: "حلقات", body: "x" }, "en")).toMatchObject({ title: "حلقات", lang: "ar" });
    expect(inLanguage({ title: "حلقات", body: "x", titleEn: "Halaqat" }, "en")).toMatchObject({ title: "حلقات", body: "x", lang: "ar" });
  });

  it("leaves a full address as it is", () => {
    expect(inLanguage({ ...push, data: { url: "https://example.test/x" } }, "en").data).toEqual({ url: "https://example.test/x" });
  });
});
