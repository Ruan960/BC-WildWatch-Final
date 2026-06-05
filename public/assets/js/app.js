/**
 * BC Wild Watch Application - Main JavaScript File
 * Live Netlify frontend + Render backend version
 */

// LIVE BACKEND API
const API_BASE_URL = "https://bc-wildwatch-backend.onrender.com/api";

// Scanner/model endpoints.
// These must exist on the Render backend, otherwise scanner will still show an error.
const MODEL_API_URL = `${API_BASE_URL}/predict`;
const GEMINI_FEEDBACK_API_URL = `${API_BASE_URL}/gemini-feedback`;

/**
 * LocalStorage management utility
 */
const store = {
  get(key, fallback = []) {
    return JSON.parse(localStorage.getItem(key) || JSON.stringify(fallback));
  },

  set(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  },

  push(key, value) {
    const items = store.get(key);
    items.unshift({
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      ...value
    });
    store.set(key, items);
    return items;
  }
};

function currentUser() {
  return JSON.parse(localStorage.getItem("bcww_user") || "null");
}

function setUser(user) {
  localStorage.setItem("bcww_user", JSON.stringify(user));
}

function signOut() {
  localStorage.removeItem("bcww_user");
  localStorage.removeItem("bcww_token");
  location.href = "index.html";
}

function flash(message, type = "success") {
  const box = document.querySelector("[data-flash]");
  if (!box) return;

  box.className = `rounded-xl border px-4 py-3 text-sm font-semibold ${
    type === "success"
      ? "bg-green-50 border-green-200 text-green-800"
      : "bg-red-50 border-red-200 text-red-800"
  }`;

  box.textContent = message;
  box.hidden = false;
}

function requireUser() {
  if (!currentUser()) {
    location.href = "login.html";
  }
}

function initLayout() {
  const user = currentUser();
  const authSlot = document.querySelector("[data-auth-slot]");
  const mobileAuthSlot = document.querySelector("[data-mobile-auth-slot]");
  const toggle = document.querySelector("[data-menu-toggle]");
  const menu = document.querySelector("[data-mobile-menu]");

  if (authSlot) {
    authSlot.innerHTML = user
      ? `<button class="text-sm font-bold hover:text-[#e60a18]" data-logout>Logout</button>`
      : `<a href="login.html" class="w-10 h-10 flex items-center justify-center rounded-full border border-slate-200 hover:bg-slate-50"><i data-lucide="user" class="w-6 h-6 text-slate-600"></i></a>`;
  }

  if (mobileAuthSlot) {
    mobileAuthSlot.innerHTML = user
      ? `<button class="font-bold py-2 text-left" data-logout>Logout</button>`
      : `<a href="login.html" class="font-bold py-2">Login</a>`;
  }

  document.querySelectorAll("[data-logout]").forEach((button) => {
    button.addEventListener("click", signOut);
  });

  if (toggle && menu) {
    toggle.addEventListener("click", () => menu.classList.toggle("hidden"));
  }

  if (window.lucide) lucide.createIcons();
}

/**
 * Signup now saves to MongoDB through Render backend
 */
function initSignup() {
  document.querySelector("[data-signup-form]")?.addEventListener("submit", async (event) => {
    event.preventDefault();

    const form = new FormData(event.target);
    const fullName = form.get("full_name").trim();
    const email = form.get("email").trim().toLowerCase();
    const password = form.get("password");
    const confirmPassword = form.get("confirm_password");

    if (password !== confirmPassword) {
      flash("Passwords do not match.", "error");
      return;
    }

    try {
      const response = await fetch(`${API_BASE_URL}/auth/signup`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          fullName,
          email,
          password,
          role: "student",
          campus: "Main Campus - Pretoria"
        })
      });

      const data = await response.json();

      if (!response.ok) {
        flash(data.message || "Failed to create account.", "error");
        return;
      }

      flash("Account created. You can sign in now.");
      setTimeout(() => (location.href = "login.html"), 700);
    } catch (error) {
      console.error("Signup error:", error);
      flash("Could not connect to the live backend.", "error");
    }
  });
}

/**
 * Login through Render backend
 */
