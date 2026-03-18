  // Simple localStorage-based report card app

const STORAGE_KEY = "aps_report_app";

const DEFAULT_CLASSES = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"];
const DEFAULT_SECTIONS = ["A", "B", "C"];

const DEFAULT_SUBJECTS = [
  "Hindi",
  "English",
  "Mathematics",
  "EVS/SST",
  "Sanskrit",
  "General Knowledge",
  "Science",
  "Hindi Poem",
  "English Poem",
  "Drawing",
];

const EXAM_MAX_MARKS = {
  quarterly: 40,
  "half-yearly": 60,
  annual: 100,
};

// --- Storage helpers ---

function loadAppState() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    return {
      users: [],
      sessions: {}, // sessionId -> { classes, sections, students, examRecords }
      lastSession: null,
      lastUser: null,
    };
  }
  try {
    return JSON.parse(raw);
  } catch {
    return {
      users: [],
      sessions: {},
      lastSession: null,
      lastUser: null,
    };
  }
}

function saveAppState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

let state = loadAppState();
let currentUser = null;
let currentSessionId = null;
let editingStudentId = null;

// --- DOM helpers ---

function $(id) {
  return document.getElementById(id);
}

function show(element) {
  element.classList.remove("hidden");
}

function hide(element) {
  element.classList.add("hidden");
}

function notify(msg) {
  alert(msg);
}

// --- Initialization ---

document.addEventListener("DOMContentLoaded", () => {
  initAuthUI();
  initSessionSelect();
  initNav();
  initStudentModal();
  initExamEntry();
  restoreLastUserSession();
});

// --- Auth ---

function initAuthUI() {
  const loginTabBtn = document.querySelector(
    '.tab-button[data-tab="login-tab"]'
  );
  const registerTabBtn = document.querySelector(
    '.tab-button[data-tab="register-tab"]'
  );
  const loginTab = $("login-tab");
  const registerTab = $("register-tab");

  loginTabBtn.addEventListener("click", () => {
    loginTabBtn.classList.add("active");
    registerTabBtn.classList.remove("active");
    loginTab.classList.add("active");
    registerTab.classList.remove("active");
  });

  registerTabBtn.addEventListener("click", () => {
    registerTabBtn.classList.add("active");
    loginTabBtn.classList.remove("active");
    registerTab.classList.add("active");
    loginTab.classList.remove("active");
  });

  $("register-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const username = $("register-username").value.trim();
    const password = $("register-password").value;
    const dob = $("register-dob").value;
    if (!username || !password || !dob) {
      notify("Please fill all registration fields.");
      return;
    }
    if (state.users.some((u) => u.username === username)) {
      notify("Username already exists.");
      return;
    }
    state.users.push({ username, password, dob });
    saveAppState();
    notify("User registered. Please login.");
    loginTabBtn.click();
  });

  $("login-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const username = $("login-username").value.trim();
    const password = $("login-password").value;
    const user = state.users.find(
      (u) => u.username === username && u.password === password
    );
    if (!user) {
      notify("Invalid username or password.");
      return;
    }
    currentUser = user;
    state.lastUser = user.username;
    saveAppState();
    onLoginSuccess();
  });

  $("forgot-password-btn").addEventListener("click", () => {
    show($("forgot-modal"));
  });

  $("forgot-cancel").addEventListener("click", () => {
    hide($("forgot-modal"));
  });

  $("forgot-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const username = $("forgot-username").value.trim();
    const dob = $("forgot-dob").value;
    const newPassword = $("forgot-new-password").value;
    const user = state.users.find(
      (u) => u.username === username && u.dob === dob
    );
    if (!user) {
      notify("User not found or DOB incorrect.");
      return;
    }
    user.password = newPassword;
    saveAppState();
    notify("Password changed. Please login.");
    hide($("forgot-modal"));
  });

  $("logout-btn").addEventListener("click", () => {
    currentUser = null;
    state.lastUser = null;
    saveAppState();
    $("login-username").value = "";
    $("login-password").value = "";
    showAuth();
  });
}

