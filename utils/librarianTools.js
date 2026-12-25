import { Type } from "@google/genai";
import Issue from "../models/Issue.js"; // CHANGE: match your real file name and capitals

const DAY = 24 * 60 * 60 * 1000;
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Not returned yet (handles null and empty string)
const ACTIVE = { returnedOn: { $in: [null, ""] } };

function toDate(s) {
  if (!s) return null;
  const d = new Date(s);
  return isNaN(d) ? null : d;
}

// ASSUMPTION: fine = (late periods x rate) + manualFine, and 0 if fineCleared.
// If your app calculates it differently, paste your fine function and I'll copy it.
function calcFine(i) {
  const due = toDate(i.dueDate);
  if (!due) return i.manualFine || 0;
  const end = toDate(i.returnedOn) || new Date();
  const lateMs = end - due;
  let auto = 0;
  if (lateMs > 0) {
    const unit =
      i.fineInterval === "week" ? 7 * DAY : i.fineInterval === "month" ? 30 * DAY : DAY;
    auto = Math.ceil(lateMs / unit) * (i.fineRate || 0);
  }
  return auto + (i.manualFine || 0);
}

const outstandingFine = (i) => (i.fineCleared ? 0 : calcFine(i));

function formatIssue(i) {
  const due = toDate(i.dueDate);
  const returned = !!i.returnedOn;
  const overdue = !returned && due && due < new Date();
  return {
    book_title: i.title,
    book_code: i.bookCode,
    student_name: i.userName,
    roll_number: i.rollNumber,
    issued_on: i.issuedOn,
    due_date: i.dueDate,
    overdue: !!overdue,
    days_overdue: overdue ? Math.ceil((new Date() - due) / DAY) : 0,
    current_fine: outstandingFine(i),
  };
}

// ---------- Lookups ----------
async function issuesForEmail(email) {
  const rows = await Issue.find({ userEmail: email.toLowerCase(), ...ACTIVE }).limit(20).lean();
  return rows.map(formatIssue);
}

async function finesForEmail(email) {
  const rows = await Issue.find({ userEmail: email.toLowerCase() }).lean();
  const items = rows
    .map((i) => ({ title: i.title, book_code: i.bookCode, fine: outstandingFine(i), returned: !!i.returnedOn }))
    .filter((x) => x.fine > 0);
  return { total_fine: items.reduce((s, x) => s + x.fine, 0), items };
}

async function historyForEmail(email) {
  const rows = await Issue.find({ userEmail: email.toLowerCase() })
    .sort({ createdAt: -1 })
    .limit(20)
    .lean();
  return rows.map((i) => ({
    book_title: i.title,
    issued_on: i.issuedOn,
    returned: !!i.returnedOn,
  }));
}

async function issuesForRoll(roll) {
  const rows = await Issue.find({ rollNumber: String(roll), ...ACTIVE }).limit(20).lean();
  return rows.map(formatIssue);
}

async function finesForRoll(roll) {
  const rows = await Issue.find({ rollNumber: String(roll) }).lean();
  const items = rows
    .map((i) => ({ title: i.title, book_code: i.bookCode, student_name: i.userName, fine: outstandingFine(i) }))
    .filter((x) => x.fine > 0);
  return { total_fine: items.reduce((s, x) => s + x.fine, 0), items };
}

async function listOverdue() {
  const rows = await Issue.find(ACTIVE).lean();
  const now = new Date();
  return rows
    .filter((i) => toDate(i.dueDate) && toDate(i.dueDate) < now)
    .sort((a, b) => toDate(a.dueDate) - toDate(b.dueDate))
    .slice(0, 20)
    .map(formatIssue);
}

async function whoHasBook(text) {
  const rx = new RegExp(escapeRegex(text), "i");
  const rows = await Issue.find({ ...ACTIVE, $or: [{ title: rx }, { bookCode: rx }] })
    .limit(20)
    .lean();
  return rows.map(formatIssue);
}

// ---------- Tool definitions ----------
const studentTools = [
  {
    name: "get_my_issues",
    description:
      "Get the books currently issued to the logged-in student, with due dates and fines. Takes no arguments.",
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: "get_my_fines",
    description:
      "Get the logged-in student's fines across all their issued books. Takes no arguments.",
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: "get_my_borrow_history",
    description:
      "Get the books the logged-in student has borrowed before (including returned ones). Use it to personalize book recommendations. Takes no arguments.",
    parameters: { type: Type.OBJECT, properties: {} },
  },
];

const adminTools = [
  {
    name: "get_student_issues",
    description: "Get books currently issued to a student, by roll number.",
    parameters: {
      type: Type.OBJECT,
      properties: { roll_number: { type: Type.STRING, description: "Student roll number" } },
      required: ["roll_number"],
    },
  },
  {
    name: "get_student_fines",
    description: "Get a student's fines, by roll number.",
    parameters: {
      type: Type.OBJECT,
      properties: { roll_number: { type: Type.STRING } },
      required: ["roll_number"],
    },
  },
  {
    name: "list_overdue_issues",
    description: "List all currently overdue books (up to 20), oldest due date first.",
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: "who_has_book",
    description: "Find which students currently have a book, by title or book code.",
    parameters: {
      type: Type.OBJECT,
      properties: { book: { type: Type.STRING, description: "Book title or code" } },
      required: ["book"],
    },
  },
];

export function getToolDefinitions(role) {
  return role === "admin" ? [...studentTools, ...adminTools] : studentTools;
}

// `user` comes from the DATABASE (via authenticateToken), never from the model
export async function runTool(name, input, user) {
  try {
    const isAdmin = user.role === "admin";

    switch (name) {
      // Student tools: always use the logged-in user's own email
      case "get_my_issues":
        return await issuesForEmail(user.email);
      case "get_my_fines":
        return await finesForEmail(user.email);
      case "get_my_borrow_history":
        return await historyForEmail(user.email);

      // Admin tools: re-checked here even though students are never offered them
      case "get_student_issues":
        if (!isAdmin) return { error: "Not allowed" };
        return await issuesForRoll(input.roll_number);
      case "get_student_fines":
        if (!isAdmin) return { error: "Not allowed" };
        return await finesForRoll(input.roll_number);
      case "list_overdue_issues":
        if (!isAdmin) return { error: "Not allowed" };
        return await listOverdue();
      case "who_has_book":
        if (!isAdmin) return { error: "Not allowed" };
        return await whoHasBook(input.book);

      default:
        return { error: "Unknown tool" };
    }
  } catch (err) {
    console.error("Tool error:", err);
    return { error: "Something went wrong running that lookup" };
  }
}