// The links remain in the header when scripting is unavailable.
const toggle = document.querySelector('button[aria-controls="navigation"]');
const navigation = document.getElementById('navigation');

function showMenu(open) {
	navigation.hidden = !open;
	toggle.setAttribute('aria-expanded', String(open));
}

showMenu(false);
toggle.hidden = false;

toggle.addEventListener('click', () => showMenu(navigation.hidden));
document.addEventListener('keydown', event => {
	if (event.key === 'Escape' && !navigation.hidden) {
		showMenu(false);
		toggle.focus();
	}
});

function closeOutside(event) {
	if (!navigation.hidden && !toggle.contains(event.target) && !navigation.contains(event.target)) {
		showMenu(false);
	}
}

document.addEventListener('click', closeOutside);
document.addEventListener('focusin', closeOutside);
navigation.addEventListener('click', event => {
	if (event.target.closest('a')) showMenu(false);
});
window.addEventListener('hashchange', () => showMenu(false));

// Keep the fixed header out of the way while the hero is on screen.
const banner = document.getElementById('banner');
const header = document.querySelector('.masthead');
if ('IntersectionObserver' in window) {
	new IntersectionObserver(([entry]) => {
		header.classList.toggle('over-banner', entry.isIntersecting);
	}, { rootMargin: `-${header.offsetHeight}px 0px 0px` }).observe(banner);
}

// Never make visitors wait through the intro to navigate or follow a deep link.
function finishIntro() {
	banner.classList.add('skip-intro');
}

if (location.hash || window.scrollY) finishIntro();
document.addEventListener('focusin', finishIntro, { once: true });
window.addEventListener('scroll', finishIntro, { once: true });
banner.addEventListener('pointerdown', finishIntro, { once: true });