function onLoginSuccess() {
  $("current-user-label").textContent = `Logged in as: ${currentUser.username}`;
  hide($("auth-container"));
  show($("main-app"));
  refreshAllViews();
}

function showAuth() {
  show($("auth-container"));
  hide($("main-app"));
}

function restoreLastUserSession() {
  if (state.lastUser) {
    const user = state.users.find((u) => u.username === state.lastUser);
    if (user) {
      currentUser = user;
      onLoginSuccess();
    }
  }
}

// --- Sessions ---

function buildSessionList() {
  const sessions = [];
  let startYear = 2021;
  let endYear = 2040;
  for (let y = startYear; y <= endYear; y++) {
    const label = `${y}-${String(y + 1).slice(2)}`;
    sessions.push(label);
  }
  return sessions;
}

function initSessionSelect() {
  const sessions = buildSessionList();
  const select = $("session-select");
  select.innerHTML = "";
  sessions.forEach((s) => {
    const opt = document.createElement("option");
    opt.value = s;
    opt.textContent = s;
    select.appendChild(opt);
  });
  currentSessionId = state.lastSession || sessions[0];
  select.value = currentSessionId;
  if (!state.sessions[currentSessionId]) {
    state.sessions[currentSessionId] = createEmptySession();
    saveAppState();
  }

  select.addEventListener("change", () => {
    currentSessionId = select.value;
    if (!state.sessions[currentSessionId]) {
      state.sessions[currentSessionId] = createEmptySession();
    }
    state.lastSession = currentSessionId;
    saveAppState();
    // reset UI state so each session feels fresh
    if ($("student-search")) $("student-search").value = "";
    if ($("exam-student-search")) $("exam-student-search").value = "";
    if ($("single-report-card")) hide($("single-report-card"));
    if ($("exam-type-select")) $("exam-type-select").value = "quarterly";
    currentSubjects = DEFAULT_SUBJECTS.map((name) => ({
      name,
      max: EXAM_MAX_MARKS["quarterly"],
      marks: "",
    }));
    renderSubjectsTable();
    refreshAllViews();
  });
}

function createEmptySession() {
  return {
    classes: [...DEFAULT_CLASSES],
    sectionsByClass: DEFAULT_CLASSES.reduce((acc, c) => {
      acc[c] = [...DEFAULT_SECTIONS];
      return acc;
    }, {}),
    students: [], // array of {id, name, class, section, ...}
    examRecords: {}, // studentId -> examType -> { subjects: {name, max, marks}[], total, percentage, grade, result }
  };
}

// Make sure every class always has sections A, B, C in dropdowns
function normalizeSections(sess) {
  if (!sess.sectionsByClass) sess.sectionsByClass = {};
  sess.classes.forEach((cls) => {
    let list = sess.sectionsByClass[cls] || [];
    DEFAULT_SECTIONS.forEach((sec) => {
      if (!list.includes(sec)) {
        list.push(sec);
      }
    });
    sess.sectionsByClass[cls] = list;
  });
}

function currentSession() {
  if (!state.sessions[currentSessionId]) {
    state.sessions[currentSessionId] = createEmptySession();
  }
  const sess = state.sessions[currentSessionId];
  normalizeSections(sess);
  saveAppState();
  return sess;
}

// --- Navigation ---

function initNav() {
  const buttons = document.querySelectorAll(".nav-btn");
  const views = document.querySelectorAll(".view");
  buttons.forEach((btn) => {
    btn.addEventListener("click", () => {
      buttons.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      const viewId = btn.getAttribute("data-view");
      views.forEach((v) => v.classList.remove("active"));
      $(viewId).classList.add("active");
      if (viewId === "students-view") {
        renderStudentsTable();
      } else if (viewId === "exam-entry-view") {
        refreshExamStudentList();
      } else if (viewId === "class-tabulation-view") {
        renderTabulation();
      } else if (viewId === "all-report-cards-view") {
        renderAllReportCards();
      }
    });
  });
}

