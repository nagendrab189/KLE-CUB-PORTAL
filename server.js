const express = require("express");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const MAX_ADMINS = 16;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, "public")));

const SEED_FOLDER = path.join(__dirname, "databases");
// On Railway, data lives on the volume so it survives redeploys.
const DB_FOLDER = process.env.RAILWAY_VOLUME_MOUNT_PATH || SEED_FOLDER;
if (!fs.existsSync(DB_FOLDER)) {
  fs.mkdirSync(DB_FOLDER);
}
// Copy the starting files from the repo, never overwriting saved data.
if (DB_FOLDER !== SEED_FOLDER && fs.existsSync(SEED_FOLDER)) {
  fs.cpSync(SEED_FOLDER, DB_FOLDER, { recursive: true, force: false });
}
const PDF_FOLDER = path.join(DB_FOLDER, "accepted_pdfs");
if (!fs.existsSync(PDF_FOLDER)) {
  fs.mkdirSync(PDF_FOLDER);
}

const ADMINS_FILE = path.join(DB_FOLDER, "club_admins.json");
const STUDENTS_FILE = path.join(DB_FOLDER, "logged_in_students.json");
const EVENTS_FILE = path.join(DB_FOLDER, "events.json");
const CLUB_PAGES_FILE = path.join(DB_FOLDER, "club_pages.json");

const ALL_CLUBS = [
  "Dance Club", "Music Club", "Drama Club", "Wordsworth (Literary Club)",
  "Kannada Balaga", "IEEE", "IUCEE", "Code Club",
  "Data Science", "Aerokle", "Rocketry", "Motorsports",
  "Higher Studies", "Make in BVB", "Kletech Media", "Defence"
];

const isValidEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

const isCollegeEmail = (email) =>
  typeof email === "string" && isValidEmail(email.trim()) && email.trim().toLowerCase().endsWith("@kletech.ac.in");

const isValidUrl = (url) => {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
};

function readFile(filePath, defaultValue) {
  if (!fs.existsSync(filePath)) {
    fs.writeFileSync(filePath, JSON.stringify(defaultValue, null, 2));
    return defaultValue;
  }
  const text = fs.readFileSync(filePath, "utf-8").trim();
  if (!text) return defaultValue;
  return JSON.parse(text);
}

function saveFile(filePath, data) {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
}

function getClubFile(clubName) {
  const safeName = String(clubName || "").replace(/[^a-zA-Z0-9]/g, "_");
  return path.join(DB_FOLDER, `${safeName}.json`);
}

function findAdmin(identifier, password) {
  const admins = readFile(ADMINS_FILE, []);
  const id = String(identifier || "").trim().toLowerCase();
  const pass = String(password || "").trim();

  return admins.find(
    (a) => (a.email.toLowerCase() === id || a.usn.toLowerCase() === id) && a.password === pass
  ) || null;
}

function isHeadOfClub(clubName, email, usn) {
  const admins = readFile(ADMINS_FILE, []);
  const cleanEmail = String(email || "").trim().toLowerCase();
  const cleanUsn = String(usn || "").trim().toUpperCase();

  return admins.some(
    (a) =>
      a.club_name === clubName &&
      ((cleanEmail && a.email.toLowerCase() === cleanEmail) ||
        (cleanUsn && a.usn.toUpperCase() === cleanUsn))
  );
}

function getHeadDashboardData(head) {
  const records = readFile(getClubFile(head.club_name), []);
  const applicants = records.filter((r) => r.status === "pending");
  const members = records.filter((r) => r.status !== "pending");
  const students = readFile(STUDENTS_FILE, []);
  const pdfPath = getClubPdfPath(head.club_name);

  return {
    club_name: head.club_name,
    admin_name: head.admin_name,
    usn: head.usn,
    email: head.email,
    total_club_members: members.length,
    total_pending_applicants: applicants.length,
    total_portal_logins: students.length,
    pdf_file: `databases/accepted_pdfs/${path.basename(pdfPath)}`,
    applicants,
    members
  };
}

