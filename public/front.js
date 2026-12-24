const CLIENT_ID = "569900198066-2ff35ase3p649sqckmnmhbd7grd7pq9e.apps.googleusercontent.com";

const userGreeting = document.getElementById("user-greeting");
const authLink = document.getElementById("auth-link");
const logoutBtn = document.getElementById("logout-btn");
const clubsGrid = document.getElementById("clubsGrid");
const eventsGrid = document.getElementById("eventsGrid");
const loginPopup = document.getElementById("loginPopup");
const loginMsg = document.getElementById("loginMsg");

const CLUBS = [
  { name: "Dance Club", category: "Cultural Clubs", emoji: "💃", desc: "Classical, contemporary, hip-hop, and folk choreography." },
  { name: "Music Club", category: "Cultural Clubs", emoji: "🎸", desc: "Vocalists, bands, acoustic nights, and live concerts." },
  { name: "Drama Club", category: "Cultural Clubs", emoji: "🎭", desc: "Stage theatre, street plays (Nukkad Natak), and mime." },
  { name: "Wordsworth (Literary Club)", category: "Cultural Clubs", emoji: "✒️", desc: "Debates, quizzes, poetry slams, and creative writing." },
  { name: "Kannada Balaga", category: "Cultural Clubs", emoji: "🪔", desc: "Kannada heritage, folk arts, and Rajyotsava fests." },
  { name: "IEEE", category: "Technical Clubs", emoji: "⚡", desc: "Research papers, symposiums, and technical workshops." },
  { name: "IUCEE", category: "Technical Clubs", emoji: "🌐", desc: "Interdisciplinary engineering projects and sustainability." },
  { name: "Code Club", category: "Technical Clubs", emoji: "💻", desc: "Competitive programming, DSA, web apps, and hackathons." },
  { name: "Data Science", category: "Technical Clubs", emoji: "📊", desc: "Artificial Intelligence, Machine Learning, and Kaggle." },
  { name: "Aerokle", category: "Technical Clubs", emoji: "✈️", desc: "RC aircraft, autonomous UAVs, and multi-rotor drones." },
  { name: "Rocketry", category: "Technical Clubs", emoji: "🚀", desc: "Model rockets, avionics, flight computers, and payloads." },
  { name: "Motorsports", category: "Technical Clubs", emoji: "🏎️", desc: "Design and race BAJA ATVs, Formula, and Electric Vehicles." },
  { name: "Higher Studies", category: "Academic Clubs", emoji: "🎓", desc: "Preparation and guidance for GATE, GRE, CAT, and MS." },
  { name: "Make in BVB", category: "Academic Clubs", emoji: "🛠️", desc: "Hardware prototyping, 3D printing, and student startups." },
  { name: "Kletech Media", category: "Media & Communication", emoji: "🎬", desc: "Campus photography, filmmaking, and graphic design." },
  { name: "Defence", category: "Defence & National Service", emoji: "🛡️", desc: "SSB interview prep, fitness training, and CDS/AFCAT." }
];

let currentCategory = "ALL";
let statusMap = {};

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getSavedUser() {
  try {
    return JSON.parse(localStorage.getItem("kle_student") || "null");
  } catch {
    return null;
  }
}

function updateTopBar() {
  const savedUser = getSavedUser();
  if (savedUser && savedUser.email) {
    userGreeting.textContent = `Welcome, ${savedUser.student_name} (${savedUser.usn})`;
    authLink.style.display = "none";
    logoutBtn.style.display = "inline-block";
  } else {
    userGreeting.textContent = "Not signed in";
    authLink.style.display = "inline-block";
    logoutBtn.style.display = "none";
  }
}

logoutBtn.addEventListener("click", () => {
  localStorage.removeItem("kle_student");
  statusMap = {};
  updateTopBar();
  showClubs();
});

authLink.addEventListener("click", () => {
  loginMsg.textContent = "";
  loginMsg.className = "";
  loginPopup.style.display = "block";
});

document.getElementById("close-login-btn").addEventListener("click", () => {
  loginPopup.style.display = "none";
});