function refreshAllViews() {
  populateClassDropdowns();
  renderStudentsTable();
  refreshExamStudentList();
  renderTabulation();
  renderAllReportCards();
}

// --- Classes & dropdowns ---

function populateClassDropdowns() {
  const sess = currentSession();
  const classOptions = sess.classes;

  function fillSelect(selectId, withEmpty) {
    const sel = $(selectId);
    if (!sel) return;
    sel.innerHTML = "";
    if (withEmpty) {
      const opt = document.createElement("option");
      opt.value = "";
      opt.textContent = "All";
      sel.appendChild(opt);
    }
    classOptions.forEach((c) => {
      const opt = document.createElement("option");
      opt.value = c;
      opt.textContent = `Class ${c}`;
      sel.appendChild(opt);
    });
  }

  fillSelect("filter-class", true);
  fillSelect("exam-class-select", false);
  fillSelect("tabulation-class-select", false);
  fillSelect("manage-class-select", false);
  fillSelect("student-class", false);

  updateSectionDropdown("filter-class", "filter-section", true);
  updateSectionDropdown("exam-class-select", "exam-section-select", false);
  updateSectionDropdown(
    "tabulation-class-select",
    "tabulation-section-select",
    false
  );

  $("filter-class").addEventListener("change", () => {
    updateSectionDropdown("filter-class", "filter-section", true);
    renderStudentsTable();
  });
  $("filter-section").addEventListener("change", renderStudentsTable);

  $("exam-class-select").addEventListener("change", () => {
    updateSectionDropdown("exam-class-select", "exam-section-select", false);
    refreshExamStudentList();
  });
  $("exam-section-select").addEventListener("change", refreshExamStudentList);

  $("tabulation-class-select").addEventListener("change", () => {
    updateSectionDropdown(
      "tabulation-class-select",
      "tabulation-section-select",
      false
    );
    renderTabulation();
  });
  $("tabulation-section-select").addEventListener("change", renderTabulation);

  $("tabulation-exam-type").addEventListener("change", renderTabulation);
}

function updateSectionDropdown(classSelectId, sectionSelectId, allowAll) {
  const sess = currentSession();
  const classVal = $(classSelectId).value;
  const secSel = $(sectionSelectId);
  secSel.innerHTML = "";
  if (!classVal) {
    if (allowAll) {
      const opt = document.createElement("option");
      opt.value = "";
      opt.textContent = "All";
      secSel.appendChild(opt);
    }
    return;
  }
  const sections = sess.sectionsByClass[classVal] || [];
  if (allowAll) {
    const allOpt = document.createElement("option");
    allOpt.value = "";
    allOpt.textContent = "All Sections";
    secSel.appendChild(allOpt);
  }
  sections.forEach((s) => {
    const opt = document.createElement("option");
    opt.value = s;
    opt.textContent = `Section ${s}`;
    secSel.appendChild(opt);
  });
}

// --- Student modal & CRUD ---