function initLogin() {
  document.querySelector("[data-login-form]")?.addEventListener("submit", async (event) => {
    event.preventDefault();

    const form = new FormData(event.target);

    try {
      const response = await fetch(`${API_BASE_URL}/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          email: form.get("email").trim().toLowerCase(),
          password: form.get("password")
        })
      });

      const data = await response.json();

      if (!response.ok) {
        flash(data.message || "Invalid email or password.", "error");
        return;
      }

      localStorage.setItem("bcww_token", data.token || "");

      setUser({
        id: data.user?.id || data.user?._id,
        email: data.user.email,
        fullName: data.user.fullName,
        role: data.user.role
      });

      location.href = "index.html";
    } catch (error) {
      console.error("Login error:", error);
      flash("Something went wrong. Please try again.", "error");
    }
  });
}

/**
 * Report forms
 * These try to save through live backend.
 * If your backend route names differ, we can adjust them.
 */
function initReportForms() {
  document.querySelector("[data-sighting-form]")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    requireUser();

    const form = new FormData(event.target);
    const photoFile = form.get("photo");

    const reportData = {
      type: "sighting",
      userEmail: currentUser().email,
      campus: form.get("campus"),
      date: form.get("date"),
      time: form.get("time"),
      speciesGroup: form.get("species_group"),
      location: form.get("location") || form.get("detailed_location") || "",
      detailedLocation: form.get("detailed_location"),
      notes: form.get("notes"),
      photoName: photoFile && photoFile.name ? photoFile.name : null
    };

    try {
      const response = await fetch(`${API_BASE_URL}/reports`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("bcww_token") || ""}`
        },
        body: JSON.stringify(reportData)
      });

      if (!response.ok) throw new Error("Report save failed");

      event.target.reset();
      flash("Sighting report submitted successfully.");
    } catch (error) {
      console.error("Sighting save error:", error);

      // fallback for demo
      store.push("bcww_reports", reportData);
      event.target.reset();
      flash("Sighting saved locally. Backend report route may need checking.", "error");
    }
  });

  document.querySelector("[data-incident-form]")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    requireUser();

    const form = new FormData(event.target);
    const mediaFile = form.get("media");

    const reportData = {
      type: "incident",
      userEmail: currentUser().email,
      campus: form.get("campus"),
      buildingArea: form.get("building_area"),
      urgency: form.get("urgency"),
      situationDescription: form.get("situation_description"),
      peopleAtRisk: form.get("people_at_risk") || 0,
      mediaName: mediaFile && mediaFile.name ? mediaFile.name : null
    };

    try {
      const response = await fetch(`${API_BASE_URL}/reports`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("bcww_token") || ""}`
        },
        body: JSON.stringify(reportData)
      });

      if (!response.ok) throw new Error("Incident save failed");

      event.target.reset();
      flash("Incident report submitted successfully.");
    } catch (error) {
      console.error("Incident save error:", error);

      // fallback for demo
      store.push("bcww_reports", reportData);
      event.target.reset();
      flash("Incident saved locally. Backend report route may need checking.", "error");
    }
  });

  document.querySelector("[data-contact-form]")?.addEventListener("submit", (event) => {
    event.preventDefault();

    const form = new FormData(event.target);

    store.push("bcww_contacts", {
      name: form.get("name"),
      email: form.get("email"),
      subject: form.get("subject"),
      message: form.get("message")
    });

    event.target.reset();
    flash("Message saved.");
  });
}

/**
 * AI Safety Scanner
 */
function initPredictor() {
  const form = document.querySelector("[data-predictor-form]");
  if (!form) return;

  const fileInput = document.querySelector("[data-image-input]");
  const preview = document.querySelector("[data-preview]");
  const result = document.querySelector("[data-result]");
  const apiNotice = document.querySelector("[data-api-notice]");
  const feedback = document.querySelector("[data-ai-feedback]");

  fileInput.addEventListener("change", () => {
    const file = fileInput.files[0];
    if (!file) return;

    preview.src = URL.createObjectURL(file);
    preview.hidden = false;
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    const file = fileInput.files[0];

    if (!file) {
      flash("Please choose an image first.", "error");
      return;
    }

    const body = new FormData();
    body.append("image", file);

    result.innerHTML = `<p class="text-slate-500">Scanning image...</p>`;
    if (feedback) {
      feedback.innerHTML = `<p class="text-slate-400">Waiting for scanner result...</p>`;
    }

    try {
      const response = await fetch(MODEL_API_URL, {
        method: "POST",
        body
      });

      if (!response.ok) {
        throw new Error("Model request failed");
      }

      const data = await response.json();

      result.innerHTML = `
        <p class="text-slate-900">Classified as <b>${data.prediction || data.label || "Unknown"}</b></p>
        <p class="mt-2 text-sm text-slate-500">Confidence: ${data.confidence || "N/A"}</p>
      `;

      store.push("bcww_predictions", {
        fileName: file.name,
        prediction: data.prediction || data.label || "Unknown",
        confidence: data.confidence || "N/A"
      });

      await loadAiFeedback(file, data);
    } catch (error) {
      console.error("Scanner error:", error);

      result.innerHTML = `
        <p class="text-red-600 font-bold">Scanner endpoint is not connected yet.</p>
        <p class="mt-2 text-sm text-slate-500">
          The website is live, but the deployed backend still needs the scanner route:
          <code>POST /api/predict</code>.
        </p>
      `;

      if (feedback) {
        feedback.innerHTML = `
          <p class="text-slate-500">
            Safety feedback will work after the scanner backend endpoint is connected.
          </p>
        `;
      }

      if (apiNotice) apiNotice.hidden = false;
    }
  });

  async function loadAiFeedback(file, modelData) {
    if (!feedback) return;

    const body = new FormData();
    body.append("image", file);
    body.append("prediction", modelData.prediction || modelData.label || "");
    body.append("confidence", modelData.confidence || "");

    try {
      const response = await fetch(GEMINI_FEEDBACK_API_URL, {
        method: "POST",
        body
      });

      if (!response.ok) throw new Error("Gemini feedback request failed");

      const data = await response.json();

      feedback.innerHTML = `
        <h4 class="font-bold text-lg mb-2">${data.name || "Wildlife safety feedback"}</h4>
        <p class="mb-2"><strong>Danger Level:</strong> ${data.danger_level || data.dangerLevel || "Unknown"}</p>
        <p class="mb-2"><strong>Description:</strong> ${data.description || "No description returned."}</p>
        <p class="text-red-600"><strong>What to do if bitten:</strong> ${data.first_aid || data.firstAid || "Keep distance and contact campus security."}</p>
      `;
    } catch (error) {
      console.error("Gemini feedback error:", error);

      feedback.innerHTML = `
        <p class="text-slate-900 font-bold">Basic safety advice</p>
        <p class="mt-2 text-sm text-slate-500">
          Keep a safe distance, do not touch or chase the animal, warn nearby people,
          and report the sighting to campus security.
        </p>
      `;
    }
  }
}

function microsoftLogin() {
  window.location.href = `${API_BASE_URL}/auth/microsoft/login`;
}

document.addEventListener("DOMContentLoaded", () => {
  initLayout();
  initSignup();
  initLogin();
  initReportForms();
  initPredictor();
});