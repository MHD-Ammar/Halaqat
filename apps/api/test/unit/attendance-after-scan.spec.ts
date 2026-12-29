import { AttendanceStatus, attendanceAfterScan } from "@halaqat/types";

const row = (studentId: string, status: AttendanceStatus, hasCard = true) => ({ studentId, status, hasCard });

describe("attendanceAfterScan", () => {
  it("makes a scanned absent student present", () => {
    expect(attendanceAfterScan([row("a", AttendanceStatus.ABSENT)], ["a"], true)).toEqual({ a: AttendanceStatus.PRESENT });
  });

  it("makes a present student who wasn't scanned absent when the teacher asks for it", () => {
    expect(attendanceAfterScan([row("a", AttendanceStatus.PRESENT)], [], true)).toEqual({ a: AttendanceStatus.ABSENT });
  });

  it("leaves the students not scanned as they are when the teacher turns that off", () => {
    expect(attendanceAfterScan([row("a", AttendanceStatus.PRESENT), row("b", AttendanceStatus.ABSENT)], ["b"], false)).toEqual({
      b: AttendanceStatus.PRESENT,
    });
  });

  it("never marks a student without a username absent", () => {
    expect(attendanceAfterScan([row("a", AttendanceStatus.PRESENT, false)], [], true)).toEqual({});
  });

  it("keeps late and excused, scanned or not", () => {
    const rows = [row("l", AttendanceStatus.LATE), row("e", AttendanceStatus.EXCUSED)];
    expect(attendanceAfterScan(rows, ["l"], true)).toEqual({});
  });

  it("changes nothing for a scanned student who is already present", () => {
    expect(attendanceAfterScan([row("a", AttendanceStatus.PRESENT)], ["a"], true)).toEqual({});
  });
});
