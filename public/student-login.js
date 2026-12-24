const CLIENT_ID = "569900198066-2ff35ase3p649sqckmnmhbd7grd7pq9e.apps.googleusercontent.com";
const statusMsg = document.getElementById("statusMsg");

function showMessage(text, isError) {
  statusMsg.textContent = text;
  statusMsg.className = isError ? "status-box msg-err" : "status-box msg-ok";
}

document.getElementById("student-signin-form").addEventListener("submit", (e) => {
  e.preventDefault();
  if (!window.google || !window.google.accounts) {
    showMessage("Google script is loading. Try again in 1 second.", true);
    return;
  }

  const client = google.accounts.oauth2.initTokenClient({
    client_id: CLIENT_ID,
    scope: "openid email profile",
    hosted_domain: "kletech.ac.in",
    prompt: "select_account",
    callback: async (response) => {
      if (response.error) {
        showMessage(`Login error: ${response.error}`, true);
        return;
      }

      try {
        const usn = document.getElementById("usnInput").value.trim();
        const res = await fetch("/api/google-login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ access_token: response.access_token, usn })
        });

        const data = await res.json();
        if (!res.ok) {
          showMessage(data.error || "Login failed.", true);
          return;
        }

        localStorage.setItem("kle_student", JSON.stringify(data.student));
        showMessage(`Verified as ${data.student.email}! Redirecting...`, false);
        setTimeout(() => {
          window.location.href = "front.html#clubs";
        }, 800);
      } catch (err) {
        console.error("Google sign-in error:", err);
        showMessage("Unable to connect to the server. Please check if the server is running.", true);
      }
    }
  });

  client.requestAccessToken();
});

const userGreeting = document.getElementById("user-greeting");
const logoutBtn = document.getElementById("logout-btn");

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
    logoutBtn.style.display = "inline-block";
    showMessage(`Signed in as ${savedUser.email}. Click Logout when you want to sign out.`, false);
  } else {
    userGreeting.textContent = "Not signed in";
    logoutBtn.style.display = "none";
  }
}

logoutBtn.addEventListener("click", () => {
  localStorage.removeItem("kle_student");
  updateTopBar();
  showMessage("Logged out. Sign in with your @kletech.ac.in account above.", false);
});

updateTopBar();
