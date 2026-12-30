const cover = document.querySelector('#cover');
const invitation = document.querySelector('#invitation');
const form = document.querySelector('#rsvp-form');
const fields = form.querySelector('.form-fields');
const details = document.querySelector('#attendance-details');
const status = document.querySelector('#rsvp-status');

const hero = document.querySelector('.hero');
const musicToggle = document.querySelector('#music-toggle');
const music = document.querySelector('#wedding-music');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const openButton = document.querySelector('#open-invitation');

let openedInSession = false;
try {
  openedInSession = sessionStorage.getItem('invitation-envelope-opened') === 'yes';
} catch {
  // The invitation also works when storage is disabled.
}

if (!location.hash && !openedInSession) {
  invitation.inert = true;
  hero.classList.add('will-entrance');
  cover.hidden = false;
} else {
  musicToggle.hidden = false;
}

function finishEntrance() {
  if (cover.hidden) return;
  cover.hidden = true;
  invitation.inert = false;
  musicToggle.hidden = false;
  hero.querySelector('h1').focus({ preventScroll: true });
  try {
    sessionStorage.setItem('invitation-envelope-opened', 'yes');
  } catch {
    // The invitation is already open.
  }
}

function openInvitation() {
  if (cover.classList.contains('is-opening')) return;
  hero.classList.remove('will-entrance');
  if (motion.matches) {
    finishEntrance();
    return;
  }

  cover.classList.add('is-opening');
  hero.classList.add('entrance');
  setTimeout(finishEntrance, 1350);
}

openButton.addEventListener('click', openInvitation);
cover.addEventListener('animationend', (event) => {
  if (event.target === cover && event.animationName === 'envelope-exit') finishEntrance();
});

const countdown = document.querySelector('#countdown');
const countdownCells = Array.from(countdown.querySelectorAll('strong'));
const weddingDay = Date.parse('2027-02-15T00:00:00+05:30');
function updateCountdown() {
  const seconds = Math.ceil((weddingDay - Date.now()) / 1000);
  countdown.hidden = seconds <= 0;
  if (seconds <= 0) return false;

  const values = [
    Math.floor(seconds / 86400),
    Math.floor(seconds / 3600) % 24,
    Math.floor(seconds / 60) % 60,
    seconds % 60,
  ];
  countdownCells.forEach((cell, index) => {
    const value = String(values[index]).padStart(2, '0');
    if (cell.textContent !== value) cell.textContent = value;
  });
  return true;
}

if (updateCountdown()) {
  const timer = setInterval(() => {
    if (!updateCountdown()) clearInterval(timer);
  }, 1000);
}

if (!motion.matches) {
  const petalContainer = hero.querySelector('.petals');
  const colors = ['#a32b42', '#e78e61', '#db5c6b', '#efb96a'];
  for (let index = 0; index < 16; index++) {
    const petal = document.createElement('span');
    petal.className = 'petal';
    petal.style.setProperty('--petal-left', `${4 + (index * 29) % 92}%`);
    petal.style.setProperty('--petal-size', `${5 + index % 6}px`);
    petal.style.setProperty('--petal-duration', `${10 + index % 7}s`);
    petal.style.setProperty('--petal-delay', `-${(index * 2.3) % 13}s`);
    petal.style.setProperty('--petal-color', colors[index % colors.length]);
    petal.style.setProperty('--petal-sway', `${index % 2 ? 26 : -34}px`);
    petalContainer.append(petal);
  }

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach(({ isIntersecting, target }) => {
        if (!isIntersecting) return;
        target.classList.remove('is-pending');
        observer.unobserve(target);
      });
    }, { rootMargin: '0px 0px -7% 0px' });

    document.querySelectorAll('.reveal').forEach((element) => {
      if (element.getBoundingClientRect().top < innerHeight) return;
      element.classList.add('is-pending');
      observer.observe(element);
    });
  }

  let driftScheduled = false;
  window.addEventListener('scroll', () => {
    if (driftScheduled) return;
    driftScheduled = true;
    requestAnimationFrame(() => {
      const maxDrift = hero.offsetHeight * .065;
      hero.style.setProperty('--art-drift', `${Math.min(Math.max(window.scrollY, 0) * .14, maxDrift)}px`);
      driftScheduled = false;
    });
  }, { passive: true });
}

