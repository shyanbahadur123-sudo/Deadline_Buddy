// Storage keys and allowed values
const ASSIGNMENTS_KEY = "deadlineBuddy_assignments";
const SUBJECTS_KEY = "deadlineBuddy_subjects";
const PRIORITIES = ["Low", "Medium", "High"];
const STATUSES = ["Pending", "In Progress", "Completed"];
const STATUS_PAGES = {
  pending: "Pending",
  "in-progress": "In Progress",
  completed: "Completed",
  overdue: "Overdue"
};

let assignments = [];
let subjects = [];
let currentPage = "dashboard";
let editingId = null;
let notifyTimer;

const $ = id => document.getElementById(id);

// Escape text so user input is always safe inside HTML
function esc(text) {
  const div = document.createElement("div");
  div.textContent = text ?? "";
  return div.innerHTML
    .replaceAll('"', "&" + "quot;")
    .replaceAll("'", "&" + "#39;");
}

// --------------------------------------------------
// 1. LOCAL STORAGE & NOTIFICATIONS
// --------------------------------------------------
function loadData(key) {
  try {
    const data = JSON.parse(localStorage.getItem(key));
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function saveData(key, data) {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch {
    showNotification("Could not save data. Check browser storage.", "error");
  }
}

function showNotification(message, type = "info") {
  const banner = $("statusMessage");
  banner.textContent = message;
  banner.className = `status-banner ${type}`;
  clearTimeout(notifyTimer);
  notifyTimer = setTimeout(() => banner.classList.add("hidden"), 4000);
}

// --------------------------------------------------
// 2. DATE HELPERS
// --------------------------------------------------
function todayString() {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

function parseDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d ? date : null;
}

function formatDate(value) {
  const date = parseDate(value);
  return date ? date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : value;
}

function getDeadline(item) {
  if (item.status === "Completed") return { label: "Completed", className: "badge-completed", overdue: false };
  const due = parseDate(item.dueDate);
  if (!due) return { label: "Invalid Date", className: "badge-later", overdue: false };

  const diff = Math.round((due - parseDate(todayString())) / 86400000);
  if (diff < 0) return { label: "Overdue", className: "badge-overdue", overdue: true };
  if (diff === 0) return { label: "Due Today", className: "badge-today", overdue: false };
  if (diff === 1) return { label: "Due Tomorrow", className: "badge-tomorrow", overdue: false };
  if (diff <= 7) return { label: "Upcoming", className: "badge-upcoming", overdue: false };
  return { label: "Later", className: "badge-later", overdue: false };
}

// --------------------------------------------------
// 3. FORM VALIDATION & ASSIGNMENT CRUD
// --------------------------------------------------
function showError(id, message) {
  const el = $(id);
  el.textContent = message;
  el.classList.remove("hidden");
}

function clearFormErrors() {
  ["titleError", "subjectFieldError", "dueDateError", "priorityError", "statusError", "descriptionError"]
    .forEach(id => { $(id).textContent = ""; $(id).classList.add("hidden"); });
}

function getFormData() {
  return {
    title: $("assignmentTitle").value.trim(),
    subject: $("assignmentSubject").value,
    dueDate: $("assignmentDueDate").value,
    priority: $("assignmentPriority").value,
    status: $("assignmentStatus").value,
    description: $("assignmentDescription").value.trim()
  };
}

function validateForm(data) {
  clearFormErrors();
  let ok = true;

  if (!data.title) { showError("titleError", "Please enter an assignment title."); ok = false; }
  else if (data.title.length > 100) { showError("titleError", "Title cannot exceed 100 characters."); ok = false; }
  if (!subjects.includes(data.subject)) { showError("subjectFieldError", "Please select a valid subject."); ok = false; }
  if (!parseDate(data.dueDate)) { showError("dueDateError", "Please select a valid due date."); ok = false; }
  if (!PRIORITIES.includes(data.priority)) { showError("priorityError", "Please select a valid priority."); ok = false; }
  if (!STATUSES.includes(data.status)) { showError("statusError", "Please select a valid status."); ok = false; }
  if (data.description.length > 500) { showError("descriptionError", "Description cannot exceed 500 characters."); ok = false; }

  return ok;
}

function saveAssignmentForm(event) {
  event.preventDefault();
  const data = getFormData();
  if (!validateForm(data)) return;

  if (editingId === null) {
    assignments.push({ id: Date.now(), ...data, createdAt: todayString(), updatedAt: todayString() });
    showNotification("Assignment added successfully.", "success");
  } else {
    const item = assignments.find(a => a.id === editingId);
    if (!item) return showNotification("Assignment not found.", "error");
    Object.assign(item, data, { updatedAt: todayString() });
    showNotification("Assignment updated successfully.", "success");
  }

  saveData(ASSIGNMENTS_KEY, assignments);
  closeModal();
  refreshAllViews();
}

function deleteAssignment(id) {
  const item = assignments.find(a => a.id === id);
  if (!item || !confirm(`Delete "${item.title}"?`)) return;
  assignments = assignments.filter(a => a.id !== id);
  saveData(ASSIGNMENTS_KEY, assignments);
  refreshAllViews();
  showNotification("Assignment deleted.", "info");
}

function changeStatus(id, newStatus) {
  const item = assignments.find(a => a.id === id);
  if (!item || !STATUSES.includes(newStatus)) return;
  item.status = newStatus;
  item.updatedAt = todayString();
  saveData(ASSIGNMENTS_KEY, assignments);
  refreshAllViews();
  showNotification("Assignment status updated.", "success");
}

// --------------------------------------------------
// 4. SUBJECTS MANAGEMENT
// --------------------------------------------------
function addSubject(name, errorId = "subjectError") {
  const clean = name.trim();
  $(errorId).textContent = "";
  $(errorId).classList.add("hidden");

  if (!clean) { showError(errorId, "Please enter a subject name."); return false; }
  if (clean.length > 60) { showError(errorId, "Subject name cannot exceed 60 characters."); return false; }
  if (subjects.some(s => s.toLowerCase() === clean.toLowerCase())) {
    showError(errorId, "This subject already exists.");
    return false;
  }

  subjects.push(clean);
  subjects.sort((a, b) => a.localeCompare(b));
  saveData(SUBJECTS_KEY, subjects);
  refreshAllViews();
  showNotification("Subject added successfully.", "success");
  return true;
}

function deleteSubject(name) {
  if (assignments.some(a => a.subject === name)) {
    return showNotification("This subject is being used by an assignment.", "error");
  }
  if (!confirm(`Delete subject "${name}"?`)) return;
  subjects = subjects.filter(s => s !== name);
  saveData(SUBJECTS_KEY, subjects);
  refreshAllViews();
  showNotification("Subject deleted.", "info");
}

function populateSubjectDropdowns() {
  const filter = $("subjectFilter");
  const select = $("assignmentSubject");
  const prevFilter = filter.value;
  const prevSelect = select.value;

  filter.innerHTML = '<option value="All">All</option>';
  select.innerHTML = '<option value="">Select a subject...</option>';

  subjects.forEach(sub => {
    filter.add(new Option(sub, sub));
    select.add(new Option(sub, sub));
  });

  filter.value = subjects.includes(prevFilter) ? prevFilter : "All";
  select.value = subjects.includes(prevSelect) ? prevSelect : "";
}

function renderSubjects() {
  const list = $("subjectsList");
  $("subjectsTotalCount").textContent = `${subjects.length} ${subjects.length === 1 ? "subject" : "subjects"}`;

  if (!subjects.length) {
    list.innerHTML = `<div class="empty-state">
      <p class="empty-state-title">No subjects yet</p>
      <p class="empty-state-text">Add your first subject to get started.</p>
    </div>`;
    return;
  }

  list.innerHTML = subjects.map(sub => {
    const count = assignments.filter(a => a.subject === sub).length;
    return `<div class="subject-item">
      <div>
        <div class="subject-item-name">${esc(sub)}</div>
        <div class="subject-item-count">${count} ${count === 1 ? "assignment" : "assignments"}</div>
      </div>
      <div class="subject-item-actions">
        <button type="button" class="btn btn-secondary btn-sm view-subject-btn" data-subject="${esc(sub)}">View Assignments</button>
        <button type="button" class="btn-action-delete delete-subject-btn" data-subject="${esc(sub)}" ${count > 0 ? 'disabled title="Subject is in use"' : ""}>Delete</button>
      </div>
    </div>`;
  }).join("");
}

// --------------------------------------------------
// 5. FILTER, SORT & RENDER ASSIGNMENTS
// --------------------------------------------------
function getFilteredAssignments() {
  const search = $("searchInput").value.trim().toLowerCase();
  const status = $("statusFilter").value;
  const priority = $("priorityFilter").value;
  const subject = $("subjectFilter").value;
  const sort = $("sortSelect").value;
  const order = { High: 1, Medium: 2, Low: 3 };

  return assignments
    .filter(item => {
      const text = `${item.title} ${item.subject} ${item.description || ""}`.toLowerCase();
      const matchStatus = status === "All" || (status === "Overdue" ? getDeadline(item).overdue : item.status === status);
      return text.includes(search) && matchStatus &&
        (priority === "All" || item.priority === priority) &&
        (subject === "All" || item.subject === subject);
    })
    .sort((a, b) => {
      if (sort === "latest") return b.dueDate.localeCompare(a.dueDate);
      if (sort === "priority") return order[a.priority] - order[b.priority] || a.dueDate.localeCompare(b.dueDate);
      if (sort === "alphabetical") return a.title.localeCompare(b.title);
      if (sort === "recent") return b.id - a.id;
      return a.dueDate.localeCompare(b.dueDate);
    });
}

function resetFilters() {
  $("searchInput").value = "";
  $("priorityFilter").value = "All";
  $("subjectFilter").value = "All";
  $("sortSelect").value = "earliest";
  $("statusFilter").value = STATUS_PAGES[currentPage] || "All";
  renderAssignments();
}

function renderAssignments() {
  const list = getFilteredAssignments();
  const table = $("assignmentsTable");
  const body = $("assignmentsTableBody");
  const empty = $("assignmentsEmptyState");

  $("assignmentsResultCount").textContent = `${list.length} ${list.length === 1 ? "assignment" : "assignments"}`;

  if (!list.length) {
    table.classList.add("hidden");
    empty.classList.remove("hidden");
    empty.innerHTML = assignments.length === 0
      ? `<p class="empty-state-title">No assignments yet</p>
         <p class="empty-state-text">Add your first assignment to start tracking deadlines.</p>
         <button type="button" class="btn btn-primary" id="emptyAddBtn">Add Assignment</button>`
      : `<p class="empty-state-title">No matching assignments</p>
         <p class="empty-state-text">Try changing your search or filters.</p>
         <button type="button" class="btn btn-secondary" id="emptyResetBtn">Reset Filters</button>`;
    return;
  }

  table.classList.remove("hidden");
  empty.classList.add("hidden");

  body.innerHTML = list.map(item => {
    const dl = getDeadline(item);
    const options = STATUSES.map(s => `<option value="${s}" ${s === item.status ? "selected" : ""}>${s}</option>`).join("");
    return `<tr>
      <td data-label="Assignment">
        <div class="assignment-title-text ${item.status === "Completed" ? "is-completed" : ""}">${esc(item.title)}</div>
        ${item.description ? `<div class="assignment-desc-text">${esc(item.description)}</div>` : ""}
      </td>
      <td data-label="Subject"><span class="subject-pill">${esc(item.subject)}</span></td>
      <td data-label="Due Date">${esc(formatDate(item.dueDate))}</td>
      <td data-label="Deadline"><span class="badge ${dl.className}">${dl.label}</span></td>
      <td data-label="Priority"><span class="badge priority-${item.priority.toLowerCase()}">${item.priority}</span></td>
      <td data-label="Status">
        <select class="status-select-inline" data-id="${item.id}" aria-label="Status for ${esc(item.title)}">${options}</select>
      </td>
      <td data-label="Actions" class="row-actions">
        <button type="button" class="btn-action-edit" data-id="${item.id}">Edit</button>
        <button type="button" class="btn-action-delete" data-id="${item.id}">Delete</button>
      </td>
    </tr>`;
  }).join("");
}

// --------------------------------------------------
// 6. DASHBOARD, MODAL & NAVIGATION
// --------------------------------------------------
function renderCompactList(containerId, items, emptyText) {
  const box = $(containerId);
  if (!items.length) { box.textContent = emptyText; return; }
  box.innerHTML = items.map(item => {
    const dl = getDeadline(item);
    return `<div class="compact-item">
      <div class="compact-item-main">
        <div class="compact-item-title">${esc(item.title)}</div>
        <div class="compact-item-meta">${esc(item.subject)} · Due ${esc(formatDate(item.dueDate))}</div>
      </div>
      <span class="badge ${dl.className}">${dl.label}</span>
    </div>`;
  }).join("");
}

function updateDashboard() {
  const total = assignments.length;
  const pending = assignments.filter(a => a.status === "Pending").length;
  const progress = assignments.filter(a => a.status === "In Progress").length;
  const completed = assignments.filter(a => a.status === "Completed").length;
  const overdue = assignments.filter(a => getDeadline(a).overdue).length;
  const pct = total ? Math.round((completed / total) * 100) : 0;

  const counts = {
    statTotal: total, statPending: pending, statInProgress: progress, statCompleted: completed, statOverdue: overdue,
    navCountAll: total, navCountPending: pending, navCountInProgress: progress, navCountCompleted: completed,
    navCountOverdue: overdue, navCountSubjects: subjects.length, completionPercentage: `${pct}%`
  };
  Object.entries(counts).forEach(([id, val]) => { $(id).textContent = val; });

  $("progressDetailText").textContent = `${completed} of ${total} ${total === 1 ? "assignment" : "assignments"} completed`;
  $("progressBarFill").style.width = `${pct}%`;
  $("progressBarTrack").setAttribute("aria-valuenow", pct);

  const active = pending + progress;
  $("dashboardSummaryText").textContent = !total
    ? "You have no assignments yet. Add your first assignment to get started."
    : overdue > 0
      ? `You have ${overdue} overdue ${overdue === 1 ? "assignment" : "assignments"} and ${active} active ${active === 1 ? "task" : "tasks"}.`
      : completed === total
        ? "All your assignments are completed. Great work!"
        : `You have ${active} active ${active === 1 ? "assignment" : "assignments"} remaining.`;

  const upcoming = assignments.filter(a => a.status !== "Completed").sort((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(0, 5);
  const recent = [...assignments].sort((a, b) => b.id - a.id).slice(0, 5);
  renderCompactList("upcomingDeadlinesList", upcoming, "No upcoming deadlines.");
  renderCompactList("recentlyAddedList", recent, "Your recent assignments will appear here.");
}

function openModal(id = null) {
  clearFormErrors();
  populateSubjectDropdowns();
  $("inlineSubjectBox").classList.add("hidden");
  $("inlineSubjectInput").value = "";
  $("assignmentForm").reset();
  editingId = id;

  if (id === null) {
    $("modalTitle").textContent = "Add Assignment";
    $("saveAssignmentBtn").textContent = "Save Assignment";
    $("assignmentDueDate").value = todayString();
    $("assignmentPriority").value = "Medium";
    $("assignmentStatus").value = "Pending";
    $("descriptionCharCount").textContent = "0 / 500";
  } else {
    const item = assignments.find(a => a.id === id);
    if (!item) return;
    $("modalTitle").textContent = "Edit Assignment";
    $("saveAssignmentBtn").textContent = "Update Assignment";
    $("assignmentTitle").value = item.title;
    $("assignmentSubject").value = item.subject;
    $("assignmentDueDate").value = item.dueDate;
    $("assignmentPriority").value = item.priority;
    $("assignmentStatus").value = item.status;
    $("assignmentDescription").value = item.description || "";
    $("descriptionCharCount").textContent = `${(item.description || "").length} / 500`;
  }

  $("assignmentModal").classList.remove("hidden");
  $("assignmentTitle").focus();
}

function closeModal() {
  $("assignmentModal").classList.add("hidden");
  editingId = null;
}

function toggleSidebar(open) {
  $("sidebar").classList.toggle("open", open);
  $("sidebarOverlay").classList.toggle("open", open);
}

function switchPage(page) {
  currentPage = page;
  document.querySelectorAll(".nav-item").forEach(btn => btn.classList.toggle("active", btn.dataset.page === page));
  document.querySelectorAll(".view-section").forEach(sec => sec.classList.remove("active"));

  const titles = {
    dashboard: "Dashboard", subjects: "Subjects", settings: "Settings", all: "All Assignments",
    pending: "Pending Assignments", "in-progress": "In Progress Assignments",
    completed: "Completed Assignments", overdue: "Overdue Assignments"
  };
  $("pageTitle").textContent = titles[page] || "Dashboard";

  if (page === "dashboard" || page === "subjects" || page === "settings") {
    $(`${page}View`).classList.add("active");
  } else {
    $("assignmentsView").classList.add("active");
    $("statusFilter").value = STATUS_PAGES[page] || "All";
    renderAssignments();
  }
  toggleSidebar(false);
}

function refreshAllViews() {
  populateSubjectDropdowns();
  updateDashboard();
  renderAssignments();
  renderSubjects();
}

// --------------------------------------------------
// 7. BACKUP, RESTORE & CLEAR DATA
// --------------------------------------------------
function exportData() {
  const backup = { app: "Deadline Buddy", version: 1, exportedAt: todayString(), subjects, assignments };
  const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `deadline-buddy-backup-${todayString()}.json`;
  link.click();
  URL.revokeObjectURL(url);
  showNotification("Backup exported successfully.", "success");
}

function validateBackup(data) {
  if (!data || !Array.isArray(data.subjects) || !Array.isArray(data.assignments)) return false;
  if (!data.subjects.every(s => typeof s === "string" && s.trim() && s.trim().length <= 60)) return false;

  const ids = new Set();
  return data.assignments.every(a => {
    const ok = a && typeof a === "object" && Number.isSafeInteger(a.id) && !ids.has(a.id) &&
      typeof a.title === "string" && a.title.trim() && a.title.length <= 100 &&
      typeof a.subject === "string" && a.subject.trim() && parseDate(a.dueDate) &&
      PRIORITIES.includes(a.priority) && STATUSES.includes(a.status) &&
      (a.description === undefined || (typeof a.description === "string" && a.description.length <= 500));
    if (ok) ids.add(a.id);
    return ok;
  });
}

function importData(file) {
  if (!file) return;
  $("importFileName").textContent = file.name;

  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      if (!validateBackup(data)) return showNotification("Invalid backup file. Existing data was not changed.", "error");

      assignments = data.assignments.map(a => ({
        ...a, title: a.title.trim(), subject: a.subject.trim(),
        description: a.description || "", createdAt: a.createdAt || todayString(), updatedAt: a.updatedAt || todayString()
      }));
      subjects = [...new Set([...data.subjects, ...assignments.map(a => a.subject)].map(s => s.trim()))]
        .sort((a, b) => a.localeCompare(b));

      saveData(SUBJECTS_KEY, subjects);
      saveData(ASSIGNMENTS_KEY, assignments);
      refreshAllViews();
      showNotification("Backup imported successfully.", "success");
    } catch {
      showNotification("Could not read this JSON file.", "error");
    }
  };
  reader.readAsText(file);
}

function clearAllData() {
  if (!confirm("Delete all assignments and subjects? This cannot be undone.")) return;
  assignments = [];
  subjects = [];
  saveData(ASSIGNMENTS_KEY, assignments);
  saveData(SUBJECTS_KEY, subjects);
  refreshAllViews();
  showNotification("All application data has been cleared.", "success");
}

// --------------------------------------------------
// 8. INITIALISE APP & EVENT LISTENERS
// --------------------------------------------------
function initializeApp() {
  assignments = loadData(ASSIGNMENTS_KEY);
  subjects = loadData(SUBJECTS_KEY);

  const now = new Date();
  $("currentDateDisplay").textContent = now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  $("welcomeMessage").textContent = now.getHours() < 12 ? "Good morning, Student" : now.getHours() < 18 ? "Good afternoon, Student" : "Good evening, Student";

  refreshAllViews();

  // Navigation & mobile drawer
  document.querySelectorAll(".nav-item").forEach(btn => btn.addEventListener("click", () => switchPage(btn.dataset.page)));
  document.querySelectorAll(".stat-card").forEach(btn => btn.addEventListener("click", () => switchPage(btn.dataset.jump)));
  $("brandLink").addEventListener("click", e => { e.preventDefault(); switchPage("dashboard"); });
  $("openSidebarBtn").addEventListener("click", () => toggleSidebar(true));
  $("closeSidebarBtn").addEventListener("click", () => toggleSidebar(false));
  $("sidebarOverlay").addEventListener("click", () => toggleSidebar(false));

  // Dashboard & topbar actions
  $("topAddAssignmentBtn").addEventListener("click", () => openModal());
  $("quickAddBtn").addEventListener("click", () => openModal());
  $("goToSubjectsBtn").addEventListener("click", () => switchPage("subjects"));
  $("viewAllUpcomingBtn").addEventListener("click", () => { $("sortSelect").value = "earliest"; switchPage("all"); });
  $("viewAllRecentBtn").addEventListener("click", () => { $("sortSelect").value = "recent"; switchPage("all"); });

  // Search, filters & table actions
  ["searchInput", "statusFilter", "priorityFilter", "subjectFilter", "sortSelect"].forEach(id => {
    $(id).addEventListener(id === "searchInput" ? "input" : "change", renderAssignments);
  });
  $("resetFiltersBtn").addEventListener("click", resetFilters);

  $("assignmentsTableBody").addEventListener("click", e => {
    if (e.target.classList.contains("btn-action-edit")) openModal(Number(e.target.dataset.id));
    if (e.target.classList.contains("btn-action-delete")) deleteAssignment(Number(e.target.dataset.id));
  });
  $("assignmentsTableBody").addEventListener("change", e => {
    if (e.target.classList.contains("status-select-inline")) changeStatus(Number(e.target.dataset.id), e.target.value);
  });
  $("assignmentsEmptyState").addEventListener("click", e => {
    if (e.target.id === "emptyAddBtn") openModal();
    if (e.target.id === "emptyResetBtn") resetFilters();
  });

  // Subjects page
  $("subjectForm").addEventListener("submit", e => {
    e.preventDefault();
    if (addSubject($("subjectNameInput").value)) $("subjectNameInput").value = "";
  });
  $("subjectSuggestions").addEventListener("click", e => {
    if (e.target.classList.contains("chip-btn")) addSubject(e.target.dataset.subject);
  });
  $("subjectsList").addEventListener("click", e => {
    if (e.target.classList.contains("view-subject-btn")) {
      switchPage("all");
      $("subjectFilter").value = e.target.dataset.subject;
      renderAssignments();
    }
    if (e.target.classList.contains("delete-subject-btn")) deleteSubject(e.target.dataset.subject);
  });

  // Modal & inline quick-add subject
  $("assignmentForm").addEventListener("submit", saveAssignmentForm);
  $("closeModalBtn").addEventListener("click", closeModal);
  $("cancelModalBtn").addEventListener("click", closeModal);
  $("assignmentModal").addEventListener("click", e => { if (e.target === $("assignmentModal")) closeModal(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("assignmentModal").classList.contains("hidden")) closeModal(); });
  $("assignmentDescription").addEventListener("input", e => { $("descriptionCharCount").textContent = `${e.target.value.length} / 500`; });

  $("toggleInlineSubjectBtn").addEventListener("click", () => {
    $("inlineSubjectBox").classList.toggle("hidden");
    if (!$("inlineSubjectBox").classList.contains("hidden")) $("inlineSubjectInput").focus();
  });
  $("inlineSubjectAddBtn").addEventListener("click", () => {
    const val = $("inlineSubjectInput").value.trim();
    if (addSubject(val, "subjectFieldError")) {
      $("assignmentSubject").value = val;
      $("inlineSubjectInput").value = "";
      $("inlineSubjectBox").classList.add("hidden");
    }
  });

  // Settings
  $("exportJsonBtn").addEventListener("click", exportData);
  $("importJsonInput").addEventListener("change", e => { importData(e.target.files[0]); e.target.value = ""; });
  $("clearDataBtn").addEventListener("click", clearAllData);
}

document.addEventListener("DOMContentLoaded", initializeApp);