function getClubPdfPath(clubName) {
  const safeName = String(clubName || "").replace(/[^a-zA-Z0-9]/g, "_");
  return path.join(PDF_FOLDER, `${safeName}_Accepted_Members.pdf`);
}

function escapePdfText(text) {
  return String(text || "")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function buildAcceptedMembersPdf(clubName, members) {
  const rowsPerPage = 32;
  const pagesData = [];
  for (let i = 0; i < members.length; i += rowsPerPage) {
    pagesData.push(members.slice(i, i + rowsPerPage));
  }
  if (pagesData.length === 0) {
    pagesData.push([]);
  }

  const nowDate = new Date().toISOString().slice(0, 10);
  const objects = [];

  // Placeholder objects 1 (Catalog) and 2 (Pages), plus 3 (Helvetica) and 4 (Helvetica-Bold)
  objects.push("");
  objects.push("");
  objects.push("3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n");
  objects.push("4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n");

  const pageRefs = [];

  pagesData.forEach((pageRows, pageIndex) => {
    const lines = [];
    lines.push("BT");
    lines.push(`/F2 15 Tf 1 0 0 1 40 795 Tm (${escapePdfText("KLE Technological University - Student Clubs Portal")}) Tj`);
    lines.push(`/F2 12 Tf 1 0 0 1 40 773 Tm (${escapePdfText(`${clubName} - Approved Members List`)}) Tj`);
    lines.push(`/F1 9.5 Tf 1 0 0 1 40 755 Tm (${escapePdfText(`Total Approved Members: ${members.length} | Generated: ${nowDate} | Page ${pageIndex + 1} of ${pagesData.length}`)}) Tj`);
    lines.push("ET");
    lines.push("0.8 w 40 745 m 555 745 l S");

    lines.push("BT");
    lines.push("/F2 9.5 Tf");
    lines.push("1 0 0 1 42 728 Tm (No.) Tj");
    lines.push("1 0 0 1 70 728 Tm (Student Name) Tj");
    lines.push("1 0 0 1 215 728 Tm (USN) Tj");
    lines.push("1 0 0 1 320 728 Tm (College Email) Tj");
    lines.push("1 0 0 1 490 728 Tm (Approved) Tj");
    lines.push("ET");
    lines.push("0.5 w 40 720 m 555 720 l S");

    if (pageRows.length === 0) {
      lines.push("BT");
      lines.push("/F1 10 Tf 1 0 0 1 42 698 Tm (No accepted club members yet.) Tj");
      lines.push("ET");
    } else {
      let y = 700;
      pageRows.forEach((m, idx) => {
        const serial = String(pageIndex * rowsPerPage + idx + 1);
        const name = String(m.student_name || "").slice(0, 23);
        const usn = String(m.usn || "").slice(0, 15);
        const email = String(m.email || "").slice(0, 29);
        const dateStr = String(m.joined_at || m.applied_at || nowDate).slice(0, 10);

        lines.push("BT");
        lines.push("/F1 9 Tf");
        lines.push(`1 0 0 1 42 ${y} Tm (${escapePdfText(serial)}) Tj`);
        lines.push(`1 0 0 1 70 ${y} Tm (${escapePdfText(name)}) Tj`);
        lines.push(`1 0 0 1 215 ${y} Tm (${escapePdfText(usn)}) Tj`);
        lines.push(`1 0 0 1 320 ${y} Tm (${escapePdfText(email)}) Tj`);
        lines.push(`1 0 0 1 490 ${y} Tm (${escapePdfText(dateStr)}) Tj`);
        lines.push("ET");
        y -= 19;
      });
    }

    lines.push("0.4 w 40 42 m 555 42 l S");
    lines.push("BT");
    lines.push("/F1 8.5 Tf 1 0 0 1 40 28 Tm (Approved by Club Head - KLE Tech Student Clubs Portal) Tj");
    lines.push("ET");

    const streamBody = lines.join("\n");
    const contentObjNum = objects.length + 1;
    const pageObjNum = objects.length + 2;

    objects.push(
      `${contentObjNum} 0 obj\n<< /Length ${Buffer.byteLength(streamBody, "latin1")} >>\nstream\n${streamBody}\nendstream\nendobj\n`
    );
    objects.push(
      `${pageObjNum} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjNum} 0 R >>\nendobj\n`
    );
    pageRefs.push(`${pageObjNum} 0 R`);
  });

  objects[0] = "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n";
  objects[1] = `2 0 obj\n<< /Type /Pages /Kids [${pageRefs.join(" ")}] /Count ${pageRefs.length} >>\nendobj\n`;

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, "latin1"));
    pdf += obj;
  }

  const xrefStart = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;

  return Buffer.from(pdf, "latin1");
}