function initStudentModal() {
  // keep section options in sync with selected class
  function populateStudentSectionOptions(classValue) {
    const sess = currentSession();
    const select = $("student-section");
    select.innerHTML = "";
    if (!classValue) return;
    const sections = sess.sectionsByClass[classValue] || DEFAULT_SECTIONS;
    sections.forEach((sec) => {
      const opt = document.createElement("option");
      opt.value = sec;
      opt.textContent = `Section ${sec}`;
      select.appendChild(opt);
    });
  }

  $("student-class").addEventListener("change", () => {
    const cls = $("student-class").value;
    populateStudentSectionOptions(cls);
  });

  $("add-student-btn").addEventListener("click", () => {
    editingStudentId = null;
    $("student-modal-title").textContent = "Add Student";
    $("student-form").reset();
    const sess = currentSession();
    const defaultClass = sess.classes[0];
    if (defaultClass) {
      $("student-class").value = defaultClass;
      populateStudentSectionOptions(defaultClass);
    }
    show($("student-modal"));
  });

  $("student-cancel").addEventListener("click", () => {
    hide($("student-modal"));
  });

  $("student-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const name = $("student-name").value.trim();
    const cls = $("student-class").value;
    const section = $("student-section").value.trim();
    if (!name || !cls || !section) {
      notify("Student name, class, and section are required.");
      return;
    }
    const studentData = {
      name,
      class: cls,
      section,
      srNo: $("student-srno").value.trim() || "",
      dob: $("student-dob").value || "",
      pen: $("student-pen").value.trim() || "",
      father: $("student-father").value.trim() || "",
      mother: $("student-mother").value.trim() || "",
      totalDays: $("student-total-days").value.trim() || "",
      presentDays: $("student-present-days").value.trim() || "",
      absentDays: $("student-absent-days").value.trim() || "",
    };
    const sess = currentSession();
    if (editingStudentId) {
      const idx = sess.students.findIndex((s) => s.id === editingStudentId);
      if (idx >= 0) {
        sess.students[idx] = { ...sess.students[idx], ...studentData };
      }
    } else {
      const id = "stu_" + Date.now() + "_" + Math.random().toString(36).slice(2);
      sess.students.push({ id, ...studentData });
    }
    saveAppState();
    hide($("student-modal"));
    renderStudentsTable();
    refreshExamStudentList();
    renderAllReportCards();
  });

  $("student-search").addEventListener("input", renderStudentsTable);
}

function renderStudentsTable() {
  const sess = currentSession();
  const tbody = $("students-table").querySelector("tbody");
  tbody.innerHTML = "";
  const filterClass = $("filter-class").value;
  const filterSection = $("filter-section").value;
  const search = $("student-search").value.trim().toLowerCase();

  sess.students
    .filter((s) => (filterClass ? s.class === filterClass : true))
    .filter((s) => (filterSection ? s.section === filterSection : true))
    .filter((s) => {
      if (!search) return true;
      const haystack = `${s.name} ${s.srNo}`.toLowerCase();
      return haystack.includes(search);
    })
    .forEach((s) => {
      const row = document.createElement("tr");
      const record = computeOverallRecord(sess, s.id);
      row.innerHTML = `
        <td>${s.srNo || "-"}</td>
        <td>${s.name}</td>
        <td>${s.class}</td>
        <td>${s.section}</td>
        <td>${record ? record.percentage.toFixed(2) + "%" : "-"}</td>
        <td>${record ? record.result : "-"}</td>
        <td class="no-print">
          <button class="btn btn-xs edit-student">Edit</button>
          <button class="btn btn-xs delete-student">Delete</button>
          <button class="btn btn-xs report-student">Report</button>
        </td>
      `;
      row.querySelector(".edit-student").addEventListener("click", () => {
        editingStudentId = s.id;
        $("student-modal-title").textContent = "Edit Student";
        $("student-name").value = s.name;
        $("student-class").value = s.class;
        // update section options based on student's class then set value
        const sessInner = currentSession();
        const sections =
          sessInner.sectionsByClass[s.class] || DEFAULT_SECTIONS;
        const sectionSelect = $("student-section");
        sectionSelect.innerHTML = "";
        sections.forEach((sec) => {
          const opt = document.createElement("option");
          opt.value = sec;
          opt.textContent = `Section ${sec}`;
          sectionSelect.appendChild(opt);
        });
        sectionSelect.value = s.section;
        $("student-srno").value = s.srNo || "";
        $("student-dob").value = s.dob || "";
        $("student-pen").value = s.pen || "";
        $("student-father").value = s.father || "";
        $("student-mother").value = s.mother || "";
        $("student-total-days").value = s.totalDays || "";
        $("student-present-days").value = s.presentDays || "";
        $("student-absent-days").value = s.absentDays || "";
        show($("student-modal"));
      });
      row.querySelector(".delete-student").addEventListener("click", () => {
        if (!confirm("Delete this student and all related exam records?")) {
          return;
        }
        const idx = sess.students.findIndex((st) => st.id === s.id);
        if (idx >= 0) sess.students.splice(idx, 1);
        delete sess.examRecords[s.id];
        saveAppState();
        renderStudentsTable();
        refreshExamStudentList();
        renderAllReportCards();
      });
      row.querySelector(".report-student").addEventListener("click", () => {
        generateSingleStudentReport(s.id);
        document
          .querySelector('.nav-btn[data-view="exam-entry-view"]')
          .click();
      });
      tbody.appendChild(row);
    });
}

