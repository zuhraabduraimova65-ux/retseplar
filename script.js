function showPage(id) {
  document.querySelectorAll(".page").forEach(page => {
    page.classList.toggle("active", page.id === id);
  });
  document.querySelectorAll(".nav a").forEach(link => {
    link.classList.toggle("active", link.dataset.page === id);
  });
  window.scrollTo(0, 0);
}

document.querySelectorAll("[data-page]").forEach(link => {
  link.addEventListener("click", event => {
    event.preventDefault();
    showPage(link.dataset.page);
  });
});

document.querySelectorAll(".search").forEach(form => {
  form.addEventListener("submit", event => {
    event.preventDefault();
    const query = form.querySelector("input").value.trim().toLowerCase();
    showPage("recipes");
    filterRecipes(query, "Barchasi");
  });
});

document.querySelectorAll(".chip, .category").forEach(button => {
  button.addEventListener("click", () => {
    const buttons = button.classList.contains("chip")
      ? document.querySelectorAll(".chip")
      : document.querySelectorAll(".category");
    buttons.forEach(item => item.classList.remove("active"));
    button.classList.add("active");
    if (button.classList.contains("chip")) {
      const category = button.textContent.trim();
      filterRecipes("", category);
    } else {
      filterRecipes("", button.textContent.trim());
    }
  });
});

function getSavedRecipes() {
  try {
    return JSON.parse(localStorage.getItem("mazali.saved") || "[]");
  } catch {
    return [];
  }
}

function saveSavedRecipes(names) {
  localStorage.setItem("mazali.saved", JSON.stringify(names));
  renderSavedRecipes();
}

