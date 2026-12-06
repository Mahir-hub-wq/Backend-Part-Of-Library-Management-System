import Issue from "../models/Issue.js";

import User from "../models/User.js";

import FineSetting from "../models/FineSetting.js";

// Some Helper Function Over Here

// 1. Get The date in local date Format ISO
const getLocalIsoDate = (value = new Date()) => {
  const d = new Date(value);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

// This function is start a day at 00:00

const getStartOfDay = (value) => new Date(new Date(value).setHours(0, 0, 0, 0));

// To Get Days Differences

const getDiffInDays = (targetDateString) =>
  Math.round(
    (getStartOfDay(targetDateString) - getStartOfDay(new Date())) / 86400000,
  );

// How Much time has been passed since overdue

const getOverdueUnits = (overdueDays, interval) => {
  if (overdueDays <= 0) return 0;
  const divisor = { week: 7, month: 30, year: 365 }[interval] || 1;
  return Math.ceil(overdueDays / divisor);
};

// Colculating Fine According to the Overdue days

const calculateFine = (issue, fineRate = 10, fineInterval = "day") => {
  if (!issue || issue.fineCleared || issue.returnedOn) return 0;
  const overdueDays = Math.max(0, -getDiffInDays(issue.dueDate));
  return (
    getOverdueUnits(overdueDays, fineInterval) * fineRate +
    (Number(issue.manualFine) || 0)
  );
};

// Issue a mannual Book to Student

export async function issueMannualBook(req, res) {
  try {
    const { studentDetails, books } = req.body;
    if (!Array.isArray(books) || books.length === 0) {
      return res.status(400).json({ message: "No Books were entered" });
    }

    const student = await User.findOne({ rollNumber: studentDetails.rollNumber });

    if (!student)
      return res.status(404).json({
        success: false,
        message: "Student not Found",
      });

    const todayIso = getLocalIsoDate();
    const validBooks = books.filter((b) => b.title && b.bookCode && b.dueDate);
    if (validBooks.length === 0) {
      return res.status(400).json({
        message:
          "Please Add atleast one valid manual book entry with book code and a due date.",
      });
    }

    // Issue a Manual book here define
    const createdIssues = await Promise.all(
      validBooks.map((book) =>
        Issue.create({
          source: "manual",
          bookCode: book.bookCode.trim(),
          title: book.title.trim(),
          userEmail: student.email,
          userName: student.name,
          issuedOn: todayIso,
          dueDate: book.dueDate,
          returnedOn: null,
          fineRate: Number(book.fineRate ?? req.body.fineRate ?? 10),
          fineInterval: book.fineInterval ?? req.body.fineInterval ?? "day",
          manualFine: 0,
          fineCleared: false,
          clearedFineAmount: 0,
          department:
            studentDetails.department?.trim() ||
            student.department ||
            "General",
          stream: studentDetails.stream?.trim() || student.stream || "General",
          year:
            studentDetails.academicYear?.trim() || student.year || "1st Year",
          semester:
            studentDetails.semester?.trim() || student.semester || "Semester 1",
          rollNumber:
            studentDetails.rollNumber?.trim() ||
            student.rollNo ||
            "Not assigned",
          studentId: student.rollNo || `ST-${student._id.toString().slice(-4)}`,
        }),
      ),
    );
    res.status(201).json({
      success: true,
      message: `${createdIssues.length} manual books issued successfullt`,
      count: createdIssues.length,
      issues: createdIssues,
    });
  } catch (error) {
    console.error("Error Issuing Manual books:", error);
    res.status(500).json({
      message: "Error issuing manual books",
      error: error.message,
    });
  }
}

// Get All manual issues Books And that is only access by the admin
export async function getIssues(req, res) {
  try {
    const issues = await Issue.find({}).sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      issues,
    });

  } catch (error) {
    console.error("Error fetching Manual issues:", error);

    res.status(500).json({
      message: "Error fetching manual issues",
      error: error.message,
    });
  }
}

