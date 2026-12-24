let currentHead = null;
let headPassword = "";
let clubPage = { advantages: [], benefits: [] };
let currentApplicants = [];
let currentMembers = [];
let currentEvents = [];

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function showBoxMessage(id, text, isOk) {
  const box = document.getElementById(id);
  box.textContent = text;
  box.className = isOk ? "status-box msg-ok" : "status-box msg-err";
  box.style.display = "block";
}

function hideBoxMessage(id) {
  const box = document.getElementById(id);
  box.style.display = "none";
  box.textContent = "";
}

function showLoginTab() {
  hideBoxMessage("authMsg");
  document.getElementById("loginForm").style.display = "block";
  document.getElementById("registerForm").style.display = "none";
  document.getElementById("tabLoginBtn").className = "nav-btn active";
  document.getElementById("tabRegBtn").className = "nav-btn";
}

function showRegisterTab() {
  hideBoxMessage("authMsg");
  document.getElementById("registerForm").style.display = "block";
  document.getElementById("loginForm").style.display = "none";
  document.getElementById("tabRegBtn").className = "nav-btn active";
  document.getElementById("tabLoginBtn").className = "nav-btn";
}

document.getElementById("tabLoginBtn").addEventListener("click", showLoginTab);
document.getElementById("tabRegBtn").addEventListener("click", showRegisterTab);
document.getElementById("dash-logout-btn").addEventListener("click", logoutHead);
document.getElementById("top-logout-btn").addEventListener("click", logoutHead);

document.getElementById("head-register-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const payload = {
    admin_name: document.getElementById("regName").value.trim(),
    usn: document.getElementById("regUsn").value.trim(),
    email: document.getElementById("regEmail").value.trim(),
    club_name: document.getElementById("regClub").value,
    password: document.getElementById("regPass").value.trim()
  };

  try {
    const res = await fetch("/api/admin-register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) {
      showBoxMessage("authMsg", data.error || "Could not create account.", false);
      return;
    }

    e.target.reset();
    showLoginTab();
    showBoxMessage("authMsg", data.message, true);
    document.getElementById("loginId").value = payload.email;
  } catch (err) {
    console.error("Register error:", err);
    showBoxMessage("authMsg", "Unable to connect to the server.", false);
  }
});

document.getElementById("head-login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const identifier = document.getElementById("loginId").value.trim();
  const password = document.getElementById("loginPass").value.trim();

  try {
    const res = await fetch("/api/head-login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier, password })
    });
    const data = await res.json();
    if (!res.ok) {
      showBoxMessage("authMsg", data.error || "Login failed.", false);
      return;
    }

    currentHead = data;
    headPassword = password;
    saveHeadSession(data.email, password);

    document.getElementById("authBox").style.display = "none";
    document.getElementById("dashboardPanel").style.display = "flex";

    showDashboard(data);
    await loadClubDetails();
    await loadEvents();
  } catch (err) {
    console.error("Login error:", err);
    showBoxMessage("authMsg", "Unable to connect to the server.", false);
  }
});