// --- Exam Entry ---

let currentSubjects = [];

function initExamEntry() {
  // initialize default subjects
  currentSubjects = DEFAULT_SUBJECTS.map((name) => ({
    name,
    max: EXAM_MAX_MARKS["annual"], // will be recalculated per exam type
    marks: "",
  }));
  renderSubjectsTable();

  $("exam-student-search").addEventListener("input", refreshExamStudentList);
  $("exam-type-select").addEventListener("change", () => {
    adjustSubjectMaxMarks();
    renderSubjectsTable();
  });

  $("add-subject-btn").addEventListener("click", () => {
    const name = prompt("Enter new subject name:");
    if (!name) return;
    const max = EXAM_MAX_MARKS[$("exam-type-select").value];
    currentSubjects.push({ name: name.trim(), max, marks: "" });
    renderSubjectsTable();
  });

  $("save-marks-btn").addEventListener("click", () => {
    const sess = currentSession();
    const studentId = $("exam-student-select").value;
    const examType = $("exam-type-select").value;
    if (!studentId) {
      notify("Please choose a student.");
      return;
    }
    const subjects = collectSubjectMarks();
    if (!subjects.length) {
      notify("No subjects to save.");
      return;
    }
    const totalMax = subjects.reduce((sum, s) => sum + s.max, 0);
    const totalMarks = subjects.reduce(
      (sum, s) => sum + (Number(s.marks) || 0),
      0
    );
    const percentage = (totalMarks / totalMax) * 100;
    const grade = calculateGrade(percentage);
    const result = percentage >= 33 ? "Pass" : "Fail";

    if (!sess.examRecords[studentId]) {
      sess.examRecords[studentId] = {};
    }
    sess.examRecords[studentId][examType] = {
      subjects,
      totalMax,
      totalMarks,
      percentage,
      grade,
      result,
    };
    saveAppState();
    notify("Marks saved.");
    renderStudentsTable();
    renderAllReportCards();
  });

  $("generate-report-btn").addEventListener("click", () => {
    const studentId = $("exam-student-select").value;
    if (!studentId) {
      notify("Please choose a student.");
      return;
    }
    generateSingleStudentReport(studentId);
    window.print();
  });
}

function adjustSubjectMaxMarks() {
  const max = EXAM_MAX_MARKS[$("exam-type-select").value];
  currentSubjects = currentSubjects.map((s) => ({
    ...s,
    max,
  }));
}

function renderSubjectsTable() {
  const tbody = $("subjects-table").querySelector("tbody");
  tbody.innerHTML = "";
  currentSubjects.forEach((s, index) => {
    const row = document.createElement("tr");
    row.innerHTML = `
      <td><input type="text" value="${s.name}" data-subject-name="${index}" /></td>
      <td><input type="number" min="0" value="${s.max}" data-subject-max="${index}" /></td>
      <td><input type="number" min="0" value="${s.marks}" data-subject-marks="${index}" /></td>
      <td class="no-print">
        <button class="btn btn-xs delete-subject">Delete</button>
      </td>
    `;
    row.querySelector(".delete-subject").addEventListener("click", () => {
      currentSubjects.splice(index, 1);
      renderSubjectsTable();
    });
    tbody.appendChild(row);
  });
}