const musicStatus = document.querySelector('#music-status');
function syncMusicControl() {
  const playing = !music.paused && !music.error;
  musicToggle.setAttribute('aria-pressed', String(playing));
  musicToggle.setAttribute('aria-label', playing ? 'Pause background music' : 'Play background music');
}
music.addEventListener('play', syncMusicControl);
music.addEventListener('pause', syncMusicControl);
music.addEventListener('error', syncMusicControl);
musicToggle.addEventListener('click', async () => {
  musicStatus.textContent = '';
  if (!music.paused) {
    music.pause();
    return;
  }
  try {
    await music.play();
  } catch (error) {
    if (error.name !== 'AbortError') musicStatus.textContent = 'Music could not play.';
    syncMusicControl();
  }
});

document.querySelectorAll('[data-carousel]').forEach((carousel) => {
  const viewport = carousel.querySelector('.carousel-viewport');
  const slides = Array.from(viewport.children);
  const controls = carousel.querySelector('.carousel-controls');
  const previous = controls.querySelector('[data-previous]');
  const next = controls.querySelector('[data-next]');
  const steps = Array.from(controls.querySelectorAll('[data-slide]'));
  let activeIndex = 0;
  let frame = 0;

  function slideOffset(slide) {
    const slideRect = slide.getBoundingClientRect();
    const viewportRect = viewport.getBoundingClientRect();
    return (slideRect.left + slideRect.width / 2) - (viewportRect.left + viewport.clientWidth / 2);
  }

  function updateControls(index) {
    activeIndex = index;
    previous.disabled = index === 0;
    next.disabled = index === slides.length - 1;
    steps.forEach((step, stepIndex) => {
      if (stepIndex === index) step.setAttribute('aria-current', 'true');
      else step.removeAttribute('aria-current');
    });
  }

  function goTo(index) {
    const slide = slides[index];
    if (!slide) return;
    viewport.scrollBy({ left: slideOffset(slide), behavior: motion.matches ? 'instant' : 'smooth' });
  }

  viewport.addEventListener('scroll', () => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      const distances = slides.map((slide) => Math.abs(slideOffset(slide)));
      updateControls(distances.indexOf(Math.min(...distances)));
      frame = 0;
    });
  }, { passive: true });

  viewport.addEventListener('keydown', (event) => {
    const directions = { ArrowLeft: -1, ArrowRight: 1 };
    if (!Object.hasOwn(directions, event.key)) return;
    event.preventDefault();
    goTo(activeIndex + directions[event.key]);
  });

  previous.addEventListener('click', () => goTo(activeIndex - 1));
  next.addEventListener('click', () => goTo(activeIndex + 1));
  steps.forEach((step, index) => step.addEventListener('click', () => goTo(index)));
  updateControls(0);
  controls.hidden = false;
});

if ('IntersectionObserver' in window) {
  const chapters = Array.from(document.querySelectorAll('.chapter-nav a'));
  const chapterObserver = new IntersectionObserver((entries) => {
    const chapter = entries.find((entry) => entry.isIntersecting);
    if (!chapter) return;
    chapters.forEach((link) => {
      if (link.hash === '#' + chapter.target.id) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  }, { rootMargin: '-15% 0px -65% 0px' });
  chapters.forEach((link) => chapterObserver.observe(document.querySelector(link.hash)));
}

function updateAttendance() {
  details.hidden = form.elements.attendance.value !== 'yes';
  form.elements.partySize.required = !details.hidden;
}
form.addEventListener('change', updateAttendance);
updateAttendance();

let pendingSubmission;
form.addEventListener('submit', async (event) => {
  event.preventDefault();

  const data = new FormData(form);
  const attending = data.get('attendance') === 'yes';
  const events = attending ? data.getAll('events') : [];
  if (attending && events.length === 0) {
    status.textContent = 'Please choose at least one celebration.';
    status.setAttribute('data-error', '');
    details.querySelector('input').focus();
    return;
  }

  const values = {
    name: data.get('name'),
    phone: data.get('phone'),
    attendance: data.get('attendance'),
    partySize: attending ? Number(data.get('partySize')) : 0,
    events,
  };
  const serialized = JSON.stringify(values);
  if (pendingSubmission?.serialized !== serialized) {
    pendingSubmission = { serialized, id: crypto.randomUUID() };
  }

  fields.disabled = true;
  status.removeAttribute('data-error');
  status.textContent = 'Sending your RSVP…';
  try {
    const response = await fetch(form.dataset.rsvpEndpoint || '/api/rsvp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...values, id: pendingSubmission.id }),
    });
    const result = await response.json();
    if (!response.ok || !result.ok) throw new Error(result.error || 'Please try again.');
    fields.hidden = true;
    status.textContent = 'Thank you. Your RSVP has been received.';
  } catch (error) {
    status.setAttribute('data-error', '');
    status.textContent = error instanceof TypeError
      ? 'Could not connect. Please try again.'
      : error.message;
  } finally {
    fields.disabled = false;
  }
});