function saveAcceptedMembersPdf(clubName, records) {
  const accepted = (records || []).filter((r) => (r.status || "accepted") !== "pending");
  const pdfBuffer = buildAcceptedMembersPdf(clubName, accepted);
  const pdfPath = getClubPdfPath(clubName);
  fs.writeFileSync(pdfPath, pdfBuffer);
  return pdfPath;
}

// Serve Homepage & Student Sign In Page
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "front.html"));
});

app.get("/signin", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "student-login.html"));
});

// 1. Club Page: Fetch details & member count
app.get("/api/club-page", (req, res, next) => {
  try {
    const clubName = String(req.query.club || "");
    const email = String(req.query.email || "").trim().toLowerCase();
    const usn = String(req.query.usn || "").trim().toUpperCase();

    const pages = readFile(CLUB_PAGES_FILE, {});
    let page = pages[clubName];
    if (!page && ALL_CLUBS.includes(clubName)) {
      page = {
        category: "University Club",
        tagline: `Welcome to ${clubName} at KLE Technological University.`,
        theme_primary: "#9e2a2b",
        theme_secondary: "#8b1e24",
        theme_bg: "#f3ece2",
        about: "Official student club at KLE Technological University.",
        offline_test_info: "Offline test conducted by the club panel.",
        registration_link: "",
        advantages: [],
        benefits: []
      };
    }
    if (!page) {
      return res.status(404).json({ error: "Club not found." });
    }

    const records = readFile(getClubFile(clubName), []);
    const acceptedCount = records.filter((r) => (r.status || "accepted") === "accepted").length;
    const studentRecord = email
      ? records.find((r) => r.email.toLowerCase() === email || (usn && r.usn.toUpperCase() === usn))
      : null;

    res.json({
      club_name: clubName,
      page,
      accepted_members_count: acceptedCount,
      student_status: studentRecord ? (studentRecord.status || "accepted") : null
    });
  } catch (err) {
    next(err);
  }
});

// 2. Club Page: Update details from Club Head Portal
app.post("/api/club-page/update", (req, res, next) => {
  try {
    const b = req.body;
    if (!b.club_name || !isHeadOfClub(b.club_name, b.email, b.usn)) {
      return res.status(403).json({ error: "Only the Club Head can edit this page." });
    }

    const regLink = String(b.registration_link || "").trim();
    if (regLink) {
      const candidate = regLink.startsWith("http://") || regLink.startsWith("https://") ? regLink : `https://${regLink}`;
      if (!isValidUrl(candidate)) {
        return res.status(400).json({ error: "Enter a valid registration URL." });
      }
    }

    const pages = readFile(CLUB_PAGES_FILE, {});
    if (!pages[b.club_name]) {
      if (!ALL_CLUBS.includes(b.club_name)) {
        return res.status(404).json({ error: "Club not found." });
      }
      pages[b.club_name] = {};
    }

    pages[b.club_name].tagline = String(b.tagline || "").trim();
    pages[b.club_name].about = String(b.about || "").trim();
    pages[b.club_name].offline_test_info = String(b.offline_test_info || "").trim();
    pages[b.club_name].registration_link = regLink;
    pages[b.club_name].theme_primary = b.theme_primary || "#9e2a2b";
    pages[b.club_name].theme_secondary = b.theme_secondary || "#8b1e24";
    pages[b.club_name].theme_bg = b.theme_bg || "#f3ece2";
    pages[b.club_name].advantages = Array.isArray(b.advantages) ? b.advantages : [];
    pages[b.club_name].benefits = Array.isArray(b.benefits) ? b.benefits : [];

    saveFile(CLUB_PAGES_FILE, pages);
    res.json({ message: "Club page updated!", page: pages[b.club_name] });
  } catch (err) {
    next(err);
  }
});