function showDashboard(data) {
  document.getElementById("head-greeting").textContent = `Signed in as ${data.admin_name} (${data.club_name})`;
  document.getElementById("top-logout-btn").style.display = "inline-block";
  document.getElementById("headClubTitle").textContent = `${data.club_name} Dashboard`;
  document.getElementById("headWelcomeSub").textContent = `Logged in as ${data.admin_name} (${data.usn})`;
  document.getElementById("viewPublicPageBtn").href = `club.html?club=${encodeURIComponent(data.club_name)}`;
  fillHeadTransferForm(data);

  document.getElementById("statMembers").textContent = data.total_club_members;
  document.getElementById("statPending").textContent = data.total_pending_applicants;
  document.getElementById("statLogins").textContent = data.total_portal_logins;
  if (data.pdf_file) {
    document.getElementById("pdfSavedNote").textContent = `Approved members PDF stored at: ${data.pdf_file}`;
  }

  currentApplicants = data.applicants || [];
  currentMembers = data.members || [];

  const appBody = document.getElementById("applicantsTableBody");
  appBody.innerHTML = currentApplicants.length
    ? currentApplicants
        .map(
          (a, i) => `
          <tr>
            <td>${escapeHtml(a.student_name)}</td>
            <td>${escapeHtml(a.usn)}</td>
            <td>${escapeHtml(a.email)}</td>
            <td>
              <button type="button" class="nav-btn accept-app-btn" data-index="${i}">Accept</button>
              <button type="button" class="nav-btn decline-app-btn" data-index="${i}">Decline</button>
            </td>
          </tr>`
        )
        .join("")
    : `<tr><td colspan="4">No pending applicants.</td></tr>`;

  appBody.querySelectorAll(".accept-app-btn").forEach((btn) => {
    btn.addEventListener("click", () => updateApplication(currentApplicants[Number(btn.dataset.index)].usn, "accept"));
  });
  appBody.querySelectorAll(".decline-app-btn").forEach((btn) => {
    btn.addEventListener("click", () => updateApplication(currentApplicants[Number(btn.dataset.index)].usn, "decline"));
  });

  const memBody = document.getElementById("membersTableBody");
  memBody.innerHTML = currentMembers.length
    ? currentMembers
        .map(
          (m, i) => `
          <tr>
            <td>${escapeHtml(m.student_name)}</td>
            <td>${escapeHtml(m.usn)}</td>
            <td>${escapeHtml(m.email)}</td>
            <td><button type="button" class="nav-btn remove-mem-btn" data-index="${i}">Remove</button></td>
          </tr>`
        )
        .join("")
    : `<tr><td colspan="4">No accepted members yet.</td></tr>`;

  memBody.querySelectorAll(".remove-mem-btn").forEach((btn) => {
    btn.addEventListener("click", () => removeMember(Number(btn.dataset.index)));
  });
}

async function loadClubDetails() {
  try {
    const res = await fetch(`/api/club-page?club=${encodeURIComponent(currentHead.club_name)}`);
    const data = await res.json();
    if (!res.ok) return;

    clubPage = data.page || {};
    clubPage.advantages = clubPage.advantages || [];
    clubPage.benefits = clubPage.benefits || [];

    document.getElementById("editTagline").value = clubPage.tagline || "";
    document.getElementById("editAbout").value = clubPage.about || "";
    document.getElementById("editTestInfo").value = clubPage.offline_test_info || "";
    document.getElementById("editRegLink").value = clubPage.registration_link || "";
    document.getElementById("editPrimaryCol").value = clubPage.theme_primary || "#9e2a2b";
    document.getElementById("editSecondaryCol").value = clubPage.theme_secondary || "#8b1e24";
    document.getElementById("editBgCol").value = clubPage.theme_bg || "#f3ece2";

    showLists();
  } catch (err) {
    console.error("Load club details error:", err);
  }
}

function showLists() {
  const advList = document.getElementById("advEditorList");
  advList.innerHTML = clubPage.advantages
    .map(
      (item, i) =>
        `<li>${escapeHtml(item)} <button type="button" class="nav-btn del-adv-btn" data-index="${i}">Remove</button></li>`
    )
    .join("");
  advList.querySelectorAll(".del-adv-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      clubPage.advantages.splice(Number(btn.dataset.index), 1);
      showLists();
    });
  });

  const benList = document.getElementById("benEditorList");
  benList.innerHTML = clubPage.benefits
    .map(
      (item, i) =>
        `<li>${escapeHtml(item)} <button type="button" class="nav-btn del-ben-btn" data-index="${i}">Remove</button></li>`
    )
    .join("");
  benList.querySelectorAll(".del-ben-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      clubPage.benefits.splice(Number(btn.dataset.index), 1);
      showLists();
    });
  });
}

