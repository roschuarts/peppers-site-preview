(() => {
  const FRAME_COUNT = 94;
  const CONCURRENCY = 8;
  const SMOOTHING = 16;

  const section = document.querySelector(".scroll-film");
  const canvas = document.querySelector("#hero-sequence");
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
  const frames = new Array(FRAME_COUNT).fill(null);
  let targetProgress = 0;
  let currentProgress = 0;
  let lastRenderedIndex = -1;
  let needsRedraw = true;
  let rafId = null;
  let lastFrameTime = performance.now();

  const frameUrl = (index) => `./rolagem/frames/frame_${String(index + 1).padStart(4, "0")}.webp`;

  function resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.floor(canvas.clientWidth * dpr));
    const height = Math.max(1, Math.floor(canvas.clientHeight * dpr));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      needsRedraw = true;
      scheduleRender();
    }
  }

  function findClosestLoadedFrame(targetIndex) {
    if (frames[targetIndex]) return targetIndex;
    for (let offset = 1; offset < FRAME_COUNT; offset += 1) {
      if (targetIndex - offset >= 0 && frames[targetIndex - offset]) return targetIndex - offset;
      if (targetIndex + offset < FRAME_COUNT && frames[targetIndex + offset]) return targetIndex + offset;
    }
    return -1;
  }

  function drawFrame(index) {
    const resolvedIndex = findClosestLoadedFrame(index);
    if (resolvedIndex === -1) return;

    const image = frames[resolvedIndex];
    const scale = Math.max(canvas.width / image.width, canvas.height / image.height);
    const drawW = image.width * scale;
    const drawH = image.height * scale;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, (canvas.width - drawW) / 2, (canvas.height - drawH) / 2, drawW, drawH);
    lastRenderedIndex = resolvedIndex;
    needsRedraw = false;
  }

  function updateTargetFromScroll() {
    const bounds = section.getBoundingClientRect();
    const scrollRange = Math.max(1, section.offsetHeight - window.innerHeight);
    targetProgress = Math.min(1, Math.max(0, -bounds.top / scrollRange));
    scheduleRender();
  }

  function tick(now) {
    rafId = null;
    const dt = Math.min(Math.max((now - lastFrameTime) / 1000, 0), 0.05);
    lastFrameTime = now;

    const diff = targetProgress - currentProgress;
    if (Math.abs(diff) < 0.00015) currentProgress = targetProgress;
    else currentProgress += diff * (1 - Math.exp(-SMOOTHING * dt));

    const frameIndex = Math.min(FRAME_COUNT - 1, Math.max(0, Math.round(currentProgress * (FRAME_COUNT - 1))));
    if (needsRedraw || frameIndex !== lastRenderedIndex) drawFrame(frameIndex);
    if (currentProgress !== targetProgress) scheduleRender();
  }

  function scheduleRender() {
    if (rafId !== null) return;
    lastFrameTime = performance.now();
    rafId = requestAnimationFrame(tick);
  }

  async function decodeFrame(index) {
    const url = frameUrl(index);
    if (typeof createImageBitmap === "function") {
      const response = await fetch(url, { cache: "force-cache" });
      if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
      frames[index] = await createImageBitmap(await response.blob());
    } else {
      const image = new Image();
      image.decoding = "async";
      image.src = url;
      await image.decode();
      frames[index] = image;
    }

    const currentTargetIndex = Math.round(currentProgress * (FRAME_COUNT - 1));
    if (index === currentTargetIndex || lastRenderedIndex === -1) {
      needsRedraw = true;
      scheduleRender();
    }
  }

  async function preloadAllFrames() {
    const initialIndex = Math.min(FRAME_COUNT - 1, Math.max(0, Math.round(targetProgress * (FRAME_COUNT - 1))));
    try { await decodeFrame(initialIndex); } catch (_) { /* Continue with remaining frames. */ }

    const queue = Array.from({ length: FRAME_COUNT }, (_, index) => index).filter((index) => index !== initialIndex);
    let cursor = 0;
    async function worker() {
      while (cursor < queue.length) {
        const index = queue[cursor++];
        try { await decodeFrame(index); } catch (_) { /* A missing frame does not stop the sequence. */ }
      }
    }
    await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  }

  window.addEventListener("scroll", updateTargetFromScroll, { passive: true });
  window.addEventListener("resize", resizeCanvas, { passive: true });
  window.addEventListener("resize", updateTargetFromScroll, { passive: true });
  resizeCanvas();
  updateTargetFromScroll();
  preloadAllFrames();
})();

const revealItems = document.querySelectorAll(".reveal");
if ("IntersectionObserver" in window) {
  const revealObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.14, rootMargin: "0px 0px -35px 0px" });
  revealItems.forEach((item) => revealObserver.observe(item));
} else {
  revealItems.forEach((item) => item.classList.add("is-visible"));
}