function collectSubjectMarks() {
  const nameInputs = document.querySelectorAll("[data-subject-name]");
  const maxInputs = document.querySelectorAll("[data-subject-max]");
  const markInputs = document.querySelectorAll("[data-subject-marks]");
  const subjects = [];
  nameInputs.forEach((input, idx) => {
    const name = input.value.trim();
    const max = Number(maxInputs[idx].value) || 0;
    const marks = Number(markInputs[idx].value) || 0;
    if (!name) return;
    subjects.push({ name, max, marks });
  });
  return subjects;
}

function refreshExamStudentList() {
  const sess = currentSession();
  const cls = $("exam-class-select").value;
  const sec = $("exam-section-select").value;
  const search = $("exam-student-search").value.trim().toLowerCase();
  const sel = $("exam-student-select");
  sel.innerHTML = "";
  const students = sess.students
    .filter((s) => (cls ? s.class === cls : true))
    .filter((s) => (sec ? s.section === sec : true))
    .filter((s) =>
      search ? s.name.toLowerCase().includes(search) : true
    );

  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = students.length
    ? "Choose student"
    : "No students";
  sel.appendChild(placeholder);

  students.forEach((s) => {
    const opt = document.createElement("option");
    opt.value = s.id;
    opt.textContent = `${s.name} (Class ${s.class} - Section ${s.section})`;
    sel.appendChild(opt);
  });
}

// --- Grade / Result ---

function calculateGrade(percentage) {
  if (percentage >= 90) return "A+";
  if (percentage >= 80) return "A";
  if (percentage >= 70) return "B+";
  if (percentage >= 60) return "B";
  if (percentage >= 50) return "C";
  if (percentage >= 40) return "D";
  return "E";
}

function computeOverallRecord(sess, studentId) {
  const rec = sess.examRecords[studentId];
  if (!rec) return null;
  let totalMax = 0;
  let totalMarks = 0;
  Object.values(rec).forEach((exam) => {
    totalMax += exam.totalMax;
    totalMarks += exam.totalMarks;
  });
  if (!totalMax) return null;
  const percentage = (totalMarks / totalMax) * 100;
  return {
    percentage,
    grade: calculateGrade(percentage),
    result: percentage >= 33 ? "Pass" : "Fail",
  };
}

// --- Report Cards ---

function generateSingleStudentReport(studentId) {
  const sess = currentSession();
  const student = sess.students.find((s) => s.id === studentId);
  if (!student) return;
  const exams = sess.examRecords[studentId] || {};

  const container = $("single-report-card");
  container.innerHTML = buildReportCardHTML(student, exams);
  show(container);
}