// Get manual issues for logged-In student
// Get manual issues for logged-in student
export async function getStudentIssues(req, res) {
  try {
    const issues = await Issue.find({
      userEmail: req.user.email.toLowerCase().trim(),
    }).sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      issues,
    });

  } catch (error) {
    console.error("Error fetching Student issues:", error);

    return res.status(500).json({
      success: false,
      message: "Error fetching Student issues",
      error: error.message,
    });
  }
}

// Retuen issued mannual book
export async function returnBook(req, res) {
  try {
    const issue = await Issue.findById(req.params.id);
    if (!issue)
      return res.status(404).json({ message: "Issue Record Not Found" });

    if (issue.returnedOn)
      return res.status(400).json({
        message: "Book Already returned",
      });

    issue.returnedOn = getLocalIsoDate();
    res.status(200).json({
      success: true,
      message: "Book Returned Successfully!",
      issue,
    });
  } catch (error) {
    console.error("Error Rretruning  Manual Book:", error);
    res.status(500).json({
      message: "Error Rretruning  Manual Book",
      error: error.message,
    });
  }
}

// 5. Apply mannual Fine

export async function applyFine(req, res) {
  try {
    const fineAmount = Number(req.body.amount);
    if (Number.isNaN(fineAmount))
      return res.status(400).json({
        message: "Invalid Fine Amount",
      });

    const issue = await Issue.findById(req.params.id);
    if (!issue)
      return res.status(404).json({ message: "Issue Record Not Found" });

    issue.manualFine = fineAmount;

    if (fineAmount > 0) issue.fineCleared = false;
    await issue.save();

    res.status(200).json({
      success: true,
      message: "Manual fine applied successfully",
      issue,
    });
  } catch (error) {
    console.error("Error apply manual fine:", error);
    res.status(500).json({
      message: "Error apply manual fine",
      error: error.message,
    });
  }
}

// 6. Clear a manual fine

export async function clearFine(req, res) {
  try {
    const issue = await Issue.findById(req.params.id);
    if (!issue)
      return res.status(404).json({ message: "Issue Record Not Found" });

    Object.assign(issue, {
      manualFine: 0,
      fineCleared: true,
      clearedFineAmount: calculateFine(
        issue,
        issue.fineRate,
        issue.fineInterval,
      ),
    });
    await issue.save();

    res.status(200).json({
      success: true,
      message: "Fine Cleared Succussfully",
      issue,
    });
  } catch (error) {
    console.error("Error Clearing Manual fine:", error);
    res.status(500).json({
      message: "Error Clearing Manual fine",
      error: error.message,
    });
  }
}

// 7. Get active fine setting

export async function getFineSetting(req, res) {
  try {
    const settings =
      (await FineSetting.findOne({})) ||
      (await FineSetting.create({ amount: 10, interval: "day" }));

    res.status(200).json({ success: true, settings });
  } catch (error) {
    console.error("Error Fetchning the fine setting :", error);
    res.status(500).json({
      message: "Error Fetchning the fine setting ",
      error: error.message,
    });
  }
}

// Update the fine setting

export async function updateFineSettings(req, res) {
  try {
    const { amount, interval } = req.body;
    let settings = await FineSetting.findOne({});

    if (settings) {
      if (amount !== undefined) settings.amount = Number(amount);

      if (interval !== undefined) settings.interval = interval;

      await settings.save();
    } else {
      settings = await FineSetting.create({
        amount: Number(amount) || 10,
        interval: interval || "day",
      });
    }

    res.status(200).json({
      success: true,
      message: "Fine Setting Updated Succuussfully",
      settings,
    });
  } catch (error) {
    console.error("Error Updating the fine setting :", error);
    res.status(500).json({
      message: "Error Updating the fine setting",
      error: error.message,
    });
  }
}
