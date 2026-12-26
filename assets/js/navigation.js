// The links remain in the header when scripting is unavailable.
const toggle = document.querySelector('button[aria-controls="navigation"]');
const navigation = document.getElementById('navigation');
const menu = document.getElementById('menu');

if (menu.showModal) {
	menu.append(navigation);
	toggle.hidden = false;
	toggle.addEventListener('click', () => {
		finishIntro();
		menu.showModal();
		menu.scrollTop = 0;
		toggle.setAttribute('aria-expanded', 'true');
	});

	// Wait for the drawer to leave before scrolling. Reduced motion closes immediately.
	async function dismiss(destination) {
		if (!menu.open || menu.classList.contains('closing')) return;
		menu.classList.add('closing');
		await Promise.allSettled(menu.getAnimations().map(animation => animation.finished));
		menu.close();
		menu.classList.remove('closing');
		toggle.setAttribute('aria-expanded', 'false');
		toggle.focus({ preventScroll: true });
		if (destination) {
			if (location.hash !== destination) history.pushState(null, '', destination);
			const section = document.querySelector(destination);
			section.focus({ preventScroll: true });
			section.scrollIntoView();
		}
	}

	menu.addEventListener('cancel', event => {
		event.preventDefault();
		dismiss();
	});
	menu.addEventListener('click', event => {
		const link = event.target.closest('a');
		if (menu.classList.contains('closing')) {
			event.preventDefault();
		} else if (link) {
			if (link.getAttribute('href').startsWith('#') && !modifiedClick(event)) {
				event.preventDefault();
				dismiss(link.hash);
			} else {
				dismiss();
			}
		} else if (event.target.closest('button') ||
			(event.target === menu && event.clientX < menu.getBoundingClientRect().left)) {
			dismiss();
		}
	});
	window.addEventListener('hashchange', () => dismiss());

	let swipe;
	menu.addEventListener('pointerdown', event => {
		swipe = event.pointerType === 'touch' && event.isPrimary ? event : null;
	});
	menu.addEventListener('pointerup', event => {
		if (swipe?.pointerId !== event.pointerId) return;
		if (event.clientX - swipe.clientX > 50 && Math.abs(event.clientY - swipe.clientY) < 20) {
			dismiss();
		}
		swipe = null;
	});
	menu.addEventListener('pointercancel', () => { swipe = null; });
}

// Keep the fixed header out of the way while the hero is on screen.
const banner = document.getElementById('banner');
const header = document.querySelector('.masthead');
let headerBoundary;
function updateHeader() {
	header.classList.toggle('over-banner', window.scrollY < headerBoundary);
}
function measureHeader() {
	// Account for fractional pixels at the exact landing point of the About link.
	headerBoundary = banner.getBoundingClientRect().bottom + window.scrollY - header.offsetHeight - 1;
	updateHeader();
}
measureHeader();
window.addEventListener('scroll', updateHeader, { passive: true });
window.addEventListener('pageshow', measureHeader);
const sizes = new ResizeObserver(measureHeader);
sizes.observe(header);
sizes.observe(banner);

function modifiedClick(event) {
	return event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
}

// Only the two original long-scroll links use the 1.5 second glide.
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
let frame;
function stopGlide() {
	cancelAnimationFrame(frame);
}
for (const type of ['wheel', 'pointerdown', 'touchstart', 'keydown', 'popstate', 'resize']) {
	window.addEventListener(type, stopGlide, { passive: true });
}
reduceMotion.addEventListener('change', stopGlide);

function glide(event) {
	if (modifiedClick(event) || reduceMotion.matches) return;
	const hash = event.currentTarget.hash;
	const target = document.querySelector(hash);
	const distance = Math.max(-window.scrollY, target.getBoundingClientRect().top - header.offsetHeight);
	if (Math.abs(distance) < 1) return;
	event.preventDefault();
	stopGlide();
	const start = window.scrollY;
	const began = performance.now();
	if (location.hash !== hash) history.pushState(null, '', hash);
	target.focus({ preventScroll: true });
	function step(now) {
		const t = Math.min(1, Math.max(0, (now - began) / 1500));
		const progress = (1 - Math.cos(Math.PI * t)) / 2;
		window.scrollTo({ top: start + distance * progress, behavior: 'instant' });
		if (t < 1) frame = requestAnimationFrame(step);
	}
	frame = requestAnimationFrame(step);
}
document.querySelector('.explore').addEventListener('click', glide);
document.querySelector('.brand').addEventListener('click', glide);

// Never make visitors wait through the intro to navigate or follow a deep link.
function finishIntro() {
	banner.classList.add('skip-intro');
}

if (location.hash || window.scrollY) finishIntro();
document.addEventListener('focusin', finishIntro, { once: true });
window.addEventListener('scroll', finishIntro, { once: true });
banner.addEventListener('pointerdown', finishIntro, { once: true });