document.querySelectorAll(".filter-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    currentCategory = btn.dataset.category || "ALL";
    document.querySelectorAll(".filter-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    showClubs();
  });
});

function showClubs() {
  const filtered = currentCategory === "ALL"
    ? CLUBS
    : CLUBS.filter((club) => club.category === currentCategory);

  clubsGrid.innerHTML = filtered
    .map((club) => {
      let badge = "";
      if (statusMap[club.name] === "accepted") {
        badge = `<p><span class="status-ok">Official Member</span></p>`;
      } else if (statusMap[club.name] === "pending") {
        badge = `<p><span class="status-wait">Offline Test Pending</span></p>`;
      }

      return `
        <section class="module-card">
          <p><span class="badge-tag">${club.emoji} ${escapeHtml(club.category)}</span></p>
          <h2>${escapeHtml(club.name)}</h2>
          ${badge}
          <p>${escapeHtml(club.desc)}</p>
          <a href="club.html?club=${encodeURIComponent(club.name)}" class="action-btn">Open ${escapeHtml(club.name)}</a>
        </section>
      `;
    })
    .join("");
}

async function loadStudentStatus() {
  const savedUser = getSavedUser();
  if (!savedUser || !savedUser.email) return;

  try {
    const res = await fetch(
      `/api/student-status?email=${encodeURIComponent(savedUser.email)}&usn=${encodeURIComponent(savedUser.usn || "")}`
    );
    const data = await res.json();
    if (res.ok) {
      statusMap = data.status_map || {};
      showClubs();
    }
  } catch (err) {
    console.error("Student status load error:", err);
  }
}

async function loadEvents() {
  try {
    const res = await fetch("/api/events");
    const data = await res.json();
    if (!res.ok) {
      eventsGrid.innerHTML = `<p>${escapeHtml(data.error || "Could not load upcoming events.")}</p>`;
      return;
    }

    const events = data.events || [];
    if (!events.length) {
      eventsGrid.innerHTML = "<p>No upcoming events scheduled right now.</p>";
      return;
    }

    const itemsHtml = events
      .map(
        (ev) =>
          `<li><strong>${escapeHtml(ev.title)}</strong> (${escapeHtml(ev.club_name)}) – ${escapeHtml(ev.description)} | Venue: ${escapeHtml(ev.venue)} | Date: ${escapeHtml(ev.event_date)} ${escapeHtml(ev.event_time)}</li>`
      )
      .join("");

    eventsGrid.innerHTML = `<ul class="item-list">${itemsHtml}</ul>`;
  } catch (err) {
    console.error("Events load error:", err);
    eventsGrid.innerHTML = "<p>Unable to connect to the server. Please check if the server is running.</p>";
  }
}

document.getElementById("student-login-form").addEventListener("submit", (e) => {
  e.preventDefault();
  if (!window.google || !window.google.accounts) {
    loginMsg.textContent = "Google login is loading, please try again in 1 second.";
    loginMsg.className = "status-box msg-err";
    return;
  }

  const client = google.accounts.oauth2.initTokenClient({
    client_id: CLIENT_ID,
    scope: "openid email profile",
    hosted_domain: "kletech.ac.in",
    prompt: "select_account",
    callback: async (response) => {
      if (response.error) return;
      try {
        const usn = document.getElementById("usnInput").value.trim();
        const res = await fetch("/api/google-login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ access_token: response.access_token, usn })
        });
        const data = await res.json();
        if (!res.ok) {
          loginMsg.textContent = data.error || "Sign in failed.";
          loginMsg.className = "status-box msg-err";
          return;
        }
        localStorage.setItem("kle_student", JSON.stringify(data.student));
        updateTopBar();
        loginPopup.style.display = "none";
        await loadStudentStatus();
      } catch (err) {
        console.error("Login error:", err);
        loginMsg.textContent = "Unable to connect to the server.";
        loginMsg.className = "status-box msg-err";
      }
    }
  });

  client.requestAccessToken();
});

updateTopBar();
showClubs();
loadStudentStatus();
loadEvents();