// 3. Events: Fetch upcoming events
app.get("/api/events", (req, res, next) => {
  try {
    const events = readFile(EVENTS_FILE, []);
    res.json({ events });
  } catch (err) {
    next(err);
  }
});

// 4. Events: Publish new event
app.post("/api/events/save", (req, res, next) => {
  try {
    const b = req.body;
    if (!b.title || !b.club_name || !b.description || !b.venue || !b.event_date || !b.event_time) {
      return res.status(400).json({ error: "Please fill all event fields." });
    }
    if (!isHeadOfClub(b.club_name, b.email, b.usn)) {
      return res.status(403).json({ error: "Only the Club Head can add events." });
    }

    const events = readFile(EVENTS_FILE, []);
    events.push({
      id: `ev_${Date.now()}`,
      title: String(b.title).trim(),
      club_name: b.club_name,
      description: String(b.description).trim(),
      venue: String(b.venue).trim(),
      event_date: b.event_date,
      event_time: b.event_time
    });

    saveFile(EVENTS_FILE, events);
    res.json({ message: "Event added!", events });
  } catch (err) {
    next(err);
  }
});

// 5. Events: Delete event
app.post("/api/events/delete", (req, res, next) => {
  try {
    const b = req.body;
    const events = readFile(EVENTS_FILE, []);
    const target = events.find((ev) => ev.id === b.id);
    if (!target) {
      return res.status(404).json({ error: "Event not found." });
    }
    if (!isHeadOfClub(target.club_name, b.email, b.usn)) {
      return res.status(403).json({ error: "Only the Club Head can delete this event." });
    }

    const newEvents = events.filter((ev) => ev.id !== b.id);
    saveFile(EVENTS_FILE, newEvents);
    res.json({ message: "Event deleted!", events: newEvents });
  } catch (err) {
    next(err);
  }
});

// 6. Club Head: Register (Max 16)
app.post("/api/admin-register", (req, res, next) => {
  try {
    const b = req.body;
    if (!b.admin_name || !b.usn || !b.email || !b.club_name || !b.password) {
      return res.status(400).json({ error: "All fields are required." });
    }

    const cleanEmail = String(b.email).trim().toLowerCase();
    const cleanUsn = String(b.usn).trim().toUpperCase();

    if (!isCollegeEmail(cleanEmail)) {
      return res.status(403).json({ error: "Email must end with @kletech.ac.in" });
    }
    if (String(b.password).trim().length < 4) {
      return res.status(400).json({ error: "Password must be at least 4 characters." });
    }
    if (!ALL_CLUBS.includes(b.club_name)) {
      return res.status(400).json({ error: "Please select a valid club." });
    }

    const admins = readFile(ADMINS_FILE, []);
    if (admins.length >= MAX_ADMINS) {
      return res.status(403).json({ error: "All 16 Club Head slots are full." });
    }
    if (admins.some((a) => a.club_name === b.club_name)) {
      return res.status(400).json({ error: "This club already has a Club Head." });
    }
    if (admins.some((a) => a.email === cleanEmail || a.usn === cleanUsn)) {
      return res.status(400).json({ error: "This email or USN is already registered." });
    }

    admins.push({
      admin_name: String(b.admin_name).trim(),
      usn: cleanUsn,
      email: cleanEmail,
      club_name: b.club_name,
      password: String(b.password).trim(),
      created_at: new Date().toISOString()
    });

    saveFile(ADMINS_FILE, admins);
    res.json({ message: `Account created for ${b.club_name}! You can now login.` });
  } catch (err) {
    next(err);
  }
});