function buildReportCardHTML(student, exams) {
  const sessionName = currentSessionId;

  // gather all subjects across exams
  const subjectSet = new Set();
  ["quarterly", "half-yearly", "annual"].forEach((type) => {
    const exam = exams[type];
    if (exam && exam.subjects) {
      exam.subjects.forEach((s) => subjectSet.add(s.name));
    }
  });
  const subjects = Array.from(subjectSet);

  let rowsHtml = "";
  let grandTotalMax = 0;
  let grandTotalMarks = 0;

  subjects.forEach((subj) => {
    const q = exams.quarterly?.subjects.find((s) => s.name === subj);
    const h = exams["half-yearly"]?.subjects.find((s) => s.name === subj);
    const a = exams.annual?.subjects.find((s) => s.name === subj);

    const maxQ = q?.max || EXAM_MAX_MARKS.quarterly;
    const maxH = h?.max || EXAM_MAX_MARKS["half-yearly"];
    const maxA = a?.max || EXAM_MAX_MARKS.annual;

    const marksQ = q?.marks ?? "";
    const marksH = h?.marks ?? "";
    const marksA = a?.marks ?? "";

    const totalMaxSub = maxQ + maxH + maxA;
    const totalMarksSub =
      (typeof marksQ === "number" ? marksQ : Number(marksQ) || 0) +
      (typeof marksH === "number" ? marksH : Number(marksH) || 0) +
      (typeof marksA === "number" ? marksA : Number(marksA) || 0);

    grandTotalMax += totalMaxSub;
    grandTotalMarks += totalMarksSub;

    rowsHtml += `
      <tr>
        <td>${subj}</td>
        <td>${marksQ || "-"}</td>
        <td>${maxQ}</td>
        <td>${marksH || "-"}</td>
        <td>${maxH}</td>
        <td>${marksA || "-"}</td>
        <td>${maxA}</td>
        <td>${totalMarksSub}</td>
        <td>${totalMaxSub}</td>
      </tr>
    `;
  });

  const percentage = grandTotalMax
    ? (grandTotalMarks / grandTotalMax) * 100
    : 0;
  const grade = calculateGrade(percentage);
  const result = percentage >= 33 ? "Pass" : "Fail";

  // Attendance text (optional)
  const totalDays = student.totalDays || "";
  const presentDays = student.presentDays || "";
  const absentDays = student.absentDays || "";
  let attendanceHtml = "";
  if (totalDays || presentDays || absentDays) {
    const parts = [];
    if (presentDays && totalDays) {
      parts.push(`Present: ${presentDays} / ${totalDays}`);
    } else if (presentDays) {
      parts.push(`Present: ${presentDays}`);
    }
    if (absentDays) {
      parts.push(`Absent: ${absentDays}`);
    }
    if (totalDays && presentDays) {
      const attPerc =
        (Number(presentDays) / Number(totalDays)) * 100;
      if (!Number.isNaN(attPerc)) {
        parts.push(`Attendance: ${attPerc.toFixed(2)}%`);
      }
    }
    attendanceHtml = `<p><strong>Attendance:</strong> ${parts.join(
      " | "
    )}</p>`;
  }

  return `
    <div class="report-card">
      <div class="report-card-header">
        <div class="report-card-header-top">
          <div class="report-card-header-text">
            <h2>ASCENT PUBLIC SCHOOL</h2>
            <p>Surya Enclave, MZN | UDISE No.: 09020103236</p>
            <p>Mobile: 8218551646 | Email: ashutoshvyas84@gmail.com</p>
            <p>(A Government Recognized Institution)</p>
            <p>English Medium Co-Educational Academy</p>
            <p><strong>Session:</strong> ${sessionName}</p>
          </div>
          <div class="report-card-header-logo-wrap">
            <img
              src="https://i.postimg.cc/1n6Dgmx5/ascent-logo.png"
              alt="School Logo"
              class="report-card-logo"
            />
          </div>
        </div>
        <h3>Report Card</h3>
      </div>
      <div class="report-card-details">
        <p><strong>Student Name:</strong> ${student.name}</p>
        <p><strong>Class & Section:</strong> Class ${student.class} - Section ${
    student.section
  }</p>
        <p><strong>SR No.:</strong> ${student.srNo || "-"}</p>
        <p><strong>Date of Birth:</strong> ${student.dob || "-"}</p>
        <p><strong>Father's Name:</strong> ${student.father || "-"}</p>
        <p><strong>Mother's Name:</strong> ${student.mother || "-"}</p>
        <p><strong>PEN No.:</strong> ${student.pen || "-"}</p>
        ${attendanceHtml}
      </div>
      <table>
        <thead>
          <tr>
            <th rowspan="2">Subject</th>
            <th colspan="2">Quarterly (40)</th>
            <th colspan="2">Half Yearly (60)</th>
            <th colspan="2">Annual (100)</th>
            <th colspan="2">Total</th>
          </tr>
          <tr>
            <th>Marks</th><th>Max</th>
            <th>Marks</th><th>Max</th>
            <th>Marks</th><th>Max</th>
            <th>Marks</th><th>Max</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
          <tr>
            <th colspan="7">Grand Total</th>
            <th>${grandTotalMarks}</th>
            <th>${grandTotalMax}</th>
          </tr>
        </tbody>
      </table>
      <p><strong>Percentage:</strong> ${percentage.toFixed(
        2
      )}% &nbsp; <strong>Grade:</strong> ${grade} &nbsp; <strong>Result:</strong> ${result}</p>
      <div class="sign-row">
        <div class="sign-block">
          <div>___________________</div>
          <div>Class Teacher</div>
        </div>
        <div class="sign-block">
          <div>___________________</div>
          <div>Principal</div>
        </div>
        <div class="sign-block">
          <div>___________________</div>
          <div>Parent</div>
        </div>
        <div class="sign-block">
          <div>___________________</div>
          <div>School Seal</div>
        </div>
      </div>
    </div>
  `;
}

