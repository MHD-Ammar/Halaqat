import { AttendanceStatus, attendanceAfterScan } from "@halaqat/types";

const row = (studentId: string, status: AttendanceStatus, hasCard = true) => ({ studentId, status, hasCard });

describe("attendanceAfterScan", () => {
  it("makes a scanned absent student present", () => {
    expect(attendanceAfterScan([row("a", AttendanceStatus.ABSENT)], ["a"])).toEqual({ a: AttendanceStatus.PRESENT });
  });

  it("makes a present student with a card who wasn't scanned absent", () => {
    expect(attendanceAfterScan([row("a", AttendanceStatus.PRESENT)], [])).toEqual({ a: AttendanceStatus.ABSENT });
  });

  it("leaves a student without a card as they are", () => {
    expect(attendanceAfterScan([row("a", AttendanceStatus.PRESENT, false)], [])).toEqual({});
  });

  it("keeps late and excused, scanned or not", () => {
    const rows = [row("l", AttendanceStatus.LATE), row("e", AttendanceStatus.EXCUSED)];
    expect(attendanceAfterScan(rows, ["l"])).toEqual({});
  });

  it("changes nothing for a scanned student who is already present", () => {
    expect(attendanceAfterScan([row("a", AttendanceStatus.PRESENT)], ["a"])).toEqual({});
  });
});