// 7. Club Head: Sign In
app.post("/api/head-login", (req, res, next) => {
  try {
    const head = findAdmin(req.body.identifier, req.body.password);
    if (!head) {
      return res.status(401).json({ error: "Invalid Email/USN or Password!" });
    }
    res.json(getHeadDashboardData(head));
  } catch (err) {
    next(err);
  }
});

// 8. Club Head: Accept or Decline applicant
app.post("/api/handle-application", (req, res, next) => {
  try {
    const b = req.body;
    const head = findAdmin(b.identifier, b.password);
    if (!head) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const records = readFile(getClubFile(head.club_name), []);
    const updated = [];
    for (const record of records) {
      if (record.usn === b.applicant_usn) {
        if (b.decision === "accept") {
          updated.push({ ...record, status: "accepted", joined_at: new Date().toISOString() });
        }
      } else {
        updated.push(record);
      }
    }

    saveFile(getClubFile(head.club_name), updated);
    saveAcceptedMembersPdf(head.club_name, updated);
    res.json(getHeadDashboardData(head));
  } catch (err) {
    next(err);
  }
});

// 9. Club Head: Remove accepted member
app.post("/api/remove-member", (req, res, next) => {
  try {
    const b = req.body;
    const head = findAdmin(b.identifier, b.password);
    if (!head) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const records = readFile(getClubFile(head.club_name), []);
    const updated = records.filter((r) => r.usn !== b.member_usn);

    saveFile(getClubFile(head.club_name), updated);
    saveAcceptedMembersPdf(head.club_name, updated);
    res.json(getHeadDashboardData(head));
  } catch (err) {
    next(err);
  }
});

// 9C. Club Head: Store & download Accepted Club Members PDF
app.post("/api/members-pdf", (req, res, next) => {
  try {
    const b = req.body;
    const head = findAdmin(b.identifier, b.password);
    if (!head) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const records = readFile(getClubFile(head.club_name), []);
    const pdfPath = saveAcceptedMembersPdf(head.club_name, records);
    const fileName = path.basename(pdfPath);

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
    res.sendFile(pdfPath);
  } catch (err) {
    next(err);
  }
});

// 9B. Club Head: Edit or transfer Club Head details on resignation
app.post("/api/update-head", (req, res, next) => {
  try {
    const b = req.body;
    const admins = readFile(ADMINS_FILE, []);
    const id = String(b.identifier || "").trim().toLowerCase();
    const pass = String(b.password || "").trim();
    const head = admins.find(
      (a) => (a.email.toLowerCase() === id || a.usn.toLowerCase() === id) && a.password === pass
    );

    if (!head) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const newName = String(b.new_name || "").trim();
    const newUsn = String(b.new_usn || "").trim().toUpperCase();
    const newEmail = String(b.new_email || "").trim().toLowerCase();
    const newPassword = String(b.new_password || "").trim();

    if (!newName || !newUsn || !newEmail) {
      return res.status(400).json({ error: "New Club Head Name, USN, and Email are required." });
    }
    if (!isCollegeEmail(newEmail)) {
      return res.status(403).json({ error: "Email must end with @kletech.ac.in" });
    }
    if (newPassword && newPassword.length < 4) {
      return res.status(400).json({ error: "New password must be at least 4 characters." });
    }

    const conflict = admins.some(
      (a) => a.club_name !== head.club_name && (a.email.toLowerCase() === newEmail || a.usn.toUpperCase() === newUsn)
    );
    if (conflict) {
      return res.status(400).json({ error: "Another club already has this Email or USN registered." });
    }

    head.admin_name = newName;
    head.usn = newUsn;
    head.email = newEmail;
    if (newPassword) {
      head.password = newPassword;
    }

    saveFile(ADMINS_FILE, admins);
    res.json({
      message: `Club Head details updated to ${head.admin_name} (${head.email}).`,
      ...getHeadDashboardData(head)
    });
  } catch (err) {
    next(err);
  }
});

