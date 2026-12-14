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

document.querySelectorAll("[data-detail]").forEach(link => {
  link.addEventListener("click", event => {
    event.preventDefault();
    if (link.dataset.detail === "Avokadoli tost") {
      showPage("avocado-detail");
    } else {
      showPage("detail");
    }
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

function bindBookmark(button) {
  const card = button.closest(".recipe-card");
  if (!card) return;
  const name = card.dataset.detail;
  const saved = getSavedRecipes().includes(name);
  button.classList.toggle("saved", saved);
  button.textContent = saved ? "★" : "♧";
  button.setAttribute("aria-pressed", String(saved));

  button.addEventListener("click", event => {
    event.stopPropagation();
    const names = getSavedRecipes();
    const nextNames = names.includes(name)
      ? names.filter(savedName => savedName !== name)
      : [...names, name];
    saveSavedRecipes(nextNames);

    document.querySelectorAll(".bookmark").forEach(other => {
      const otherCard = other.closest(".recipe-card");
      if (otherCard && otherCard.dataset.detail === name) bindBookmarkState(other, nextNames.includes(name));
    });
  });
}

function bindBookmarkState(button, saved) {
  button.classList.toggle("saved", saved);
  button.textContent = saved ? "★" : "♧";
  button.setAttribute("aria-pressed", String(saved));
}

document.querySelectorAll(".bookmark").forEach(bindBookmark);

function filterRecipes(query, category) {
  const cards = document.querySelectorAll("#recipes .recipe-card");
  let visibleCount = 0;

  cards.forEach(card => {
    const name = card.dataset.detail;
    const text = card.textContent.toLowerCase();
    const matchesQuery = !query || name.toLowerCase().includes(query) || text.includes(query);
    const cardCategory = name === "Avokadoli tost" ? "Nonushta" : "Tushlik";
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
    const sourceCard = document.querySelector(`#recipes .recipe-card[data-detail="${name}"]`);
    if (!sourceCard) return;
    const card = sourceCard.cloneNode(true);
    grid.appendChild(card);
  });

  grid.querySelectorAll(".bookmark").forEach(bindBookmark);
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

document.getElementById("open-login").addEventListener("click", () => openAuth(false));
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
document.getElementById("auth-form").addEventListener("submit", event => {
  event.preventDefault();
  closeAuth();
  showPage("saved");
});
