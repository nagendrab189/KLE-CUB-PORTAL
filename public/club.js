const CLIENT_ID = "569900198066-2ff35ase3p649sqckmnmhbd7grd7pq9e.apps.googleusercontent.com";

const userGreeting = document.getElementById("user-greeting");
const authLink = document.getElementById("auth-link");
const logoutBtn = document.getElementById("logout-btn");
const loginPopup = document.getElementById("loginPopup");
const loginMsg = document.getElementById("loginMsg");

const params = new URLSearchParams(window.location.search);
const currentClubName = params.get("club") || "Code Club";

const CLUB_EMOJIS = {
  "Dance Club": "💃", "Music Club": "🎸", "Drama Club": "🎭",
  "Wordsworth (Literary Club)": "✒️", "Kannada Balaga": "🪔", "IEEE": "⚡",
  "IUCEE": "🌐", "Code Club": "💻", "Data Science": "📊",
  "Aerokle": "✈️", "Rocketry": "🚀", "Motorsports": "🏎️",
  "Higher Studies": "🎓", "Make in BVB": "🛠️", "Kletech Media": "🎬", "Defence": "🛡️"
};

let clubData = {};
let memberCount = 0;
let studentStatus = null;
let openAfterLogin = false;

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getSafeHref(url) {
  const raw = String(url || "").trim();
  if (!raw) return null;
  const candidate = raw.startsWith("http://") || raw.startsWith("https://") ? raw : `https://${raw}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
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
  window.location.reload();
});

authLink.addEventListener("click", () => openLoginPopup(false));

document.getElementById("close-login-btn").addEventListener("click", () => {
  loginPopup.style.display = "none";
});

function openLoginPopup(redirectFlag) {
  openAfterLogin = redirectFlag;
  loginMsg.textContent = "";
  loginMsg.className = "";
  loginPopup.style.display = "block";
}

function showPointsList(elementId, items) {
  const ul = document.getElementById(elementId);
  if (!items || !items.length) {
    ul.innerHTML = "<li>No points added yet.</li>";
    return;
  }
  ul.innerHTML = items.map((point) => `<li>${escapeHtml(point)}</li>`).join("");
}

function showClubPage() {
  const primaryColor = clubData.theme_primary || "#8b1e24";
  const bgColor = clubData.theme_bg || "#f3ece2";
  const emoji = CLUB_EMOJIS[currentClubName] || "🏫";

  document.body.style.backgroundColor = bgColor;
  document.getElementById("clubHero").style.borderTop = `6px solid ${primaryColor}`;
  document.getElementById("clubNameHeading").style.color = primaryColor;

  document.title = `${currentClubName} - KLE TECH`;
  document.getElementById("navClubTitle").textContent = currentClubName.toUpperCase();
  document.getElementById("clubCatPill").textContent = clubData.category || "Club";
  document.getElementById("clubNameHeading").textContent = `${emoji} ${currentClubName}`;
  document.getElementById("clubTaglineText").textContent = clubData.tagline || "";
  document.getElementById("memberCountPill").textContent = `${memberCount} Accepted Members`;

  document.getElementById("aboutTitle").textContent = `About ${currentClubName}`;
  document.getElementById("aboutDescription").textContent = clubData.about || "";
  document.getElementById("offlineTestText").textContent = clubData.offline_test_info || "";

  let statusHtml = "";
  if (studentStatus === "accepted") {
    statusHtml = `<p><span class="status-ok">You are an Official Member of ${escapeHtml(currentClubName)}!</span></p>`;
  } else if (studentStatus === "pending") {
    statusHtml = `<p><span class="status-wait">Your application is pending approval.</span></p>`;
  }

  const safeLink = getSafeHref(clubData.registration_link);
  const regBox = document.getElementById("regLinkContainer");

  if (safeLink) {
    regBox.innerHTML = `
      ${statusHtml}
      <button type="button" id="apply-club-btn" class="action-btn" style="background-color:${escapeHtml(primaryColor)};">
        Open Offline Test Registration Form
      </button>
    `;
    document.getElementById("apply-club-btn").addEventListener("click", applyForClub);
  } else {
    regBox.innerHTML = statusHtml;
  }

  showPointsList("advantagesList", clubData.advantages);
  showPointsList("benefitsList", clubData.benefits);
}

async function applyForClub() {
  const targetUrl = getSafeHref(clubData.registration_link);
  if (!targetUrl) return;

  const savedUser = getSavedUser();
  if (!savedUser || !savedUser.email) {
    openLoginPopup(true);
    return;
  }

  window.open(targetUrl, "_blank", "noopener,noreferrer");

  try {
    await fetch("/api/apply", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        student_name: savedUser.student_name,
        usn: savedUser.usn,
        email: savedUser.email,
        club_name: currentClubName
      })
    });
    if (!studentStatus) {
      studentStatus = "pending";
      showClubPage();
    }
  } catch (err) {
    console.error("Apply error:", err);
  }
}

async function loadClubPage() {
  const savedUser = getSavedUser();
  const email = savedUser ? savedUser.email : "";
  const usn = savedUser ? savedUser.usn : "";

  try {
    const res = await fetch(
      `/api/club-page?club=${encodeURIComponent(currentClubName)}&email=${encodeURIComponent(email)}&usn=${encodeURIComponent(usn)}`
    );
    const data = await res.json();
    if (res.ok) {
      clubData = data.page || {};
      memberCount = data.accepted_members_count || 0;
      studentStatus = data.student_status;
      showClubPage();
    }
  } catch (err) {
    console.error("Club page load error:", err);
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
        await loadClubPage();

        if (openAfterLogin) {
          openAfterLogin = false;
          await applyForClub();
        }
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
loadClubPage();