// 10. Student: Google Sign In
app.post("/api/google-login", async (req, res, next) => {
  try {
    const token = req.body.access_token;
    if (!token) {
      return res.status(400).json({ error: "Missing Google login token." });
    }

    const googleRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${token}` }
    });
    const payload = await googleRes.json();

    if (!payload || !payload.email) {
      return res.status(401).json({ error: "Invalid Google login." });
    }

    const email = payload.email.trim().toLowerCase();
    if (!isCollegeEmail(email)) {
      return res.status(403).json({ error: "Please use your @kletech.ac.in email." });
    }

    const usn = req.body.usn && req.body.usn.trim()
      ? req.body.usn.trim().toUpperCase()
      : email.split("@")[0].toUpperCase();

    const student = {
      student_name: payload.name || usn,
      usn,
      email
    };

    const list = readFile(STUDENTS_FILE, []);
    const existing = list.find((s) => s.email === email);
    if (existing) {
      existing.usn = usn;
      existing.last_login = new Date().toISOString();
    } else {
      list.push({
        student_name: student.student_name,
        usn,
        email,
        last_login: new Date().toISOString()
      });
    }
    saveFile(STUDENTS_FILE, list);

    res.json({ message: "Login successful!", student });
  } catch (err) {
    next(err);
  }
});

// 11. Student: Record offline test application
app.post("/api/apply", (req, res, next) => {
  try {
    const b = req.body;
    if (!b.student_name || !b.usn || !b.email || !b.club_name) {
      return res.status(400).json({ error: "Please login first." });
    }
    if (!ALL_CLUBS.includes(b.club_name)) {
      return res.status(400).json({ error: "Invalid club selected." });
    }

    const email = String(b.email).trim().toLowerCase();
    if (!isCollegeEmail(email)) {
      return res.status(403).json({ error: "Only @kletech.ac.in emails can apply." });
    }

    const usn = String(b.usn).trim().toUpperCase();
    const records = readFile(getClubFile(b.club_name), []);

    const existing = records.find((r) => r.usn === usn || r.email === email);
    if (existing) {
      return res.json({ status: existing.status, message: "Already applied." });
    }

    records.push({
      student_name: String(b.student_name).trim(),
      usn,
      email,
      club_name: b.club_name,
      status: "pending",
      applied_at: new Date().toISOString()
    });

    saveFile(getClubFile(b.club_name), records);
    res.json({ status: "pending", message: "Application recorded!" });
  } catch (err) {
    next(err);
  }
});

// 12. Student: Status map for homepage badges
app.get("/api/student-status", (req, res, next) => {
  try {
    const email = String(req.query.email || "").trim().toLowerCase();
    const usn = String(req.query.usn || "").trim().toUpperCase();
    const statusMap = {};

    if (email) {
      for (const club of ALL_CLUBS) {
        const records = readFile(getClubFile(club), []);
        const found = records.find(
          (r) => r.email.toLowerCase() === email || (usn && r.usn.toUpperCase() === usn)
        );
        if (found) {
          statusMap[club] = found.status || "accepted";
        }
      }
    }

    res.json({ status_map: statusMap });
  } catch (err) {
    next(err);
  }
});

// 404 Handler for unknown API routes
app.use("/api/*", (req, res) => {
  res.status(404).json({ error: "API endpoint not found." });
});

// Global Error Handler
app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    return res.status(400).json({ error: "Invalid JSON payload." });
  }
  console.error("Server Error:", err);
  res.status(500).json({ error: "Server error while processing request." });
});

app.listen(PORT, () => {
  console.log(`KLE Clubs server running at http://localhost:${PORT}`);
});