document.getElementById("add-adv-btn").addEventListener("click", () => {
  const input = document.getElementById("newAdvInput");
  if (input.value.trim()) {
    clubPage.advantages.push(input.value.trim());
    input.value = "";
    showLists();
  }
});

document.getElementById("add-ben-btn").addEventListener("click", () => {
  const input = document.getElementById("newBenInput");
  if (input.value.trim()) {
    clubPage.benefits.push(input.value.trim());
    input.value = "";
    showLists();
  }
});

document.getElementById("edit-club-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const regLink = document.getElementById("editRegLink").value.trim();

  try {
    const res = await fetch("/api/club-page/update", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        club_name: currentHead.club_name,
        email: currentHead.email,
        usn: currentHead.usn,
        tagline: document.getElementById("editTagline").value.trim(),
        about: document.getElementById("editAbout").value.trim(),
        offline_test_info: document.getElementById("editTestInfo").value.trim(),
        registration_link: regLink,
        theme_primary: document.getElementById("editPrimaryCol").value,
        theme_secondary: document.getElementById("editSecondaryCol").value,
        theme_bg: document.getElementById("editBgCol").value,
        advantages: clubPage.advantages,
        benefits: clubPage.benefits
      })
    });
    const data = await res.json();
    if (!res.ok) {
      showBoxMessage("pageSaveMsg", data.error || "Could not save changes.", false);
      return;
    }

    const okText = regLink
      ? "Saved! Registration button is now active on your club page."
      : "Saved! Registration button is hidden while link is empty.";
    showBoxMessage("pageSaveMsg", okText, true);
  } catch (err) {
    console.error("Save club page error:", err);
    showBoxMessage("pageSaveMsg", "Unable to connect to the server.", false);
  }
});

async function updateApplication(usn, decision) {
  try {
    const res = await fetch("/api/handle-application", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        identifier: currentHead.email,
        password: headPassword,
        applicant_usn: usn,
        decision
      })
    });
    if (res.ok) {
      const data = await res.json();
      showDashboard(data);
    }
  } catch (err) {
    console.error("Application update error:", err);
  }
}

async function removeMember(index) {
  const usn = currentMembers[index].usn;
  if (!confirm(`Remove member ${usn}?`)) return;

  try {
    const res = await fetch("/api/remove-member", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        identifier: currentHead.email,
        password: headPassword,
        member_usn: usn
      })
    });
    if (res.ok) {
      const data = await res.json();
      showDashboard(data);
    }
  } catch (err) {
    console.error("Remove member error:", err);
  }
}

async function loadEvents() {
  try {
    const res = await fetch("/api/events");
    const data = await res.json();
    if (!res.ok) return;

    currentEvents = (data.events || []).filter((ev) => ev.club_name === currentHead.club_name);
    const tbody = document.getElementById("clubEventsTableBody");

    tbody.innerHTML = currentEvents.length
      ? currentEvents
          .map(
            (ev, i) => `
            <tr>
              <td>${escapeHtml(ev.title)}</td>
              <td>${escapeHtml(ev.event_date)} ${escapeHtml(ev.event_time)}</td>
              <td>${escapeHtml(ev.venue)}</td>
              <td><button type="button" class="nav-btn del-event-btn" data-index="${i}">Delete</button></td>
            </tr>`
          )
          .join("")
      : `<tr><td colspan="4">No upcoming events yet.</td></tr>`;

    tbody.querySelectorAll(".del-event-btn").forEach((btn) => {
      btn.addEventListener("click", () => deleteEvent(Number(btn.dataset.index)));
    });
  } catch (err) {
    console.error("Load events error:", err);
  }
}