// Use the uploaded logo when it is present; keep a clean text mark in the meantime.
document.querySelectorAll(".wordmark").forEach((brand) => {
  const image = brand.querySelector(".brand-logo-image");
  const fallback = brand.querySelector(".wordmark-fallback");
  if (!image || !fallback) return;
  const showFallback = () => {
    image.hidden = true;
    fallback.hidden = false;
  };
  image.addEventListener("error", showFallback, { once: true });
  if (image.complete && image.naturalWidth === 0) showFallback();
});

// Expand the focused or hovered project; flex distributes the remaining width.
const projectPanels = document.querySelectorAll(".js-paineis .p");
function openProjectPanel(activePanel) {
  const siblings = activePanel.closest(".js-paineis").querySelectorAll(".p");
  siblings.forEach((panel) => {
    const isActive = panel === activePanel;
    panel.classList.toggle("aberto", isActive);
    panel.setAttribute("aria-expanded", String(isActive));
  });
}
projectPanels.forEach((panel) => {
  panel.addEventListener("mouseenter", () => openProjectPanel(panel));
  panel.addEventListener("focus", () => openProjectPanel(panel));
  panel.addEventListener("click", () => openProjectPanel(panel));
});

const projectTrack = document.querySelector(".project-track");
const projectPages = [...document.querySelectorAll(".project-page")];
const previousProjects = document.querySelector(".project-arrow.previous");
const nextProjects = document.querySelector(".project-arrow.next");
function updateProjectControls() {
  if (!projectTrack || projectPages.length < 2) return;
  const page = Math.round(projectTrack.scrollLeft / projectTrack.clientWidth);
  previousProjects.disabled = page <= 0;
  nextProjects.disabled = page >= projectPages.length - 1;
}
previousProjects.addEventListener("click", () => {
  projectTrack.scrollTo({ left: 0, behavior: "smooth" });
});
nextProjects.addEventListener("click", () => {
  projectTrack.scrollTo({ left: projectTrack.clientWidth, behavior: "smooth" });
});
projectTrack.addEventListener("scroll", updateProjectControls, { passive: true });
window.addEventListener("resize", updateProjectControls, { passive: true });
updateProjectControls();

// Reveal the services section through a growing circular mask as it enters view.
const servicesSection = document.querySelector(".js-mask-reveal");
const header = document.querySelector(".site-header");
let scrollUiFrame = null;
function updateScrollUi() {
  scrollUiFrame = null;
  header.classList.toggle("is-compact", window.scrollY > 80);
  if (servicesSection) {
    const bounds = servicesSection.getBoundingClientRect();
    const viewport = window.innerHeight || 800;
    let progress = 0;
    if (bounds.top >= 0 && bounds.top < viewport) progress = (viewport - bounds.top) / viewport;
    else if (bounds.top < 0 && bounds.bottom > viewport) progress = 1;
    else if (bounds.bottom > 0 && bounds.bottom <= viewport) progress = bounds.bottom / viewport;
    progress = Math.max(0, Math.min(1, progress));
    servicesSection.style.setProperty("--mask-progress", progress.toFixed(3));
  }
}
function queueScrollUiUpdate() {
  if (scrollUiFrame === null) scrollUiFrame = requestAnimationFrame(updateScrollUi);
}
window.addEventListener("scroll", queueScrollUiUpdate, { passive: true });
window.addEventListener("resize", queueScrollUiUpdate, { passive: true });
updateScrollUi();

// Let the blog artwork fade in once the card reaches the center of the screen.
const readingCard = document.querySelector(".reading-card");
const readingImage = document.querySelector(".reading-image");
if (readingCard && readingImage) {
  readingImage.addEventListener("error", () => readingCard.classList.add("image-missing"), { once: true });
  if ("IntersectionObserver" in window) {
    const readingObserver = new IntersectionObserver((entries, observer) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          readingCard.classList.add("is-centered");
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.05, rootMargin: "-30% 0px -30% 0px" });
    readingObserver.observe(readingCard);
  } else {
    readingCard.classList.add("is-centered");
  }
}

const menuToggle = document.querySelector(".menu-toggle");
const menu = document.querySelector(".main-nav");
menuToggle.addEventListener("click", () => {
  const isOpen = menuToggle.getAttribute("aria-expanded") === "true";
  menuToggle.setAttribute("aria-expanded", String(!isOpen));
  menuToggle.setAttribute("aria-label", isOpen ? "Abrir menu" : "Fechar menu");
  menu.classList.toggle("is-open", !isOpen);
});
menu.querySelectorAll("a").forEach((link) => link.addEventListener("click", () => {
  menuToggle.setAttribute("aria-expanded", "false");
  menuToggle.setAttribute("aria-label", "Abrir menu");
  menu.classList.remove("is-open");
}));