function renderAllReportCards() {
  const sess = currentSession();
  const container = $("all-report-cards-container");
  if (!container) return;
  container.innerHTML = "";
  sess.students.forEach((student) => {
    const exams = sess.examRecords[student.id] || {};
    const cardHtml = buildReportCardHTML(student, exams);
    const wrapper = document.createElement("div");
    wrapper.innerHTML = cardHtml;
    container.appendChild(wrapper.firstElementChild);
  });

  const printAllBtn = $("print-all-btn");
  if (printAllBtn) {
    printAllBtn.onclick = () => {
      window.print();
    };
  }
}

// --- Class Tabulation ---

function renderTabulation() {
  const sess = currentSession();
  const cls = $("tabulation-class-select").value;
  const sec = $("tabulation-section-select").value;
  const examType = $("tabulation-exam-type").value;
  const headerRow = $("tabulation-header-row");
  const tbody = $("tabulation-table").querySelector("tbody");
  tbody.innerHTML = "";

  if (!cls) {
    headerRow.innerHTML = "";
    return;
  }

  // collect subjects for the exam type
  const subjectSet = new Set();
  sess.students
    .filter((s) => s.class === cls)
    .filter((s) => (sec ? s.section === sec : true))
    .forEach((s) => {
      const exam = sess.examRecords[s.id]?.[examType];
      if (exam && exam.subjects) {
        exam.subjects.forEach((sub) => subjectSet.add(sub.name));
      }
    });
  const subjects = Array.from(subjectSet);

  let headerHtml = "<th>SR No.</th><th>Student Name</th>";
  subjects.forEach((sub) => {
    headerHtml += `<th>${sub}</th>`;
  });
  headerHtml += "<th>Total</th><th>Percentage</th><th>Result</th>";
  headerRow.innerHTML = headerHtml;

  sess.students
    .filter((s) => s.class === cls)
    .filter((s) => (sec ? s.section === sec : true))
    .forEach((s) => {
      const exam = sess.examRecords[s.id]?.[examType];
      const row = document.createElement("tr");
      let rowHtml = `<td>${s.srNo || "-"}</td><td>${s.name}</td>`;
      let total = 0;
      subjects.forEach((sub) => {
        const subjRec = exam?.subjects.find((x) => x.name === sub);
        const marks = subjRec?.marks ?? "";
        rowHtml += `<td>${marks}</td>`;
        total += typeof marks === "number" ? marks : Number(marks) || 0;
      });
      const maxTotal = subjects.length * EXAM_MAX_MARKS[examType];
      const perc = maxTotal ? (total / maxTotal) * 100 : 0;
      const result = perc >= 33 ? "Pass" : "Fail";
      rowHtml += `<td>${total}</td><td>${perc.toFixed(
        2
      )}%</td><td>${result}</td>`;
      row.innerHTML = rowHtml;
      tbody.appendChild(row);
    });
}


 