document.getElementById("event-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    const res = await fetch("/api/events/save", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: document.getElementById("evTitle").value.trim(),
        venue: document.getElementById("evVenue").value.trim(),
        event_date: document.getElementById("evDate").value,
        event_time: document.getElementById("evTime").value,
        description: document.getElementById("evDesc").value.trim(),
        club_name: currentHead.club_name,
        email: currentHead.email,
        usn: currentHead.usn
      })
    });
    const data = await res.json();
    if (!res.ok) {
      showBoxMessage("eventMsg", data.error || "Could not publish event.", false);
      return;
    }

    showBoxMessage("eventMsg", "Event published!", true);
    e.target.reset();
    await loadEvents();
  } catch (err) {
    console.error("Publish event error:", err);
    showBoxMessage("eventMsg", "Unable to connect to the server.", false);
  }
});

async function deleteEvent(index) {
  try {
    await fetch("/api/events/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: currentEvents[index].id,
        email: currentHead.email,
        usn: currentHead.usn
      })
    });
    await loadEvents();
  } catch (err) {
    console.error("Delete event error:", err);
  }
}

function saveHeadSession(identifier, password) {
  localStorage.setItem("kle_head", JSON.stringify({ identifier, password }));
}

function logoutHead() {
  localStorage.removeItem("kle_head");
  window.location.reload();
}

function fillHeadTransferForm(data) {
  document.getElementById("newHeadName").value = data.admin_name || "";
  document.getElementById("newHeadUsn").value = data.usn || "";
  document.getElementById("newHeadEmail").value = data.email || "";
  document.getElementById("newHeadPass").value = "";
}

document.getElementById("transfer-head-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!currentHead) return;

  const newName = document.getElementById("newHeadName").value.trim();
  const newUsn = document.getElementById("newHeadUsn").value.trim();
  const newEmail = document.getElementById("newHeadEmail").value.trim();
  const newPassword = document.getElementById("newHeadPass").value.trim();

  try {
    const res = await fetch("/api/update-head", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        identifier: currentHead.email,
        password: headPassword,
        new_name: newName,
        new_usn: newUsn,
        new_email: newEmail,
        new_password: newPassword
      })
    });
    const data = await res.json();
    if (!res.ok) {
      showBoxMessage("headUpdateMsg", data.error || "Could not update Club Head details.", false);
      return;
    }

    currentHead = data;
    if (newPassword) {
      headPassword = newPassword;
    }
    saveHeadSession(data.email, headPassword);
    showDashboard(data);
    showBoxMessage("headUpdateMsg", data.message || "Club Head details updated!", true);
  } catch (err) {
    console.error("Transfer Club Head error:", err);
    showBoxMessage("headUpdateMsg", "Unable to connect to the server.", false);
  }
});

async function restoreHeadSession() {
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem("kle_head") || "null");
  } catch {
    saved = null;
  }
  if (!saved || !saved.identifier || !saved.password) return;

  try {
    const res = await fetch("/api/head-login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier: saved.identifier, password: saved.password })
    });
    if (!res.ok) {
      localStorage.removeItem("kle_head");
      return;
    }

    const data = await res.json();
    currentHead = data;
    headPassword = saved.password;

    document.getElementById("authBox").style.display = "none";
    document.getElementById("dashboardPanel").style.display = "flex";

    showDashboard(data);
    await loadClubDetails();
    await loadEvents();
  } catch (err) {
    console.error("Restore session error:", err);
  }
}

document.getElementById("download-pdf-btn").addEventListener("click", async () => {
  if (!currentHead) return;
  const note = document.getElementById("pdfSavedNote");

  try {
    const res = await fetch("/api/members-pdf", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier: currentHead.email, password: headPassword })
    });
    if (!res.ok) {
      const errData = await res.json();
      note.textContent = errData.error || "Could not generate PDF.";
      return;
    }

    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${currentHead.club_name.replace(/[^a-zA-Z0-9]/g, "_")}_Accepted_Members.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);

    note.textContent = `PDF saved on server (${currentHead.pdf_file}) and downloaded!`;
  } catch (err) {
    console.error("PDF download error:", err);
    note.textContent = "Unable to download PDF right now.";
  }
});

restoreHeadSession();