async function api(path, options = {}) {
  const apiBase = window.location.protocol === "file:"
    ? "http://127.0.0.1:3000"
    : "";
  const token = localStorage.getItem("mazali.token");
  const response = await fetch(`${apiBase}${path}`, {
    credentials: "include",
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "So‘rovni bajarib bo‘lmadi.");
  return data;
}

let currentUser = null;
let recipes = [];

function escapeHtml(value) {
  return String(value == null ? "" : value).replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

function recipeCardMarkup(recipe) {
  const category = escapeHtml(recipe.category);
  return `<article class="recipe-card" data-detail="${escapeHtml(recipe.name)}">
    <div class="card-image">
      <img src="${escapeHtml(recipe.image)}" alt="${escapeHtml(recipe.name)}">
      <button class="bookmark" aria-label="Saqlash">♧</button>
    </div>
    <div class="card-body">
      <span class="tag${recipe.category === "Nonushta" ? " green" : ""}">${category.toLocaleUpperCase("uz")}</span>
      <h3>${escapeHtml(recipe.name)}</h3>
      <p class="meta">${Number(recipe.minutes)} daqiqa · Oson</p>
      <a href="#" data-detail="${escapeHtml(recipe.name)}">Retseptni ko‘rish →</a>
    </div>
  </article>`;
}

function renderRecipes() {
  const recipeGrid = document.querySelector("#recipes .recipe-grid");
  const featureGrid = document.querySelector(".feature-grid");
  if (!recipeGrid || !featureGrid) return;

  recipeGrid.innerHTML = recipes.map(recipeCardMarkup).join("");
  featureGrid.innerHTML = recipes.slice(0, 2).map(recipe => `
    <article class="feature-card" data-detail="${escapeHtml(recipe.name)}">
      <img src="${escapeHtml(recipe.image)}" alt="${escapeHtml(recipe.name)}">
      <div class="feature-body">
        <span class="tag${recipe.category === "Nonushta" ? " green" : ""}">${escapeHtml(recipe.category.toLocaleUpperCase("uz"))}</span>
        <h3>${escapeHtml(recipe.name)}</h3>
        <p class="meta">${Number(recipe.minutes)} daqiqa · Oson</p>
        <p>${escapeHtml(recipe.description)}</p>
        <a href="#" data-detail="${escapeHtml(recipe.name)}">Retseptni ko‘rish →</a>
      </div>
    </article>`).join("");
  recipeGrid.querySelectorAll(".bookmark").forEach(button => {
    bindBookmarkState(button, getSavedRecipes().includes(button.closest(".recipe-card").dataset.detail));
  });
  const count = document.querySelector(".results-count");
  if (count) count.textContent = `${recipes.length} ta retsept`;
  renderSavedRecipes();
}

async function loadRecipes() {
  const data = await api("/api/recipes");
  recipes = data.recipes;
  renderRecipes();
}

function bindBookmarkState(button, saved) {
  button.classList.toggle("saved", saved);
  button.textContent = saved ? "★" : "♧";
  button.setAttribute("aria-pressed", String(saved));
}

document.addEventListener("click", event => {
  const bookmark = event.target.closest(".bookmark");
  if (bookmark) {
    event.preventDefault();
    event.stopPropagation();
    const card = bookmark.closest(".recipe-card");
    const name = card && card.dataset.detail;
    if (!name) return;
    if (!currentUser) {
      openAuth(false);
      return;
    }
    const names = getSavedRecipes();
    const isSaved = names.includes(name);
    api(`/api/saved/${encodeURIComponent(name)}`, {
      method: isSaved ? "DELETE" : "PUT",
    }).then(() => {
      const nextNames = isSaved ? names.filter(savedName => savedName !== name) : [...names, name];
      saveSavedRecipes(nextNames);
      document.querySelectorAll(".bookmark").forEach(button => {
        const recipeCard = button.closest(".recipe-card");
        if (recipeCard && recipeCard.dataset.detail === name) bindBookmarkState(button, !isSaved);
      });
    }).catch(error => window.alert(error.message));
    return;
  }

  const detailLink = event.target.closest("[data-detail]");
  if (!detailLink) return;
  event.preventDefault();
  const recipe = recipes.find(item => item.name === detailLink.dataset.detail);
  if (!recipe) return;
  const pageId = recipe.name === "Avokadoli tost" ? "avocado-detail" : "detail";
  const page = document.getElementById(pageId);
  page.querySelector(".detail-photo img").src = recipe.image;
  page.querySelector(".detail-photo img").alt = recipe.name;
  page.querySelector(".detail-photo span").textContent = recipe.category;
  page.querySelector(".detail-card h1").textContent = recipe.name;
  page.querySelector(".detail-desc").textContent = recipe.description;
  page.querySelector(".detail-card .stats strong").textContent = `${recipe.minutes} daqiqa`;
  page.querySelector(".breadcrumb b").textContent = recipe.name;
  const hasStaticInstructions = recipe.name === "Tovuqli tako" || recipe.name === "Avokadoli tost";
  page.querySelector(".detail-card h3").hidden = !hasStaticInstructions;
  page.querySelector(".ingredients").hidden = !hasStaticInstructions;
  page.querySelector(".detail-button").hidden = !hasStaticInstructions;
  showPage(pageId);
});

function filterRecipes(query, category) {
  const cards = document.querySelectorAll("#recipes .recipe-card");
  let visibleCount = 0;

  cards.forEach(card => {
    const name = card.dataset.detail;
    const text = card.textContent.toLowerCase();
    const matchesQuery = !query || name.toLowerCase().includes(query) || text.includes(query);
    const recipe = recipes.find(item => item.name === name);
    const cardCategory = recipe ? recipe.category : "";
    const matchesCategory = category === "Barchasi" || cardCategory === category;
    const visible = matchesQuery && matchesCategory;
    card.style.display = visible ? "" : "none";
    if (visible) visibleCount += 1;
  });

  const count = document.querySelector(".results-count");
  if (count) {
    count.textContent = visibleCount === 0
      ? "Mos retsept topilmadi"
      : `${visibleCount} ta oson va shirin o‘zbek oshxonasi retsepti`;
  }
}

function renderSavedRecipes() {
  const grid = document.querySelector("#saved-grid");
  if (!grid) return;
  const names = getSavedRecipes();
  grid.innerHTML = "";

  if (!names.length) {
    grid.innerHTML = '<p class="saved-empty">Hozircha saqlangan retsept yo‘q.</p>';
    return;
  }

  names.forEach(name => {
    const recipe = recipes.find(item => item.name === name);
    if (!recipe) return;
    grid.insertAdjacentHTML("beforeend", recipeCardMarkup(recipe));
  });
  grid.querySelectorAll(".bookmark").forEach(button => bindBookmarkState(button, true));
}

renderSavedRecipes();

const backdrop = document.getElementById("auth-backdrop");
const modal = document.querySelector(".auth-modal");
let registerMode = false;

function openAuth(isRegister) {
  registerMode = isRegister;
  modal.classList.toggle("register", isRegister);
  document.getElementById("auth-name").required = isRegister;
  document.getElementById("auth-title").textContent = isRegister ? "Hisob yarating" : "Hisobingizga kiring";
  document.getElementById("auth-subtitle").textContent = isRegister
    ? "Mazali retseptlar dunyosiga qo‘shiling."
    : "Retseptlarni saqlang va yoqtirganlaringizni kuzating.";
  document.querySelector(".auth-submit").textContent = isRegister ? "Ro‘yxatdan o‘tish" : "Kirish";
  document.getElementById("auth-switch-text").textContent = isRegister ? "Hisobingiz bormi?" : "Hisobingiz yo‘qmi?";
  document.getElementById("auth-switch").textContent = isRegister ? "Kirish" : "Ro‘yxatdan o‘tish";
  document.getElementById(isRegister ? "auth-name" : "auth-email").focus();
  backdrop.classList.add("open");
  backdrop.setAttribute("aria-hidden", "false");
  document.body.classList.add("auth-open");
}

function closeAuth() {
  backdrop.classList.remove("open");
  backdrop.setAttribute("aria-hidden", "true");
  document.body.classList.remove("auth-open");
}

document.getElementById("open-login").addEventListener("click", async () => {
  if (currentUser) {
    try {
      await api("/api/logout", { method: "POST", body: "{}" });
      currentUser = null;
      localStorage.removeItem("mazali.token");
      saveSavedRecipes([]);
      updateUserNavigation();
    } catch (error) {
      window.alert(error.message);
    }
  } else {
    openAuth(false);
  }
});
document.getElementById("open-register").addEventListener("click", () => openAuth(true));
document.getElementById("auth-close").addEventListener("click", closeAuth);
document.getElementById("auth-switch").addEventListener("click", () => openAuth(!registerMode));
document.querySelector(".auth-brand").addEventListener("click", closeAuth);
backdrop.addEventListener("click", event => {
  if (event.target === backdrop) closeAuth();
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape") closeAuth();
});
document.getElementById("auth-form").addEventListener("submit", async event => {
  event.preventDefault();
  const submitButton = event.currentTarget.querySelector(".auth-submit");
  submitButton.disabled = true;
  try {
    if (registerMode) {
      const data = await api("/api/register", {
        method: "POST",
        body: JSON.stringify({
          name: document.getElementById("auth-name").value,
          email: document.getElementById("auth-email").value,
          password: document.getElementById("auth-password").value,
        }),
      });
      currentUser = data.user;
      localStorage.setItem("mazali.token", data.token);
    } else {
      const data = await api("/api/login", {
        method: "POST",
        body: JSON.stringify({
          email: document.getElementById("auth-email").value,
          password: document.getElementById("auth-password").value,
        }),
      });
      currentUser = data.user;
      localStorage.setItem("mazali.token", data.token);
    }
    const saved = await api("/api/saved");
    saveSavedRecipes(saved.names);
    updateUserNavigation();
    closeAuth();
    showPage("saved");
  } catch (error) {
    window.alert(error.message);
  } finally {
    submitButton.disabled = false;
  }
});

function updateUserNavigation() {
  const loginButton = document.getElementById("open-login");
  const registerButton = document.getElementById("open-register");
  const adminNav = document.getElementById("admin-nav");
  if (currentUser) {
    loginButton.textContent = "Chiqish";
    registerButton.textContent = currentUser.name;
    registerButton.disabled = true;
    if (adminNav) adminNav.style.display = "flex";
  } else {
    loginButton.textContent = "Kirish";
    registerButton.textContent = "Ro‘yxatdan o‘tish";
    registerButton.disabled = false;
    if (adminNav) adminNav.style.display = "flex";
  }
}

async function syncSession() {
  try {
    const session = await api("/api/me");
    currentUser = session.user;
    if (currentUser) {
      const saved = await api("/api/saved");
      saveSavedRecipes(saved.names);
    } else {
      saveSavedRecipes([]);
    }
  } catch {
    currentUser = null;
  }
  updateUserNavigation();
}

loadRecipes().catch(error => {
  const count = document.querySelector(".results-count");
  if (count) count.textContent = error.message;
  console.error("Retseptlarni yuklab bo‘lmadi:", error);
});
syncSession();
